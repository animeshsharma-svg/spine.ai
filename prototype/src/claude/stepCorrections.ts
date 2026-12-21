/**
 * THE TESTER CORRECTS THE PLAN (21 Dec 2026, Aanya: "while you test a scenario i should see the test steps on the screen
 * of how you're planning to do it, so if it's the wrong way i can correct you … for now, for training, a button along
 * with the steps to correct them").
 *
 * Each agent case starts by writing its PLAN (claudeCase.ts → sheetLive.plan). The Test sheets run screen shows it next
 * to the case's written steps with a "Correct the steps" button. A correction:
 *   - replaces the case's steps in its sheet (the sheet itself is fixed, so every later run uses them), keeping the
 *     old steps here;
 *   - keeps her note ("the vendor acknowledges from the PO list, not the PO page") as a lesson for THAT client: every
 *     later case on the client is told its last notes before it plans;
 *   - can restart the case that is running now with the fix (sheetRunner.restartLiveCase).
 * History: data/step-corrections.jsonl (one line per correction).
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "step-corrections.jsonl");

export interface StepCorrection { at: string; companyId: number; sheet: string; caseId: string; before: string[]; after: string[]; note: string; plan?: string[] }

export function addCorrection(c: Omit<StepCorrection, "at">): StepCorrection {
  const rec = { at: new Date().toISOString(), ...c };
  mkdirSync(dirname(FILE), { recursive: true });
  appendFileSync(FILE, JSON.stringify(rec) + "\n");
  return rec;
}

export function corrections(): StepCorrection[] {
  if (!existsSync(FILE)) return [];
  return readFileSync(FILE, "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

/** what the agent is told before it plans: this case's own correction, and the client's last notes (newest first) */
export function correctionWords(companyId: number, caseId: string): string {
  const all = corrections().filter((c) => c.companyId === companyId);
  if (!all.length) return "";
  const mine = [...all].reverse().find((c) => c.caseId === caseId);
  const notes = [...all].reverse().filter((c) => c.note && c.caseId !== caseId).slice(0, 8).map((c) => `- ${c.note} (on ${c.caseId})`);
  return [
    mine ? `The tester corrected THIS case's steps on ${mine.at.slice(0, 10)} — the steps above are the corrected ones; follow them exactly.${mine.note ? ` Their note: ${mine.note}` : ""}` : "",
    notes.length ? `How the tester said things are done on this client (their corrections on other cases — follow them):\n${notes.join("\n")}` : "",
  ].filter(Boolean).join("\n");
}
