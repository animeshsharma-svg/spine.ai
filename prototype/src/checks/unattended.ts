/**
 * UNATTENDED RUNS (19 Dec 2026, Aanya: "i cant sit here and monitor it … a question never waits").
 *
 * On (the default): nothing a run does waits for a person. A browser question or a stuck step gives up after a
 * second (the case ends with its question kept), case writing takes its own suggestion, and a run does not wait at
 * its end for answers. Every question is kept with its case and listed once in the run's report ("Questions for
 * you"), so the tester answers them all after the run.
 * Off: the old waits (2 min a browser question, 8 min at a Home run's end, 4 min a writing question).
 *
 * Machine-wide, read at the moment each wait starts, so the switch needs no restart:
 *   GET  /api/unattended → { on, source }      POST /api/unattended { on }   (routes/unattended.ts, sidebar Settings)
 * SPINE_UNATTENDED=0|1 in prototype/.env decides when the switch was never pressed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "unattended.json");
/** how long an unattended run "waits": long enough to show the question, not to need an answer */
export const NO_WAIT_MS = 1_000;

export function unattendedState(): { on: boolean; source: "switch" | "env" | "default" } {
  try {
    if (existsSync(FILE)) {
      const on = JSON.parse(readFileSync(FILE, "utf8"))?.on;
      if (typeof on === "boolean") return { on, source: "switch" };
    }
  } catch {
    /* unreadable: as if never pressed */
  }
  const env = (process.env.SPINE_UNATTENDED ?? "").trim();
  if (/^(0|false|off|no)$/i.test(env)) return { on: false, source: "env" };
  if (/^(1|true|on|yes)$/i.test(env)) return { on: true, source: "env" };
  return { on: true, source: "default" };
}
export const unattended = (): boolean => unattendedState().on;

export function setUnattended(on: boolean): void {
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify({ on, at: new Date().toISOString() }, null, 1));
}

/** How long a run may wait for a person: `ms` when someone is watching, NO_WAIT_MS when nobody is. */
export const waitMs = (ms: number): number => (unattended() ? Math.min(ms, NO_WAIT_MS) : ms);
/** The same in minutes, for the end-of-run wait: none at all when unattended. */
export const waitMin = (min: number): number => (unattended() ? 0 : min);
