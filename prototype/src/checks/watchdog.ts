/**
 * THE END OF A RUN, TOLD TO THE TESTER (19 Dec 2026, Aanya: "i cant sit here and monitor it … sends you a short
 * summary: what passed, what failed, the bugs, and what needs you").
 *
 * runSummary: the few sentences, kept on the run record (SheetRun.summary) and shown at the top of its report.
 * tellTester: a notification on this Mac (it pops up even when the browser tab is closed) and a line in
 * data/run-summaries.jsonl. A campaign's module runs stay quiet; the campaign tells once at its end.
 * The watchdog itself (a frozen case ended and started again) lives in sheetRunner.runSheetCases (`watched`).
 */
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SheetRun, SheetRunCase } from "./sheetRunner.js";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data");
const stoppedRow = (c: SheetRunCase) => c.status === "Not run" && /run was stopped|server stopped/i.test(c.why ?? "");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const asks = (c: SheetRunCase) => (c.questions?.length ? true : /Question for a person:/.test(c.why ?? "") || !!c.ask);

export interface Tally { done: number; total: number; pass: number; fail: number; partly: number; cant: number; notRun: number; bugs: string[]; questions: number; setUp: number; frozen: number; stopped: boolean }
export function tally(cases: SheetRunCase[], total: number, stopped: boolean): Tally {
  const ran = cases.filter((c) => !stoppedRow(c));
  const n = (v: string) => ran.filter((c) => c.status === v).length;
  return {
    done: ran.length, total, pass: n("Pass"), fail: n("Fail"), partly: n("Partly checked"), cant: n("Couldn't tell"), notRun: n("Not run"),
    bugs: ran.filter((c) => c.bug).map((c) => `${c.id}: ${c.bug!.title}`),
    questions: ran.filter(asks).length,
    setUp: ran.filter((c) => c.status === "Not run" && !asks(c)).length,
    frozen: ran.filter((c) => c.watchdog).length,
    stopped,
  };
}

/** The plain sentences: how far it got, the verdicts, the bugs by name, what needs the tester. */
export function summaryWords(t: Tally): string {
  const head = t.stopped ? `Stopped after ${t.done} of ${t.total} cases — press Continue to carry on.` : `Finished all ${t.total} case${t.total === 1 ? "" : "s"}.`;
  const verdicts = [t.pass && `${t.pass} passed`, t.fail && `${t.fail} failed`, t.partly && `${t.partly} partly checked`, t.cant && `${t.cant} couldn't be judged`, t.notRun && `${t.notRun} not run`].filter(Boolean).join(", ");
  const bugs = t.bugs.length ? `${plural(t.bugs.length, "bug")}: ${t.bugs.slice(0, 5).join("; ")}${t.bugs.length > 5 ? "; …" : ""}.` : "No bugs found.";
  const needs = [t.questions && `${plural(t.questions, "case")} with a question for you`, t.setUp && `${plural(t.setUp, "case")} waiting for set-up`].filter(Boolean).join(" and ");
  return [head, verdicts ? `${verdicts}.` : "", bugs, needs ? `Needs you: ${needs}.` : "Nothing needs you.", t.frozen ? `The watchdog restarted ${plural(t.frozen, "frozen case")}.` : ""].filter(Boolean).join(" ");
}

export function runSummary(run: SheetRun): string {
  return summaryWords(tally(run.cases ?? [], run.total, run.status === "stopped"));
}

const port = () => process.env.PORT ?? "4320";
/** Tell the tester: a Mac notification + data/run-summaries.jsonl. Short runs a person is watching (one case, under 5 minutes) stay quiet. */
export function tellTester(run: SheetRun, link = `http://localhost:${port()}/api/sheets/report?run=${run.id}`): void {
  const mins = (Date.parse(run.endedAt ?? "") - Date.parse(run.startedAt)) / 60_000;
  if ((run.cases?.length ?? 0) < 2 && !(mins >= 5)) return;
  notify(`spine · ${run.sheet}`, run.summary ?? runSummary(run), { kind: "run", id: run.id, link });
}

export function notify(title: string, words: string, rec: Record<string, unknown>): void {
  try {
    mkdirSync(DATA, { recursive: true });
    appendFileSync(join(DATA, "run-summaries.jsonl"), JSON.stringify({ at: new Date().toISOString(), title, words, ...rec }) + "\n");
  } catch { /* the notification still goes */ }
  if (process.platform !== "darwin" || process.env.SPINE_NOTIFY === "0") return;
  try {
    // the words go as arguments, never inside the script, so no quote in a bug title can break it
    const p = spawn("osascript", ["-e", "on run argv", "-e", 'display notification (item 1 of argv) with title (item 2 of argv) sound name "Glass"', "-e", "end run", words.slice(0, 240), title.slice(0, 80)], { stdio: "ignore", detached: true });
    p.on("error", () => undefined);
    p.unref();
  } catch { /* no notification on this machine */ }
}
