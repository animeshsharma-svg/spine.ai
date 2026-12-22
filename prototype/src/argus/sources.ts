/**
 * ARGUS — the readers. Every run the platform has kept, turned into one plain
 * `Outcome` per run (or per failed check), so the pattern finder never has to
 * know how four different stores spell "it failed".
 *
 *   data/plan-runs/*.json  browser runs   → passed, or the first failed step + its words
 *   data/runs/*.json       API runs       → the journey's broken/refused/not-run step;
 *                                           each failed or undecided check as its own outcome
 *   data/po-runs/*.json    PO runs        → the first failed case + its error
 *   data/sheet-runs/*.json regression / test-sheet runs → one outcome per case (read while
 *                                           the run is still going, so Argus sees each case land)
 *
 * Read only. Nothing here writes to a run's record.
 *
 * History lives in more than one checkout (the demo worktree has a handful of runs,
 * the main checkout has hundreds), so `historyDirs()` lists every data folder to
 * read: this checkout's, plus the main checkout's when it sits next to it.
 * ARGUS_HISTORY=/a/data:/b/data replaces the list.
 */
import { existsSync, realpathSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { diagnosisFor, type Diagnosis } from "./diagnoses.js";

export type Family = "browser" | "api" | "api-check" | "po" | "sheet";

export interface Outcome {
  /** Unique across every store: family + run id (+ check id). */
  key: string;
  family: Family;
  runId: string;
  /** Which checkout kept it: "this branch" or "main checkout". */
  from: string;
  /** When it ended (or started, when it never ended). ISO. */
  at: string;
  companyId?: number;
  client?: string;
  /** What was asked, short. */
  ask?: string;
  passed: boolean;
  /** How long the run took; a failed run's time is time lost. */
  ms?: number;
  /** The step (or check id) that failed. */
  step?: string;
  /** The words the run left about why. */
  reason?: string;
  /** A structured class the run already put on the failure (API journeys do). */
  failureClass?: string;
  /** Steps (or check ids) this run got through — how Argus knows a fix held. */
  okSteps?: string[];
  /** The record it came from, for evidence. Set by readAll. */
  file?: string;
  /** The triage's diagnosis of an agent-run sheet case (triage.ts): whose problem + the root-cause key. Set by readAll. */
  diag?: Diagnosis;
}

const here = dirname(fileURLToPath(import.meta.url));
export const OWN_DATA = resolve(here, "..", "..", "data");

/** This checkout's data, plus the main checkout's when this is the demo worktree. */
export function historyDirs(): Array<{ dir: string; from: string }> {
  const env = process.env.ARGUS_HISTORY?.trim();
  if (env) return env.split(":").filter(Boolean).map((dir) => ({ dir: resolve(dir), from: labelFor(resolve(dir)) }));
  const out = [{ dir: OWN_DATA, from: "this branch" }];
  // procol-qa-platform-demo/prototype/data → procol-qa-platform/prototype/data
  const repo = resolve(OWN_DATA, "..", "..");
  const main = join(dirname(repo), "procol-qa-platform", "prototype", "data");
  if (existsSync(main) && real(main) !== real(OWN_DATA)) out.push({ dir: main, from: "main checkout" });
  return out;
}

function real(p: string): string {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
}

function labelFor(dir: string): string {
  return real(dir) === real(OWN_DATA) ? "this branch" : basename(resolve(dir, "..", ".."));
}

/* ------------------------------------------------------------------ parse */

const short = (s: unknown, n = 140): string | undefined => {
  if (typeof s !== "string" || !s.trim()) return undefined;
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

/** A browser run (ui/planRunStore). */
export function fromPlanRun(d: any, from: string): Outcome[] {
  if (!d || typeof d.runId !== "string") return [];
  const steps: any[] = Array.isArray(d.steps) ? d.steps : [];
  const base: Outcome = {
    key: `browser:${d.runId}`,
    family: "browser",
    runId: d.runId,
    from,
    at: d.endedAt || d.startedAt || "",
    companyId: typeof d.companyId === "number" ? d.companyId : undefined,
    ask: short(d.ask || d.title, 120),
    passed: d.passed === true,
    ms: typeof d.durationMs === "number" ? d.durationMs : undefined,
    okSteps: [...new Set(steps.filter((s) => s && s.status === "ok" && s.step).map((s) => String(s.step)))],
  };
  if (base.passed) return [base];
  if (!d.endedAt) {
    // Written at the start and never closed: the run died with the server, or is still going.
    return [{ ...base, step: "(never finished)", reason: "The run started but never wrote an ending — it died with the server or was left running." }];
  }
  const failed = steps.find((s) => s && s.status === "failed");
  if (failed) {
    return [{ ...base, step: String(failed.step || "step"), reason: short(failed.detail, 400) || "The step failed and left no words about why." }];
  }
  if (!steps.length) {
    return [{ ...base, step: "(before any step)", reason: `The run ended (exit code ${d.exitCode ?? "?"}) before any step ran, and recorded no reason.` }];
  }
  const last = steps[steps.length - 1];
  return [{ ...base, step: String(last?.step || "step"), reason: "The run did not pass, but no step says why (every step is ok or skipped)." }];
}

/** An API run (runStore). One outcome for the journey, one per failed or undecided check. */
export function fromApiRun(d: any, from: string): Outcome[] {
  if (!d || typeof d.id !== "string") return [];
  const at = d.ts || d.journey?.startedAt || "";
  const common = {
    runId: d.id,
    from,
    at,
    companyId: typeof d.companyId === "number" ? d.companyId : undefined,
    client: typeof d.companyName === "string" ? d.companyName : undefined,
  };
  const out: Outcome[] = [];
  const journey = d.journey;
  const setupBad = (Array.isArray(d.setupSteps) ? d.setupSteps : []).find((s: any) => s && s.ok === false);
  if (journey || setupBad) {
    const steps: any[] = Array.isArray(journey?.steps) ? journey.steps : [];
    const bad = steps.find((s) => s && s.verdict && s.verdict !== "worked");
    const o: Outcome = {
      ...common,
      key: `api:${d.id}`,
      family: "api",
      ask: short(journey?.title || d.request, 120),
      passed: !bad && !setupBad,
      okSteps: [...new Set(steps.filter((s) => s && s.verdict === "worked" && s.kind).map((s) => String(s.kind)))],
      ms: typeof journey?.durationMs === "number" ? journey.durationMs : typeof d.durationMs === "number" ? d.durationMs : undefined,
    };
    if (bad) {
      o.step = String(bad.kind || "step");
      o.reason = short(bad.reason || bad.actual || bad.message, 400) || `The step ended "${bad.verdict}".`;
      o.failureClass = bad.failureClass || (bad.verdict === "broken" ? "broken" : bad.verdict === "not-run" ? "not-run" : undefined);
    } else if (setupBad) {
      o.step = "setup";
      o.reason = short(`${setupBad.did || ""} ${setupBad.method || ""} ${setupBad.path || ""} → ${setupBad.status ?? "?"}`, 400);
    }
    out.push(o);
  }
  const checks: any[] = Array.isArray(d.checkResults) ? d.checkResults : [];
  const okChecks = checks.filter((c) => c && c.id && c.pass === true && !c.inconclusive).map((c) => String(c.id));
  if (okChecks.length) {
    // Not a failure: the checks that passed in this run, so a fixed check can be seen passing again.
    out.push({ ...common, key: `api-check:${d.id}:*`, family: "api-check", passed: true, okSteps: okChecks });
  }
  for (const c of checks) {
    if (!c || !c.id) continue;
    const failed = c.pass === false && !c.inconclusive;
    if (!failed && !c.inconclusive) continue;
    out.push({
      ...common,
      key: `api-check:${d.id}:${c.id}`,
      family: "api-check",
      ask: short(c.scenario, 120),
      passed: false,
      step: String(c.id),
      reason: checkReason(c),
      failureClass: c.knownBug?.id ? "known-bug" : c.inconclusive ? "inconclusive" : undefined,
    });
  }
  return out;
}

/** A check's words. A verdict that only repeats the id ("JR-API-06 — failed: …") says less than the message. */
function checkReason(c: any): string {
  const verdict = typeof c.verdict === "string" ? c.verdict : "";
  const said = verdict.startsWith(String(c.id)) && c.message ? `${verdict.replace(String(c.id), "").replace(/^\s*[—-]\s*/, "")} — ${c.message}` : verdict || c.message || "failed";
  const known = c.knownBug?.id ? `Known bug ${c.knownBug.id}: ` : "";
  return known + (c.inconclusive ? "Undecided: " : "") + (short(said, 600) || "failed");
}

/** A PO run (poRunStore). */
export function fromPoRun(d: any, from: string): Outcome[] {
  if (!d || typeof d.runId !== "string") return [];
  const r = d.report || {};
  const cases: any[] = Array.isArray(r.cases) ? r.cases : [];
  const failed = cases.find((c) => c?.test && c.test.status && c.test.status !== "passed" && c.test.status !== "skipped");
  const base: Outcome = {
    key: `po:${d.runId}`,
    family: "po",
    runId: d.runId,
    from,
    at: d.endedAt || d.startedAt || "",
    client: typeof d.companyName === "string" ? d.companyName : undefined,
    companyId: typeof d.companyId === "number" ? d.companyId : undefined,
    ask: "Purchase-order run",
    passed: !failed && (d.exitCode === 0 || d.exitCode == null) && !!d.report,
    ms: typeof r.wallClockMs === "number" ? r.wallClockMs : undefined,
  };
  if (base.passed) return [base];
  if (failed) {
    return [{ ...base, step: String(failed.test.title || failed.test.id || "case"), reason: short(failed.test.errorMessage || (failed.failedCalls ? `${failed.failedCalls} failed call(s)` : ""), 400) || "The case failed and left no message." }];
  }
  const issue = Array.isArray(d.issues) && d.issues[0];
  return [{ ...base, step: "(run)", reason: short(issue, 400) || `The run ended (exit code ${d.exitCode ?? "?"}) without a report.` }];
}

/** How long a sheet run may sit at "running" before Argus calls it dead (the server stopped under it). */
const SHEET_DEAD_MS = 12 * 3_600_000;

/** Where a non-passing sheet case stopped: the plan step, else the first failed step's words, else its verdict. */
function sheetStep(c: any): string {
  if (typeof c.failedStep === "string" && c.failedStep) return c.failedStep;
  const failed = Array.isArray(c.steps) ? c.steps.find((s: any) => s?.outcome === "failed") : undefined;
  if (failed?.words) return short(failed.words, 60)!;
  return c.status === "Not run" ? "(not run)" : c.status === "Couldn't tell" ? "(no result)" : c.status === "Partly checked" ? "(part has no step)" : "(case)";
}

/** A regression / test-sheet run (checks/sheetRunner): one outcome per case that has finished. */
export function fromSheetRun(d: any, from: string, nowMs = Date.now()): Outcome[] {
  if (!d || typeof d.id !== "string" || !Array.isArray(d.cases)) return [];
  const started = Date.parse(d.startedAt ?? "");
  const companyId = typeof d.companyId === "number" ? d.companyId : undefined;
  const out: Outcome[] = [];
  // The record keeps no time per case: each case "ends" after the time the cases before it took.
  let t = Number.isFinite(started) ? started : 0;
  for (const c of d.cases) {
    if (!c || typeof c.id !== "string") continue;
    t += typeof c.ms === "number" ? c.ms : 0;
    const at = t ? new Date(t).toISOString() : d.endedAt || d.startedAt || "";
    const base: Outcome = { key: `sheet:${d.id}:${c.id}`, family: "sheet", runId: d.id, from, at, companyId, ask: short(`${c.id} · ${c.title ?? ""}`, 120), passed: c.status === "Pass", ms: typeof c.ms === "number" ? c.ms : undefined };
    if (base.passed) {
      out.push({ ...base, okSteps: [c.id, ...(Array.isArray(c.steps) ? c.steps.filter((s: any) => s?.outcome === "done" || s?.outcome === "checked").map((s: any) => short(s.words, 60)!).filter(Boolean) : [])] });
      continue;
    }
    const bug = c.bug?.title ? `Filed as a bug: ${c.bug.title}. ` : "";
    const ask = c.ask?.text ? ` It asked you: ${c.ask.text}` : "";
    out.push({
      ...base,
      step: sheetStep(c),
      reason: short(`${bug}${c.why ?? ""}${ask}`, 600) || `The case ended "${c.status}" and left no words.`,
      // "Couldn't tell" = the run produced no verdict: the platform's problem until shown otherwise.
      failureClass: c.status === "Couldn't tell" ? "inconclusive" : undefined,
    });
  }
  // A run still marked "running" long after it began: the server went away under it.
  if (d.status === "running" && !d.endedAt && Number.isFinite(started) && nowMs - started > SHEET_DEAD_MS) {
    out.push({ key: `sheet:${d.id}:*run`, family: "sheet", runId: d.id, from, at: d.startedAt, companyId, ask: short(`${d.sheet ?? "sheet"} run`, 120), passed: false, step: "(never finished)", reason: `The run stopped after ${d.cases.length} of ${d.total ?? "?"} cases and never wrote an ending (the server was likely restarted under it).` });
  }
  return out;
}

/* ------------------------------------------------------------------- read */

const STORES: Array<{ sub: string; parse: (d: any, from: string) => Outcome[] }> = [
  { sub: "plan-runs", parse: fromPlanRun },
  { sub: "runs", parse: fromApiRun },
  { sub: "po-runs", parse: fromPoRun },
  { sub: "sheet-runs", parse: fromSheetRun },
];

/** One file's outcomes, kept until the file changes. */
const cache = new Map<string, { mtimeMs: number; size: number; outcomes: Outcome[]; readAt: number }>();

/** Every outcome in every history folder. Re-reads only files that changed since the last call. */
export async function readAll(dirs = historyDirs()): Promise<{ outcomes: Outcome[]; files: number; read: number }> {
  const byKey = new Map<string, Outcome>();
  let files = 0;
  let read = 0;
  const seen = new Set<string>();
  for (const { dir, from } of dirs) {
    for (const store of STORES) {
      const folder = join(dir, store.sub);
      let names: string[] = [];
      try {
        names = (await readdir(folder)).filter((n) => n.endsWith(".json"));
      } catch {
        continue;
      }
      for (const n of names) {
        const file = join(folder, n);
        seen.add(file);
        files++;
        let st;
        try {
          st = await stat(file);
        } catch {
          continue;
        }
        let hit = cache.get(file);
        // A sheet run's file can stop changing while it still says "running": read it again now and
        // then, so a run whose server went away is named once it's old enough.
        const stale = store.sub === "sheet-runs" && hit && Date.now() - hit.readAt > 10 * 60_000;
        if (!hit || stale || hit.mtimeMs !== st.mtimeMs || hit.size !== st.size) {
          let outcomes: Outcome[] = [];
          try {
            outcomes = store.parse(JSON.parse(await readFile(file, "utf8")), from);
          } catch {
            outcomes = []; // half-written or not a run: skip
          }
          hit = { mtimeMs: st.mtimeMs, size: st.size, outcomes, readAt: Date.now() };
          cache.set(file, hit);
          read++;
          // A big history must not hold the server: let requests in between files.
          if (read % 25 === 0) await new Promise((r) => setImmediate(r));
        }
        // The same run copied into two checkouts counts once (the first checkout wins).
        for (const o of hit.outcomes) {
          // looked up on every read (not kept in the per-file cache): the triage writes diagnoses after the run's file is read
          if (o.family === "sheet" && !o.passed) o.diag = diagnosisFor(o.runId, o.key.slice(`sheet:${o.runId}:`.length));
          if (!byKey.has(o.key)) byKey.set(o.key, o.file ? o : Object.assign(o, { file }));
        }
      }
    }
  }
  for (const f of [...cache.keys()]) if (!seen.has(f)) cache.delete(f);
  return { outcomes: [...byKey.values()], files, read };
}
