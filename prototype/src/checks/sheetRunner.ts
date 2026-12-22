/**
 * RUN A TEST-CASE SHEET — every case one by one, then one report.
 *
 * For each case (sheetCases.ts):
 *   UI   build the event its pre-conditions name by API (sheetPrep), compile its plain-language steps into
 *        browser steps, run them with the spotlight on, and read the result;
 *   API  compile it into requests with status, schema and data checks (apiPlanner), send them for real.
 * Each case ends as Pass, Fail, Partly checked, Couldn't tell or Not run, with the reason in plain words.
 * A Fail is a bug candidate (the screen or the app contradicted the expected result) and carries its
 * screenshots; when the automation itself could not do a step it is "Couldn't tell", never a bug.
 * The run is kept in data/sheet-runs/<id>.json; sheetReport.ts turns it into the report and the sheet.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sheetCaseProse, sheetPrep, type SheetCase, compilePrepared, sheetCases, sheetCaseById } from "./sheetCases.js";
import { compileTestCase, lintPlan } from "../agents/planner.js";
import { saveTextPlan, storedTextPlan, testerHoldsThePoint, textPlanIsFresh } from "./compiledUiText.js";
import { compileApiPlan, applyLineItemCount } from "../agents/apiPlanner.js";
import { runApiPlan } from "./apiPlanRunner.js";
import { isFeatureCase, runFeatureCase } from "../packs/index.js";
import { isFlowApiCase, runFlowApi } from "./flowApi.js";
import { apiResultInWords, API_CHECK_GUIDE, isServerError, wrongPlaceOnly, type HumanApiStep } from "./humanApi.js";
import { runUiPlan, readPlanResult } from "../ui/uiFlowRunner.js";
import { contextForPlan } from "../ui/prepareForPlan.js";
import { VALUE_KEYS } from "../agents/screenModel.js";
import { stepWords, expectedWords } from "../agents/journeyCases.js";
import { addToBacklog, clearFromBacklog, screenFor, screenForFirst, stuckSince, teachStuck, type ScreenGround } from "./selfRepair.js";
import { ALLOWED, currentValue, isSettingKey, knownTestCompany, nearestSettingKey, same, settingBlockers, settingsCatalog, settingsFor, withSettings } from "./companySettings.js";
import { parseConfigs } from "../agents/caseStyle.js";
import { plainBug } from "../ai/plainWords.js";
import { oracleText, understandCase, type CaseUnderstanding } from "../agents/caseUnderstanding.js";
import { prdForSheet } from "./prdDocs.js";
import { storedApiPlan, planSpeaksForCase } from "./compiledPlans.js";
import { appAnswers, causeOf, groupBlocks, modelAnswers, waitFor, type BlockGroup } from "./runBlocks.js";
import { applyAnswer, askFor, type Parked, type RunAsk } from "./runAsks.js";
import { builderLimits, hasNumbers, readBackDiff, recipeFrom, shapeFrom, stateFor } from "../ui/stateRecipe.js";
import { readBackEvent } from "../ui/setupReadBack.js";
import { agentEngine, closeAgentBrowser, runCaseWithAgent } from "../claude/claudeCase.js";
import { spawn as spawnProc } from "node:child_process";
import { waitMin, waitMs } from "./unattended.js";
import { runSummary, tellTester } from "./watchdog.js";
import { startData } from "./startData.js";

const here = dirname(fileURLToPath(import.meta.url));
const RUNS = join(here, "..", "..", "data", "sheet-runs");

export type SheetVerdict = "Pass" | "Fail" | "Partly checked" | "Couldn't tell" | "Not run";
export interface Shot { file: string; caption: string }
export interface SheetBug {
  title: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  whatHappened: string;
  expected: string;
  where?: string;
  appSaid?: string;
  rule?: string;
  shots: Shot[];
}
export interface SheetRunCase {
  /** the watchdog ended a frozen try of this case and started it again (how many times) */
  watchdog?: number;
  /** what only a person can answer, asked while the case ran (unattended runs list them together in the report, 19 Dec 2026) */
  questions?: string[];
  /** the run asked the tester about this case and no answer came before it ended: answering runs it again */
  ask?: { id: string; kind: string; text: string; need?: string };
  /** the model did not write this case's steps just now; it ran from the ones saved earlier (counts towards "the model is not answering") */
  modelMissed?: boolean;
  id: string;
  title: string;
  module: string;
  layer: "ui" | "api";
  priority: string;
  status: SheetVerdict;
  /** one or two plain sentences: why this verdict */
  why: string;
  startedFrom?: string;
  /** the steps the run did, in words, each with its outcome */
  steps: Array<{ n: number; words: string; outcome: "done" | "failed" | "not reached" | "checked"; detail?: string }>;
  shots: Shot[];
  bug?: SheetBug;
  api?: { summary: string; steps: HumanApiStep[] };
  ms: number;
  planRunId?: string;
  /** an own flow run through the API (flowApi.ts): the saved API run — its requests open in Sessions and export to Postman */
  apiRunId?: string;
  /** the execution agent's own record of the case (claude/claudeCase.ts AgentTrace) — Home shows it step by step */
  agent?: import("../claude/claudeCase.js").AgentTrace;
  /** set when the agent repaired its own automation and ran the case again */
  repaired?: { how: string; before: string };
  /** the page the browser was on when it stopped (for repairs) */
  lastUrl?: string;
  /** the plan step it failed at (for second opinions) */
  failedStep?: string;
  /** company settings switched for this case (and switched back after) */
  settings?: Array<{ key: string; from: unknown; to: unknown }>;
  /** how the case was read before it ran (prompts/test-case-runner.md, against the sheet's PRD) */
  understanding?: CaseUnderstanding;
  /** the event the case ran on (the start state built for it, else the project the browser opened), so a re-run can show it was a fresh one */
  event?: { key: string; label: string };
  case: SheetCase;
}
export interface SheetRun {
  id: string;
  sheet: string;
  companyId: number;
  startedAt: string;
  endedAt?: string;
  status: "running" | "done" | "stopped";
  total: number;
  cases: SheetRunCase[];
  /** why cases did not run, one line per cause (runBlocks.ts) — written when the run ends */
  blocks?: BlockGroup[];
  /** the server process running it: a record still "running" whose process is gone was cut off (closeOrphanRuns) */
  pid?: number;
  /** every case the run was asked to run, in order — what "Continue" carries on with (19 Dec 2026) */
  ids?: string[];
  /** the end-of-run summary (watchdog.ts runSummary): what passed, failed, the bugs, what needs the tester */
  summary?: string;
  /** each time the run carried on after a stop: when, and why ("Continue" pressed, or the server came back) */
  continued?: Array<{ at: string; how: "continue" | "server restart"; left: number }>;
}
export type SheetEvent =
  | { type: "case-start"; id: string; title: string; index: number; total: number }
  | { type: "line"; id: string; line: string }
  | { type: "frame"; frame: string }
  | { type: "spot"; spot: unknown }
  /** WATCH LIVE: the browser steps of the case about to run, in words, numbered as the run numbers them; `run` is the browser run's id (Watch again reads it) */
  | { type: "plan"; id: string; run: string; steps: Array<{ n: number; words: string }> }
  /** WATCH LIVE: a browser step ended; `read` is what it read or did, in the run's own words */
  | { type: "step"; id: string; n: number; total: number; outcome: "done" | "failed" | "skipped"; read?: string }
  /** the run of a case asks the tester something (and, with `answered`, stopped waiting): {runId, n, question, detail?, options?, answered?} */
  | { type: "tester"; id: string; ask: Record<string, unknown> }
  /** a case is stuck on something the tester can tell: it is set aside with this question and the run goes on */
  | { type: "ask"; ask: RunAsk }
  /** every case has had its turn; these are set aside until the tester answers (the run waits a while) */
  | { type: "waiting"; cases: number; questions: number }
  /** the tester answered: what the run does with it */
  | { type: "answered"; ask: string; did: string }
  /** the same thing is stopping case after case: said ONCE, with what the run does about it */
  | { type: "block"; cause: "model" | "network"; say: string; waiting?: number }
  /** an API case's request as it happens (15 Dec: "instead of the browser it should show the requests log") */
  | { type: "request"; id: string; n: number; title: string; method: string; path: string; status: number | null; ms: number | null; pass: boolean | null }
  | { type: "case-done"; result: SheetRunCase }
  | { type: "done"; run: SheetRun };

const mask = (s: string) => String(s ?? "").replace(/(access-token|lightspeed-token|token|authorization)=([^&\s'"]+)/gi, "$1=…").replace(/eyJ[A-Za-z0-9_-]{20,}/g, "…");
// checks, and the steps that judge the app's answer themselves (extend_time: the sum, the refusal's words)
const ASSERT = /^(expect_|attempt$|extend_time$)/;

let active: { id: string; stop: () => void; answers: Map<string, string> } | null = null;
/** The tester's answer to a question the active run asked (checks/runAsks.ts). False when that run is not going. */
export function answerRunAsk(runId: string | null, askId: string, value: string): boolean {
  if (!active || (runId && active.id !== runId)) return false;
  active.answers.set(askId, value);
  return true;
}
export function activeSheetRun(): string | null {
  return active?.id ?? null;
}
/**
 * The last pictures of the case running now, buyer and vendor (17 Dec 2026, Aanya: "i dont see it on browser tho").
 * The run panel got pictures only over the SSE of the tab that pressed Run, so a reload or a second tab showed
 * nothing. /api/sheets/live hands these to any Test sheets page, which then draws both side by side.
 */
export const sheetLive: { caseId: string; frame: string | null; side: string | null; sideLabel: string; sideState: string; at: number; sheet?: string; companyId?: number; written?: string[]; plan?: string[]; restarting?: boolean; planAt?: number; planEnd?: boolean } = { caseId: "", frame: null, side: null, sideLabel: "", sideState: "", at: 0 };
/** "Correct the steps" on the run screen (21 Dec 2026): stop the case running now and start it again with the corrected steps */
let restartHook: ((caseId: string) => boolean) | null = null;
export function restartLiveCase(caseId: string): boolean { return restartHook?.(caseId) ?? false; }
/** Delete a finished sheet run's record (Sessions' bin, 13 Dec — sheet runs could not be deleted). A run still going is kept. */
export function deleteSheetRun(id: string): boolean {
  if (!/^sheet-[a-z0-9-]+$/i.test(id) || active?.id === id) return false;
  const f = join(RUNS, `${id}.json`);
  if (!existsSync(f)) return false;
  rmSync(f, { force: true });
  return true;
}

export function stopSheetRun(id: string): boolean {
  if (!active || active.id !== id) return false;
  active.stop();
  return true;
}

function save(run: SheetRun): void {
  if (run.id.startsWith("sheet-test-")) return; // a unit test's run (doubles) leaves no file
  mkdirSync(RUNS, { recursive: true });
  writeFileSync(join(RUNS, `${run.id}.json`), JSON.stringify(run, null, 1));
}

/**
 * A RUN CUT OFF BY ITS SERVER (ARG-7LVCC, 13 Dec). A run closes its record in `finally` — unless the process itself
 * dies (a server restarted by a save, by hand, or by another session). Then the record says "running" for ever and
 * Argus reports it "stuck" for hours. At server start every record still "running" whose process is gone is closed
 * as stopped, with the reason. Records from before `pid` was kept count as gone when untouched for 30 minutes.
 */
export function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}
/**
 * CARRY ON A STOPPED RUN (19 Dec 2026, Aanya: "fix … resume runs"). 1,411 of a 1,422-case regression were lost to one
 * Stop on 13 Dec, and a stopped run could only start again from the top. What a stopped run still has to do: every
 * case stopped before it finished, and every case never reached (from `ids`, or the stopped rows of older records).
 */
/** A case's questions for a person: its own list, or (runs from before 19 Dec 2026) the agent's "Question for a person:" words. */
export function questionsOf(c: SheetRunCase): string[] {
  if (c.questions?.length) return c.questions;
  const m = String(c.why ?? "").match(/Question for a person:\s*([\s\S]+)$/);
  return m ? [m[1].trim()] : c.ask?.text ? [c.ask.text] : [];
}
const stoppedRow = (x: SheetRunCase) => x.status === "Not run" && /run was stopped|server stopped/i.test(x.why ?? "");
export function leftOf(run: SheetRun): SheetCase[] {
  const done = new Set((run.cases ?? []).filter((x) => !stoppedRow(x)).map((x) => x.id));
  const byId = new Map((run.cases ?? []).filter((x) => x.case).map((x) => [x.id, x.case] as const));
  const ids = run.ids ?? (run.cases ?? []).map((x) => x.id);
  const pool = ids.some((id) => !byId.has(id)) ? sheetCases(run.sheet) : [];
  return ids.filter((id, i) => !done.has(id) && ids.indexOf(id) === i).map((id) => byId.get(id) ?? pool.find((c) => c.id === id)).filter((c): c is SheetCase => !!c);
}
/** Start the rest of a stopped run in the same record (no tab needs to stay open: its pictures go to /api/sheets/live). */
export function continueSheetRun(id: string, how: "continue" | "server restart" = "continue", emit: (e: SheetEvent) => void = () => {}): { ok: true; left: number } | { ok: false; why: string } {
  if (active) return { ok: false, why: `Another run is going (${active.id}). Continue this one when it ends.` };
  const run = loadSheetRun(id);
  if (!run) return { ok: false, why: "That run is not on this computer." };
  if (run.status === "running") return { ok: false, why: "That run is still going." };
  const left = leftOf(run);
  if (!left.length) return { ok: false, why: "Every case of that run already finished." };
  void runSheetCases(left, { companyId: run.companyId, sheet: run.sheet, repair: true, resume: { run, how }, emit }).catch((e) => console.log(`[sheet-runs] carrying on ${id} failed: ${(e as Error).message}`));
  return { ok: true, left: left.length };
}

export function closeOrphanRuns(dir = RUNS, isAlive: (pid: number) => boolean = pidAlive, now = Date.now()): string[] {
  if (!existsSync(dir)) return [];
  const closed: string[] = [];
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
    const file = join(dir, name);
    try {
      const r = JSON.parse(readFileSync(file, "utf8")) as SheetRun;
      if (r.status !== "running" || r.endedAt) continue;
      const touched = statSync(file).mtimeMs;
      const gone = typeof r.pid === "number" ? r.pid !== process.pid && !isAlive(r.pid) : now - touched > 30 * 60_000;
      if (!gone) continue;
      const left = Math.max(0, (Number(r.total) || 0) - (r.cases?.length ?? 0));
      const at = new Date(touched);
      r.status = "stopped";
      r.endedAt = at.toISOString();
      r.blocks = [
        ...groupBlocks(r.cases ?? []),
        ...(left ? [{ cause: "stopped", title: `The server stopped while this run was going (last written ${at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}), so the cases after it did not run`, fix: "Run them again.", count: left, ids: [] } as unknown as BlockGroup] : []),
      ];
      writeFileSync(file, JSON.stringify(r, null, 1));
      closed.push(r.id);
    } catch {
      /* a half-written record: left as it is */
    }
  }
  return closed;
}

/**
 * WHY A BROWSER RUN LEFT NO RESULT, from what it said (ARG-7LVCC). It used to be one guess for everything — "it may
 * have been stopped, or the login failed" — while the child's own last lines said which. Codes and phone numbers
 * never reach the words.
 */
export function noResultWhy(tail: string[], exitCode: number | null | undefined, stoppedByRun: boolean, net?: string | null): { status: SheetVerdict; why: string } {
  if (net) return { status: "Couldn't tell", why: `The environment did not answer the browser (${net}): a network problem on the way to the environment, not the product. Run the case again.` };
  if (stoppedByRun) return { status: "Not run", why: "The run was stopped before this case finished." };
  const clean = (s: string) => mask(s).replace(/\b\d{4,}\b/g, "…").replace(/\s+/g, " ").trim();
  const lines = tail.map((l) => String(l ?? "")).filter((l) => l.trim() && !l.startsWith("[spot]"));
  const login = [...lines].reverse().find((l) => /(\/login\b|log ?in|sign ?in|\botp\b)/i.test(l) && /(fail|invalid|could ?n[o']t|did not|didn't|timed? ?out|not reach|error|refused|expired|blocked)/i.test(l));
  if (login) return { status: "Not run", why: `The browser could not sign in, so the case's steps did not run: ${clean(login).slice(0, 200)}` };
  if (exitCode === null || exitCode === 137 || exitCode === 143) return { status: "Not run", why: `The browser was closed from outside before the case wrote a result${exitCode ? ` (exit ${exitCode})` : ""}: another run took the browser, or its server stopped. Run the case again.` };
  const last = lines.length ? clean(lines[lines.length - 1]).slice(0, 200) : "";
  return { status: "Couldn't tell", why: `The browser ended${typeof exitCode === "number" ? ` (exit code ${exitCode})` : ""} without writing a result.${last ? ` Its last words: “${last}”` : " It said nothing."} Nothing can be concluded.` };
}
export function loadSheetRun(id: string): SheetRun | null {
  const f = join(RUNS, `${id.replace(/[^\w.-]/g, "")}.json`);
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as SheetRun) : null;
}
export function listSheetRuns(limit = 30): Array<Pick<SheetRun, "id" | "sheet" | "startedAt" | "endedAt" | "status" | "total"> & { counts: Record<string, number>; left?: number }> {
  if (!existsSync(RUNS)) return [];
  return readdirSync(RUNS)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ f, t: statSync(join(RUNS, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t)
    .slice(0, limit)
    .map(({ f }) => {
      const r = JSON.parse(readFileSync(join(RUNS, f), "utf8")) as SheetRun;
      const counts: Record<string, number> = {};
      for (const c of r.cases) counts[c.status] = (counts[c.status] ?? 0) + 1;
      // a stopped run says how many cases it can still carry on with (the Continue button, 19 Dec 2026)
      let left = 0;
      // (not a campaign's own run: the campaign carries on by itself)
      if (r.status === "stopped" && !campaignRunIds().has(r.id)) try { left = leftOf(r).length; } catch { /* unreadable cases: no Continue */ }
      return { id: r.id, sheet: r.sheet, startedAt: r.startedAt, endedAt: r.endedAt, status: r.status, total: r.total, counts, ...(left ? { left } : {}) };
    });
}

/**
 * The verdict words when a failed step ran into Procol's own crash page (runPlan names it "Procol crashed — it
 * showed its error page …"), else null. A crash page is the product failing, never an automation gap.
 */
export function crashWhy(detail: string, stepNo: number, words: string): string | null {
  if (!/Procol crashed — it showed its error page/i.test(detail)) return null;
  const rest = detail.replace(/^.*?Procol crashed — it showed its error page “Oops! Something Broke Down…” during \S+\.\s*/i, "").slice(0, 200);
  return `At step ${stepNo} (${words}) Procol crashed: it showed its own error page “Oops! Something Broke Down…” instead of the screen.${rest ? ` ${rest}` : ""}`;
}

const SEV: Record<string, SheetBug["severity"]> = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };

/** Run the cases one by one. Resolves with the finished run; events stream through `emit`. */
/**
 * The screen before a case's action and the screen after it: the first and the last picture of its run's evidence
 * folder (procol-ui-tests/evidence/<planRunId>/: spotlight frames NN-<step>.png, the end frame NN-end.png). Pictures
 * already chosen are not repeated.
 */
function beforeAfterShots(planRunId: string | undefined, have: Shot[]): Shot[] {
  if (!planRunId) return [];
  const dir = join(here, "..", "..", "..", "procol-ui-tests", "evidence", planRunId);
  if (!existsSync(dir)) return [];
  const pngs = readdirSync(dir).filter((f) => /\.png$/i.test(f)).sort();
  if (!pngs.length) return [];
  const out: Shot[] = [];
  const first = pngs[0];
  const end = pngs.filter((f) => /-end\.png$/i.test(f)).pop() ?? pngs[pngs.length - 1];
  if (first !== end) out.push({ file: join(dir, first), caption: "Before — the screen the case starts from" });
  out.push({ file: join(dir, end), caption: "After — the screen when the case finished" });
  return out.filter((s) => !have.some((h) => h.file === s.file));
}

/**
 * BEFORE THE RUN — what stands between these cases and a real run on this company, as groups.
 *
 * Read from the cases themselves and from the company as it is now (nothing is changed, no model is asked for
 * the cases): which settings would have to be switched and whether that is allowed here, how many cases have
 * saved steps and how many the model still has to write, which start from an event no run can build, which are
 * for a person. The home guide and the Run tests page ask ONE question from it instead of finding out case by case.
 */
export interface Preflight {
  total: number;
  /** saved steps, nothing in the way */
  ready: number;
  /** the model writes their steps during the run */
  toWrite: number;
  toWriteIds: string[];
  /** is the model answering right now? (only asked when some cases need it) */
  modelUp: boolean | null;
  modelWhy?: string;
  forPerson: string[];
  noStart: string[];
  /** a setting that differs from what cases need: can = "yes" (switched and put back), "ask" (only with the tester's yes for this run), "no" (cannot be switched here) */
  settings: Array<{ key: string; name: string; needs: unknown; now: unknown; can: "yes" | "ask" | "no"; why: string; ids: string[] }>;
}
export async function preflight(cases: SheetCase[], companyId: number): Promise<Preflight> {
  const out: Preflight = { total: cases.length, ready: 0, toWrite: 0, toWriteIds: [], modelUp: null, forPerson: [], noStart: [], settings: [] };
  const cat = await settingsCatalog().catch(() => []);
  const blockers = settingBlockers();
  const now = new Map<string, unknown>();
  const want = new Map<string, { key: string; needs: unknown; ids: string[] }>();
  for (const c of cases) {
    // GMMCO (47053): the product approver "Step 1 Support" IS the Procol Support login the run uses, so a case that only
    // needs the Product approver runs here (4 Dec 2026)
    const approverIsUs = companyId === 47053 && /needs product approver\b/i.test(c.preconditions);
    if (/^\s*for a person to check\b/i.test(c.preconditions) && !approverIsUs) { out.forPerson.push(c.id); continue; }
    if (c.layer === "ui" && prepOf(c)?.unbuilt) { out.noStart.push(c.id); continue; }
    const listed = parseConfigs(c.configs);
    for (const n of listed) { const real = await nearestSettingKey(n.key).catch(() => null); if (real) n.key = real; }
    if (c.layer === "ui")
      for (const st of planFor(c)?.plan?.steps ?? [])
        if (st.step === "require_setting" && typeof st.args?.key === "string" && !listed.some((n) => n.key === st.args!.key) && cat.some((x) => x.key === st.args!.key))
          listed.push(...parseConfigs(`${st.args.key} = ${String(st.args.value ?? "On")}`));
    for (const n of listed) {
      const mark = `${n.key}=${JSON.stringify(n.value)}`;
      const w = want.get(mark) ?? { key: n.key, needs: n.value, ids: [] };
      w.ids.push(c.id);
      want.set(mark, w);
    }
    if (hasSavedSteps(c)) out.ready++;
    else { out.toWrite++; if (out.toWriteIds.length < 2000) out.toWriteIds.push(c.id); }
  }
  for (const w of want.values()) {
    const def = cat.find((x) => x.key === w.key);
    if (!now.has(w.key)) now.set(w.key, def ? (await currentValue(companyId, w.key).catch(() => ({ value: undefined }))).value : undefined);
    const cur = now.get(w.key);
    if (def && same(cur, w.needs)) continue; // already so: nothing to switch
    const [can, why]: ["yes" | "ask" | "no", string] = !def
      ? ["no", "Procol has no setting by this name"]
      : def.hidden
      ? ["no", "only a Procol employee can change it"]
      : blockers[w.key]
      ? ["no", "Procol did not take this change when it was tried before"]
      : ALLOWED.includes(companyId)
      ? ["yes", "switched for the case and put back after it"]
      : knownTestCompany(companyId)
      ? ["ask", "settings are not switched on this company unless you say so for this run"]
      : ["no", "this company is not a test workspace I know"];
    out.settings.push({ key: w.key, name: def?.name || w.key, needs: w.needs, now: cur, can, why, ids: w.ids });
  }
  out.settings.sort((a, b) => b.ids.length - a.ids.length);
  if (out.toWrite) { const m = await modelAnswers(); out.modelUp = m.ok; if (!m.ok) out.modelWhy = m.why; }
  return out;
}

/** The same, as the few plain sentences and the ONE question a tester reads before the run. */
export interface PreflightView {
  /** nothing to decide and nothing left out */
  clear: boolean;
  lines: string[];
  /** settings on a company where the switch needs the tester's yes for this run */
  ask?: { text: string; why: string; ids: string[] };
  /** left out whatever the answer, with the reason */
  out: Array<{ why: string; ids: string[] }>;
}
export function preflightWords(p: Preflight, company = "this company"): PreflightView {
  const n = (x: number, w = "case") => `${x.toLocaleString("en-IN")} ${w}${x === 1 ? "" : "s"}`;
  const val = (v: unknown) => (v === true ? "On" : v === false ? "Off" : String(v));
  const names = (list: Preflight["settings"]) => { const seen = [...new Set(list.map((s) => `${s.name} ${val(s.needs)}`))]; return seen.slice(0, 4).join(", ") + (seen.length > 4 ? ` and ${seen.length - 4} more` : ""); };
  const idsOf = (list: Preflight["settings"]) => [...new Set(list.flatMap((s) => s.ids))];
  const no = p.settings.filter((s) => s.can === "no");
  const noIds = new Set(idsOf(no));
  const ask = p.settings.filter((s) => s.can === "ask");
  const askIds = idsOf(ask).filter((id) => !noIds.has(id));
  const yes = p.settings.filter((s) => s.can === "yes");
  const yesIds = idsOf(yes).filter((id) => !noIds.has(id));
  const v: PreflightView = { clear: true, lines: [], out: [] };
  if (p.ready) v.lines.push(`${n(p.ready)} can start straight away.`);
  if (p.toWrite && p.modelUp !== false) v.lines.push(`${n(p.toWrite)}: I write the steps as I go.`);
  if (p.toWrite && p.modelUp === false) { v.clear = false; v.lines.push(`The model that writes the steps is not answering (${p.modelWhy}). ${n(p.toWrite)} wait for it and run when it is back${p.ready ? `; the other ${p.ready.toLocaleString("en-IN")} run now` : ""}.`); }
  if (yesIds.length) v.lines.push(`${n(yesIds.length)} need a setting switched (${names(yes)}). I switch it for the case and put it back.`);
  if (noIds.size) {
    v.clear = false;
    const whys = [...new Set(no.map((s) => s.why))];
    for (const w of whys) { const part = no.filter((s) => s.why === w); const ids = idsOf(part); v.out.push({ why: `It needs ${names(part)} — ${w}.`, ids }); v.lines.push(`${n(ids.length)} left out: ${ids.length === 1 ? "it needs" : "they need"} ${names(part)}, and ${w}.`); }
  }
  if (p.noStart.length) { v.clear = false; v.out.push({ why: "It starts from an event I cannot build yet.", ids: p.noStart }); v.lines.push(`${n(p.noStart.length)} left out: ${p.noStart.length === 1 ? "it starts" : "they start"} from an event I cannot build yet.`); }
  if (p.forPerson.length) v.lines.push(`${n(p.forPerson.length)} ${p.forPerson.length === 1 ? "is" : "are"} for a person to check, so not run.`);
  if (askIds.length) {
    v.clear = false;
    v.ask = {
      text: `${n(askIds.length)} need a setting switched on ${company}. May I switch it for this run?`,
      why: `${ask.length === 1 ? "The setting" : "The settings"}: ${names(ask)}. Each one is switched for its case and put back straight after.`,
      ids: askIds,
    };
  }
  return v;
}

/** cases whose steps the model did not write just now, so they ran from the saved ones (read once by the run loop) */
const modelMissed = new Set<string>();

/** Can this case run without the model writing its steps? UI: a saved plan of this very case; API: a saved, validated plan. */
export function hasSavedSteps(c: SheetCase): boolean {
  if (isFeatureCase(c)) return true;
  if (c.layer === "api") return !!savedApiPlan(c);
  const st = planFor(c);
  const sp = prepOf(c);
  return !!st && st.meta.source !== "fallback" && !!st.plan?.steps?.length && (st.meta.state ?? "none") === (sp?.prepared && !sp.unbuilt ? sp.state : "none");
}
/** The saved API plan of this very case (same id AND title), validated when it was stored. */
function savedApiPlan(c: SheetCase) {
  const sp = storedApiPlan(c.id);
  return sp && sp.meta.validated && sp.plan && (!sp.meta.title || sp.meta.title.trim() === c.title.trim()) && sp.meta.coverage !== "none" ? sp : undefined;
}

export async function runSheetCases(cases: SheetCase[], opts: { companyId: number; sheet: string; headed?: boolean; repair?: boolean | "light"; understand?: boolean; /** the tester said, for THIS run: switch the settings the cases need on this company and put them back */ switchSettings?: boolean; /** set: a stuck case is set aside with a question (checks/runAsks.ts) instead of being marked; answers come through answerRunAsk */ onAsk?: (a: RunAsk) => void; /** the company's name, for the questions */ companyName?: string; /** how long the run waits at its end for answers still open (minutes; default 0) */ askWaitMin?: number; /** carry on this stopped run: its finished cases stay, `cases` are the ones still to run (continueSheetRun) */ resume?: { run: SheetRun; how: "continue" | "server restart" }; /** no notification at the end (a campaign's module runs: the campaign sends one) */ quiet?: boolean; /** the agent's shared browser for this run (a campaign passes its own, so its modules sign in once; it closes it) */ browserKey?: string; /** stand-ins for the unit tests of the same-cause rule (scripts/session-unit-tests.ts) — never set by the app */ doubles?: { runCase: (c: SheetCase, modelDown: boolean) => Promise<{ status: SheetVerdict; why: string }>; model: () => Promise<{ ok: boolean; why: string }>; app: () => Promise<{ ok: boolean; why: string }>; minuteMs: number; noSave?: boolean }; emit: (e: SheetEvent) => void }): Promise<SheetRun> {
  if (active) throw new Error(`a sheet run is already going (${active.id}) — wait for it or stop it`);
  const run: SheetRun = opts.resume
    ? (() => {
        // CARRY ON (19 Dec 2026): the same record — what finished stays, the stopped/not-started cases run now
        const r = opts.resume!.run;
        const kept = (r.cases ?? []).filter((x) => !cases.some((c) => c.id === x.id));
        const ids = r.ids ?? [...kept.map((x) => x.id), ...cases.map((c) => c.id)];
        return { ...r, status: "running" as const, endedAt: undefined, blocks: undefined, cases: kept, ids, total: ids.length, pid: process.pid, continued: [...(r.continued ?? []), { at: new Date().toISOString(), how: opts.resume!.how, left: cases.length }] };
      })()
    : { id: `sheet-${opts.doubles ? "test-" : ""}${Date.now().toString(36)}`, sheet: opts.sheet, companyId: opts.companyId, startedAt: new Date().toISOString(), status: "running", total: cases.length, cases: [], pid: process.pid, ids: cases.map((c) => c.id) };
  // the questions a browser case asked while it ran (its "tester" events), kept with the case when it is recorded
  const asked = new Map<string, string[]>();
  const emitOut = opts.emit;
  let liveCase = "";
  // THE WATCHDOG's clock (watchdog.ts): the case's own words and steps are signs of life; pictures are not (a frozen
  // screen still sends pictures)
  let lastLife = Date.now();
  opts = { ...opts, emit: (e: SheetEvent) => {
    if (e.type === "case-start") { liveCase = e.id; Object.assign(sheetLive, { plan: [], written: [], restarting: false, planAt: 0, planEnd: false }); }
    if (e.type !== "frame" && e.type !== "spot") lastLife = Date.now();
    // the agent's pictures reach the shared live view too, so a run nobody's tab started (Continue, a restart) is watchable
    if (e.type === "frame" && e.frame && !(e as { pane?: string }).pane) {
      if (sheetLive.caseId !== liveCase) Object.assign(sheetLive, { caseId: liveCase, frame: null, side: null, sideLabel: "", sideState: "" });
      sheetLive.frame = e.frame;
      sheetLive.at = Date.now();
    }
    // the vendor portal's picture beside the buyer's (the agent's second tab, 21 Dec)
    if (e.type === "frame" && e.frame && (e as { pane?: string }).pane === "side") {
      if (sheetLive.caseId !== liveCase) Object.assign(sheetLive, { caseId: liveCase, frame: null, side: null, sideLabel: "", sideState: "" });
      Object.assign(sheetLive, { side: e.frame, sideLabel: (e as { label?: string }).label ?? "Vendor portal" });
    }
    if (e.type === "tester" && !e.ask?.answered && e.ask?.question) asked.set(e.id, [...(asked.get(e.id) ?? []), String(e.ask.question).replace(/\s+/g, " ").trim()]);
    emitOut(e);
  } };
  let stopped = false;
  let stopChild: (() => void) | null = null;
  const answers = new Map<string, string>();
  active = { id: run.id, stop: () => { stopped = true; stopChild?.(); }, answers };
  // one browser for the whole run (or the whole campaign, which passes its own key): signed in once (claudeCase.ts)
  const browserKey = opts.browserKey ?? run.id;
  let restartAsked = false;
  restartHook = (id) => { if (!liveCase || liveCase.toUpperCase() !== id.toUpperCase()) return false; restartAsked = true; sheetLive.restarting = true; stopChild?.(); return true; };
  // the Mac stays awake while the run goes (19–20 Dec: it slept from 00:20 and 25 GMMCO cases froze). caffeinate -i
  // stops idle sleep, -s system sleep on power; closing the lid on battery still sleeps.
  const awake = opts.doubles || process.platform !== "darwin" ? null : (() => { try { return spawnProc("caffeinate", ["-i", "-s", "-w", String(process.pid)], { stdio: "ignore" }); } catch { return null; } })();
  save(run);
  // THE SAME REASON AGAIN AND AGAIN (runBlocks.ts). Two reasons are about the moment and not about the case: the
  // model that writes the steps is not answering, or the test site cannot be reached. After three cases in a row
  // stopped by one of them the run asks whether it is still so. Model: cases with saved steps go on, the others
  // are put aside and run when it answers again. Site: the run waits. Either way the tester reads it ONCE.
  const queue: Array<{ c: SheetCase; i: number; again?: boolean }> = cases.map((c, i) => ({ c, i }));
  const aside: SheetCase[] = []; // waiting for the model
  const streak = { model: [] as string[], network: [] as string[] };
  let modelDown = "";
  let modelAskedAt = 0;
  let netWaits = 0;
  let asideRounds = 0;
  const say = (cause: "model" | "network", text: string, waiting?: number) => opts.emit({ type: "block", cause, say: text, ...(waiting ? { waiting } : {}) });
  const WAIT_MIN = Number(process.env.SHEET_BLOCK_WAIT_MIN ?? 15);
  // ASK AS YOU GO (runAsks.ts): a case stuck on something the tester can tell is set aside with one question; the
  // run goes on; an answer changes the case (or the run) and the case gets its turn again.
  const parked = new Map<string, { ask: RunAsk; items: Parked[] }>();
  const askedOf = new Map<string, number>();
  let howAsks = 0;
  let grant = opts.switchSettings === true;
  const record = (r: SheetRunCase) => {
    const q = [...(r.questions ?? []), ...(asked.get(r.id) ?? []), ...(r.ask?.text ? [r.ask.text] : [])];
    if (q.length) r.questions = [...new Set(q)];
    run.cases.push(r); save(run); opts.emit({ type: "case-done", result: r });
  };
  /** take the answers that came in: run the cases again as the answer says, or let their first result stand */
  const drain = (): boolean => {
    let any = false;
    for (const [id, value] of [...answers]) {
      answers.delete(id);
      const p = parked.get(id);
      if (!p) continue;
      parked.delete(id);
      any = true;
      const res = applyAnswer(p.ask, value, p.items);
      if (res.grant) grant = true;
      opts.emit({ type: "answered", ask: id, did: res.did });
      for (const x of res.leave) record({ ...(x.r as SheetRunCase), why: `${x.r.why}${/out\b/i.test(res.did) ? " Left out, as you chose." : ""}` });
      queue.push(...res.requeue.map((c) => ({ c, i: cases.findIndex((k) => k.id === c.id), again: true })));
    }
    return any;
  };
  const askModel = opts.doubles?.model ?? modelAnswers;
  const askApp = opts.doubles?.app ?? (() => appAnswers(opts.companyId));
  const MIN_MS = opts.doubles?.minuteMs ?? 60_000;
  /** Take the just-recorded results of these cases back out: they are run again, or reported as one group. */
  const takeBack = (ids: string[]) => {
    const back = run.cases.filter((r) => ids.includes(r.id)).map((r) => r.case!).filter(Boolean);
    run.cases = run.cases.filter((r) => !ids.includes(r.id));
    return back;
  };
  /**
   * THE WATCHDOG (19 Dec 2026, Aanya: "it restarts a case that's frozen"): a case with no sign of life for FROZEN_MIN
   * minutes is ended and started once more; frozen twice, it is "Couldn't tell" with that reason and the run goes on.
   */
  const FROZEN_MS = (opts.doubles ? opts.doubles.minuteMs : 60_000) * Number(process.env.SPINE_FROZEN_MIN ?? 10);
  const watched = async (c: SheetCase, fn: () => Promise<SheetRunCase>, refresh?: () => void): Promise<SheetRunCase> => {
    for (let attempt = 1; ; attempt++) {
      lastLife = Date.now();
      let froze = false;
      const timer = setInterval(() => {
        if (stopped || Date.now() - lastLife < FROZEN_MS) return;
        froze = true;
        clearInterval(timer);
        opts.emit({ type: "line", id: c.id, line: `Watchdog: nothing happened for ${Math.round(FROZEN_MS / 60_000) || 1} minutes, so this try is ended${attempt === 1 ? " and the case starts again" : ""}.` });
        stopChild?.();
      }, Math.min(15_000, Math.max(50, FROZEN_MS / 4)));
      let r: SheetRunCase;
      try { r = await fn(); } finally { clearInterval(timer); }
      if (restartAsked && !stopped) {
        // the tester corrected the steps while it ran: start again with them (not a freeze — the count stays)
        restartAsked = false; attempt--;
        refresh?.();
        opts.emit({ type: "line", id: c.id, line: "» Starting this case again with your corrected steps." });
        continue;
      }
      if (!froze || stopped) return attempt > 1 ? { ...r, watchdog: attempt - 1 } : r;
      if (attempt >= 2) return { ...base(c, "Couldn't tell", `The case froze twice (nothing happened for ${Math.round(FROZEN_MS / 60_000) || 1} minutes each time), so the watchdog ended it. This is the automation getting stuck, not a bug in Procol.`, r.ms), steps: r.steps ?? [], watchdog: 2 };
    }
  };
  try {
    for (let qi = 0; qi < queue.length || aside.length || parked.size; qi++) {
      drain();
      if (qi >= queue.length && aside.length) {
        // the sheet is through and cases are still waiting for the model: give it time, then run them — or say so ONCE
        asideRounds++;
        const back = !stopped && asideRounds <= 2 && (modelDown ? await waitFor(askModel, /budget/.test(modelDown) ? Math.min(WAIT_MIN, 3) : WAIT_MIN, (l) => say("model", l, aside.length), `${aside.length} case${aside.length === 1 ? " is" : "s are"} waiting for the model (${modelDown}).`, () => stopped, MIN_MS) : true);
        if (back) {
          modelDown = "";
          say("model", `The model is answering again — running the ${aside.length} case${aside.length === 1 ? "" : "s"} that waited.`);
          queue.push(...aside.splice(0).map((w) => ({ c: w, i: cases.indexOf(w), again: true })));
          qi--;
          continue;
        }
        const why = `The model that turns steps into actions was not answering during this run (${modelDown || "it stopped again"}). This case has no saved steps, so it could not start. Nothing is wrong with the case: run it again.`;
        for (const w of aside.splice(0)) { const r = base(w, "Not run", stopped ? "The run was stopped before this case." : why, 0); run.cases.push(r); opts.emit({ type: "case-done", result: r }); }
        save(run);
      }
      if (qi >= queue.length) {
        // every case has had its turn; some are set aside with a question. Wait a while for the tester, then let the
        // first results stand — each keeps its question, so an answer after the run still runs it again.
        if (parked.size && !stopped) {
          const until = Date.now() + (opts.doubles ? opts.askWaitMin ?? 0 : waitMin(opts.askWaitMin ?? 0)) * MIN_MS; // unit tests keep their own wait
          if (Date.now() < until) opts.emit({ type: "waiting", cases: [...parked.values()].reduce((n, p) => n + p.items.length, 0), questions: parked.size });
          while (parked.size && !answers.size && !stopped && Date.now() < until) await new Promise((r) => setTimeout(r, Math.min(1500, MIN_MS)));
          if (drain()) { qi--; continue; }
        }
        for (const p of parked.values()) for (const x of p.items) record({ ...(x.r as SheetRunCase), ask: { id: p.ask.id, kind: p.ask.kind, text: p.ask.text, ...(p.ask.need ? { need: p.ask.need } : {}) }, why: stopped ? x.r.why : `${x.r.why} I asked about this and had no answer yet: answer the question and I run it again.` });
        parked.clear();
        break;
      }
      const { c, i } = queue[qi];
      if (stopped) {
        run.cases.push(base(c, "Not run", "The run was stopped before this case.", 0));
        continue;
      }
      if (modelDown) {
        // ask again every ten minutes; meanwhile a case that needs the model waits, one with saved steps runs
        if (Date.now() - modelAskedAt > 10 * 60_000) {
          modelAskedAt = Date.now();
          if ((await askModel()).ok) { modelDown = ""; say("model", "The model is answering again."); }
        }
        if (modelDown && !hasSavedSteps(c)) { aside.push(c); continue; }
      }
      opts.emit({ type: "case-start", id: c.id, title: c.title, index: i + 1, total: cases.length });
      const line = (l: string) => opts.emit({ type: "line", id: c.id, line: mask(l) });
      const t0 = Date.now();
      let r: SheetRunCase;
      let u: CaseUnderstanding | null = null;
      try {
        // a feature pack's case is a scripted API automation: no reading, no settings, no model — it runs as written
        if (isFeatureCase(c)) r = await runFeatureCase(c, line); else {
        // Read the case first (the runner prompt + the sheet's PRD): its checks, what the PRD says must be true,
        // and anything it needs that this run cannot use. The PRD is the judge, never the code under test.
        if (opts.understand !== false && !modelDown) {
          const prd = prdForSheet(opts.sheet);
          line(prd ? `Reading the case against the PRD "${prd.name}"…` : "Reading the case…");
          u = await understandCase(c, prd).catch(() => null);
          // GMMCO (47053): the product approver "Step 1 Support" IS the Procol Support login this run uses — "another buyer
          // login" for an approval is not missing here (4 Dec 2026, DEG-048/049 blocked for an approver the run already is)
          if (u?.blocked && opts.companyId === 47053 && /approv/i.test(u.blocked) && !/vendor|email|sms/i.test(u.blocked)) {
            line(`The case asks for the product approver — on GMMCO that is this very login (Step 1 Support), so it runs here.`);
            u = { ...u, blocked: null, needs: u.needs.filter((n) => n !== "another_buyer_login") };
          }
          if (u?.difference) line(`The case and the PRD differ — judging by the PRD: ${u.difference}`);
        }
        let cc: SheetCase = u?.judgeBy ? { ...c, oracle: oracleText(u) } : c;
        // START DATA, FOUND FIRST (startData.ts, 19 Dec 2026): the records the case starts from go into its Test Data;
        // none on the company → "Not run — needs set-up" before any browser starts
        let needSetUp = "";
        if (cc.layer === "ui" && !opts.doubles) {
          const sd = await startData(cc, opts.companyId, line).catch((e) => { line(`Start data could not be looked up (${String((e as Error).message).slice(0, 100)}); the case runs as written.`); return null; });
          if (sd?.note) cc = { ...cc, testData: [cc.testData, sd.note].filter((x) => x && String(x).trim()).join("\n") };
          if (sd?.missing) needSetUp = sd.missing;
        }
        // A case that needs a company set up a certain way: its "Configs Needed" names the settings (else they are
        // looked up from the pre-condition's words); switch them for this case, switch them back.
        const listed = parseConfigs(c.configs);
        // a setting the case names loosely is read as the one Procol setting that carries all its words
        for (const n of listed) { const real = await nearestSettingKey(n.key).catch(() => null); if (real && real !== n.key) { line(`"${n.key}" is read as Procol's setting ${real}.`); n.key = real; } }
        // …and the settings its stored plan asks for (require_setting{key}) — the compiler writes one for a
        // needed setting instead of calling it a gap (12 Nov: 181 sourcing cases were partial for this alone)
        // …unless the setting is one only a Procol employee can switch and the case never named it: then the plan's
        // guess is dropped and the company is taken as it is (3 Dec 2026, GMMCO: the plan asked for is_po_enabled —
        // the PO module licence, off and hidden — for a Create PO the company already allows; four flows were blocked)
        if (c.layer === "ui") {
          const cat = await settingsCatalog().catch(() => [] as Array<{ key: string; hidden?: boolean }>);
          for (const st of planFor(c)?.plan?.steps ?? [])
            if (st.step === "require_setting" && typeof st.args?.key === "string" && !listed.some((n) => n.key === st.args!.key) && (await isSettingKey(st.args.key))) {
              const def = cat.find((x) => x.key === st.args!.key);
              const cur = def ? (await currentValue(opts.companyId, st.args.key).catch(() => ({ value: undefined }))).value : undefined;
              const wanted = parseConfigs(`${st.args.key} = ${String(st.args.value ?? "On")}`)[0];
              if (wanted && same(cur, wanted.value)) continue; // already so
              if (def?.hidden) { dropRequire(c.id, st.args.key); line(`The plan asked to switch ${st.args.key}, which the case never names and only a Procol employee can switch — the run takes the company as it is.`); continue; }
              listed.push(...parseConfigs(`${st.args.key} = ${String(st.args.value ?? "On")}`).map((n) => ({ ...n, why: "the case's plan needs it (require_setting)" })));
            }
        }
        // a stop must also end the repairs and the second opinions of the case in hand, not only skip the next cases
        // (24 Nov: "skip the rest" during a repair waited for a whole new attempt, event build and all)
        const caseOpts = { ...opts, applied: listed.map((n) => n.key), stopped: () => stopped, modelDown: !!modelDown, grant };
        // a browser case goes to the agent when it is available (claude/claudeCase.ts): it drives a Chrome spine watches
        // live and narrates each step; otherwise the built-in runner (16 Dec 2026)
        const viaAgent = async (x: SheetCase): Promise<SheetRunCase> => {
          let a: Awaited<ReturnType<typeof runCaseWithAgent>>;
          Object.assign(sheetLive, { caseId: x.id, sheet: x.sheet, companyId: opts.companyId, written: [...(x.steps ?? [])], plan: [], restarting: false, planAt: 0, planEnd: false });
          // 22 Dec ("if i can see it on my platform then why another browser is opening here?"): the platform's live pane is
          // the view; a Chrome window on the Mac only when SPINE_AGENT_WINDOW=1, whatever "headed" the page sent
          try { a = await runCaseWithAgent(x, { companyId: opts.companyId, visible: process.env.SPINE_AGENT_WINDOW === "1", browserKey, onPlan: (p) => { if (sheetLive.caseId === x.id) Object.assign(sheetLive, { plan: p, planAt: 0, planEnd: false }); }, onStep: (n, end) => { if (sheetLive.caseId === x.id) Object.assign(sheetLive, { planAt: n, planEnd: !!end }); } }, line, (f, pane) => opts.emit(pane ? { type: "frame", frame: f, pane: "side", label: "Vendor portal" } as any : { type: "frame", frame: f }), (s) => (stopChild = s)); }
          catch (e) {
            // the agent's browser could not start: the built-in runner takes the case, so the run never stops on it
            line(`» The live browser could not start (${mask((e as Error).message).slice(0, 120)}), so this case runs on the built-in runner.`);
            return runUiWithRepair(x, caseOpts, line, (s) => (stopChild = s), (ev) => opts.emit(ev));
          }
          const rr = base(x, a.status, a.why, a.ms);
          rr.steps = a.steps;
          if (a.trace) rr.agent = a.trace;
          if (a.bug) rr.bug = { ...a.bug, shots: [] };
          if (a.settings?.length) rr.settings = a.settings;
          if (a.questions?.length) rr.questions = a.questions;
          if (a.shots?.length) rr.shots = a.shots;
          return rr;
        };
        const runOne = () => watched(cc, () => runBare(), () => {
          // the corrected case from the sheet store (steps, data, expected) — the rest of this case's set-up stays
          const f = sheetCaseById(cc.id, cc.sheet);
          if (f) cc = { ...cc, steps: f.steps, expected: f.expected, preconditions: f.preconditions, testData: f.testData };
        });
        const runBare = () => opts.doubles ? opts.doubles.runCase(cc, !!modelDown).then((d) => base(cc, d.status, d.why, 0)) : (cc.layer === "api" && !(agentEngine().ok && process.env.SPINE_API_VIA_AGENT === "on") ? runApiCase(cc, opts.companyId, line, !!modelDown, (q) => opts.emit({ type: "request", id: cc.id, ...q })) : agentEngine().ok ? viaAgent(cc) : runUiWithRepair(cc, caseOpts, line, (s) => (stopChild = s), (e) => opts.emit(e)));
        // The single-stage drawer re-renders when its event type is changed and loses the choice (the drawer
        // "closed before Save"): 6 cases in a row on 10 Nov, 20 min each. The create screen opens with the
        // company's default event type, so a case whose plan configures one (rfq / rfp / auction — the values
        // of EVENT_TYPE in the dashboard) gets default_event_type switched to it for the case, and back.
        // The plan's FIRST configure_single_stage names the type the fresh create screen must open with; it wins
        // over the sheet's own default_event_type line (13 Nov, SRC-AUC-006: the sheet said "auction" because the
        // case is about an auction, but the plan reaches Dutch through an RFQ that is converted — its first screen
        // is the RFQ's, and opening it as an auction lost the RFQ choice in the drawer).
        if (c.layer === "ui" && !modelDown && !opts.doubles && !agentEngine().ok) await ensureStoredTextPlan(c, line, opts.companyId);
        if (c.layer === "ui") {
          const planned = planFor(c)?.plan?.steps?.find((st: { step: string; args?: Record<string, unknown> }) => st.step === "configure_single_stage")?.args?.eventType;
          if (typeof planned === "string" && ["rfq", "rfp", "auction"].includes(planned)) {
            const have = listed.find((n) => n.key === "default_event_type");
            if (!have) listed.push({ key: "default_event_type", value: planned, why: "the create screen must open with this event type (the drawer loses a changed type)" });
            else if (have.value !== planned) { have.value = planned; have.why = `the plan's first create screen is the ${planned.toUpperCase()} one (the sheet said ${JSON.stringify(have.value)}; the drawer loses a changed type)`; }
          }
        }
        const setting = listed.length ? `the settings in its "Configs Needed"` : companySetting(c.preconditions);
        if (u?.blocked) r = base(c, "Not run", `Blocked: ${u.blocked}`, 0);
        else if (needSetUp) r = base(c, "Not run", needSetUp, 0);
        else if (setting) {
          const needed = listed.length ? listed.map((n) => ({ key: n.key, value: n.value, why: n.why ?? "named in the case" })) : await settingsFor(setting).catch(() => null);
          if (!needed) {
            r = base(c, "Not run", `It needs ${setting}, and no company setting in Procol's settings catalogue clearly means that, so the company could not be set up for it. Run it on a company set up as it says.`, 0);
            addToBacklog(c, "starting event not built", r.why, ["looked for a matching company setting"]);
          } else {
            line(`This case needs ${setting} — that is the company setting ${needed.map((n) => `${n.key} = ${JSON.stringify(n.value)}`).join(", ")}.`);
            const out = await withSettings(opts.companyId, needed, c.id, line, runOne, grant);
            if ("refused" in out) {
              r = /^BLOCKED/.test(out.refused)
                ? base(c, "Not run", `Blocked: it needs ${needed.map((n) => `${n.key} = ${JSON.stringify(n.value)}`).join(", ")}, and that setting cannot be switched on the test company (${out.refused.replace(/^BLOCKED — /, "")}). Run it on a company already set up that way.`, 0)
                : base(c, "Not run", `It needs ${setting} (${needed.map((n) => n.key).join(", ")}), but the setting could not be switched: ${out.refused}.`, 0);
            } else {
              r = out.result;
              r.settings = out.changed;
              if (out.changed.length) r.why += ` Ran with ${out.changed.map((ch) => `${ch.key} switched from ${JSON.stringify(ch.from)} to ${JSON.stringify(ch.to)}`).join(", ")}; switched back afterwards.`;
            }
          }
        } else r = await runOne();
        }
      } catch (e) {
        r = base(c, "Couldn't tell", `The run broke before it could finish: ${mask((e as Error).message)}.`, 0);
      }
      r.case = c;
      // stuck on something the tester can tell? set it aside with one question and go on (not recorded now)
      if (opts.onAsk && !stopped && !isFeatureCase(c)) {
        const a = askFor(c, r, { asked: askedOf.get(c.id) ?? 0, howAsks, company: opts.companyName ?? "this company", openIds: new Set(parked.keys()) });
        if (a) {
          r.ms = Date.now() - t0;
          askedOf.set(c.id, (askedOf.get(c.id) ?? 0) + 1);
          const have = parked.get(a.id);
          if (have) { have.items.push({ c, r }); have.ask.caseIds.push(c.id); }
          else { parked.set(a.id, { ask: a, items: [{ c, r }] }); if (a.kind === "how") howAsks++; }
          opts.onAsk({ ...(have?.ask ?? a) });
          opts.emit({ type: "ask", ask: { ...(have?.ask ?? a) } });
          line("I set this one aside and asked about it. Going on with the next.");
          continue;
        }
      }
      if (modelMissed.delete(c.id)) r.modelMissed = true;
      if (u) {
        r.understanding = u;
        if (u.difference && !/^Blocked/.test(r.why)) r.why += ` Note: the case differs from the PRD (${u.difference}); it was judged by the PRD — correct the case.`;
        if (r.bug && u.difference) r.bug.expected = u.judgeBy;
      }
      r.ms = Date.now() - t0;
      // a bug reaches the Bugs page and the bug sheet in the team's plain words (src/ai/plainWords.ts); the
      // automation's technical wording stays beside it as `technical` for the engineer
      if (r.bug && process.env.PLAIN_BUGS !== "0") {
        try {
          const b = r.bug as any;
          const p = await plainBug({ title: b.title, module: c.module, whatHappened: b.whatHappened, expected: b.expected, steps: c.steps, technical: [b.where ? `Where: ${b.where}` : "", b.appSaid ? `The app said: ${b.appSaid}` : "", `Test case ${c.id} on company ${opts.companyId}.`].filter(Boolean).join(" ") });
          b.technical = { title: b.title, whatHappened: b.whatHappened, expected: b.expected };
          b.title = p.bug; b.whatHappened = `${p.whatGoesWrong} What actually happens: ${p.whatActuallyHappens}`; b.expected = p.whatShouldHappen; b.howToSeeIt = p.howToSeeIt; b.howItWasVerified = p.howItWasVerified;
          line("Bug written in plain words.");
        } catch { /* the technical wording stands */ }
      }
      record(r);
      // Is it the same passing reason for the third time running? A case that ran from its saved steps says nothing
      // about the model either way (it neither counts nor clears the count) — unless it had to fall back to them.
      const blockedBy = stopped ? null : causeOf(r.status, r.why);
      let cause: "model" | "network" | null = null;
      if (blockedBy === "network") { streak.model = []; streak.network.push(c.id); if (streak.network.length >= 3) cause = "network"; }
      else {
        streak.network = [];
        if (blockedBy === "model" || r.modelMissed) { streak.model.push(c.id); if (streak.model.length >= 3) cause = "model"; }
        else if (!hasSavedSteps(c)) streak.model = [];
      }
      if (!cause) continue;
      // only the cases this reason really stopped are taken back (one that fell back to its saved steps has its result)
      const ids = (cause === "model" ? streak.model : streak.network).splice(0).filter((id) => { const x = run.cases.find((rc) => rc.id === id); return !!x && causeOf(x.status, x.why) === cause; });
      if (cause === "model") {
        const m = await askModel();
        modelAskedAt = Date.now();
        if (m.ok) continue; // the model answers: these three could not be written for their own reasons
        modelDown = m.why;
        const back = takeBack(ids);
        aside.push(...back.filter((b) => !hasSavedSteps(b)));
        // a case with saved steps is run from them straight away
        queue.splice(qi + 1, 0, ...back.filter((b) => hasSavedSteps(b)).map((b) => ({ c: b, i: cases.indexOf(b), again: true })));
        say("model", `The model that turns steps into actions is not answering (${m.why}). Cases with saved steps keep running. The others wait and run when it answers again.`, aside.length);
        save(run);
      } else {
        if ((await askApp()).ok) { queue.splice(qi + 1, 0, ...takeBack(ids).map((b) => ({ c: b, i: cases.indexOf(b), again: true }))); continue; } // reachable again already: those three get their turn again
        netWaits++;
        const back = netWaits <= 3 && (await waitFor(askApp, WAIT_MIN, (l) => say("network", l), "The test site cannot be reached (is the VPN on?). The run is waiting — no case is being marked.", () => stopped, MIN_MS));
        const again = takeBack(ids);
        if (back) {
          say("network", `The test site is back — carrying on from the ${again.length} cases it interrupted.`);
          queue.splice(qi + 1, 0, ...again.map((b) => ({ c: b, i: cases.indexOf(b), again: true })));
        } else if (!stopped) {
          // not coming back: one reason for everything left, and the run ends here instead of marking each for hours
          const why = `The test site could not be reached (waited ${WAIT_MIN} minutes). The run stopped here. Check the VPN and run these again.`;
          const left = [...again, ...queue.slice(qi + 1).map((q) => q.c), ...aside.splice(0)];
          for (const w of left) run.cases.push(base(w, "Not run", why, 0));
          say("network", `The test site did not come back. ${left.length} cases were not run.`);
          save(run);
          break;
        }
      }
    }
  } finally {
    run.blocks = groupBlocks(run.cases);
    run.status = stopped ? "stopped" : "done";
    run.endedAt = new Date().toISOString();
    run.summary = runSummary(run);
    save(run);
    active = null;
    restartHook = null;
    try { awake?.kill(); } catch { /* gone */ }
    if (!opts.browserKey) closeAgentBrowser(browserKey);
    if (!opts.doubles && !opts.quiet) tellTester(run);
  }
  opts.emit({ type: "done", run });
  return run;
}

/** The event a case ran on: the start state built for it, else the last project the browser had open (a case that creates its event). */
function eventOf(context: Record<string, unknown> | undefined, steps: Array<{ detail?: string; evidence?: { url?: string } }> | undefined): SheetRunCase["event"] {
  const uuid = typeof context?.eventGroupUuid === "string" ? context.eventGroupUuid : "";
  if (uuid) return { key: uuid, label: typeof context?.title === "string" && context.title ? `"${context.title}"` : `event ${uuid.slice(0, 8)}` };
  // the project page's address, or the publish step's own words ("published as Z2tna2dj", "project Z2tna2dj")
  const project = (steps ?? []).map((s) => s.evidence?.url?.match(/\/project\/([A-Za-z0-9]{6,})/)?.[1] ?? s.detail?.match(/\b(?:published as|project) ((?=[A-Za-z]*\d)[A-Za-z0-9]{6,12})\b/)?.[1]).filter((x): x is string => !!x).at(-1);
  return project ? { key: project, label: `project ${project}` } : undefined;
}

/**
 * The first step of a browser run that was not done — a part nobody answered, one the tester skipped, one with no
 * step — or -1. Steps the run marked "not reached" because of it are not parts of their own. A step done by hand
 * is done (by a person), and the plan's own "skip" (a deliberate leave-out of a negative case) is done too.
 */
export function firstPartNotDone(steps: Array<{ status: string; detail?: string; byHand?: boolean }>): number {
  return steps.findIndex((s) => s.status === "skipped" && !s.byHand && !/^(not reached|done by you in the browser)\b/i.test(s.detail ?? "") && /nobody answered|not tested|no step for|skipped — you said/i.test(s.detail ?? ""));
}

/**
 * THE START STATE THE RUN BUILDS (cause A): the writer's sheetPrep names the state; the case's own numbers
 * (stateRecipe: "Vendor 1 … INR 100 for 6 pieces on Line 1") go into the build's shape, and a vendor's price on a
 * live event means that bid is in. Without this every built event carried the builder's default price (139).
 */
export function prepOf(c: SheetCase): ReturnType<typeof sheetPrep> {
  const sp = sheetPrep(c);
  if (!sp || !sp.prepared || sp.unbuilt) return sp;
  const r = recipeFrom(c);
  if (!hasNumbers(r)) return sp;
  return { ...sp, state: stateFor(sp.state, r), shape: { ...(sp.shape ?? {}), ...shapeFrom(r) } };
}

/** "QA Counter Offer RFQ" in the case and "the QA Counter Offer RFQ" in a step are the same name. */
const sameTitle = (a: string, b: string) => {
  const n = (x: string) => x.toLowerCase().replace(/[“”"']/g, "").replace(/^(the|a|an)\s+/, "").replace(/\s+/g, " ").trim();
  return !!n(a) && !!n(b) && (n(a) === n(b) || n(a).includes(n(b)) || n(b).includes(n(a)));
};

function base(c: SheetCase, status: SheetVerdict, why: string, ms: number): SheetRunCase {
  return { id: c.id, title: c.title, module: c.module, layer: c.layer, priority: c.priority, status, why, steps: [], shots: [], ms, case: c };
}

/** A pre-condition that needs a particular company configuration ("Company with eRFX switched off"). */
export function companySetting(pre: string): string | null {
  const t = String(pre ?? "").trim();
  if (!t || /^the buyer can (create events|see purchase requisitions)/i.test(t)) return null;
  const m = t.match(/\b((?:a |the )?compan(?:y|ies) (?:with|where|whose|that|which|without)[^.;]*|[^.;]*\b(?:switched|turned) (?:on|off)\b[^.;]*|[^.;]*\bconfig(?:uration)? (?:is )?(?:on|off|enabled|disabled)\b[^.;]*)/i);
  return m ? m[1].trim().replace(/^(a|the) /i, "a ") : null;
}


/** require_setting steps the preflight refused to adopt, by case id (sheetRunner: a hidden setting the case never named) */
const DROP_REQUIRE = new Map<string, Set<string>>();
function dropRequire(caseId: string, key: string): void { const set = DROP_REQUIRE.get(caseId) ?? new Set<string>(); set.add(key); DROP_REQUIRE.set(caseId, set); }

async function runUiWithRepair(c: SheetCase, opts: { companyId: number; headed?: boolean; repair?: boolean | "light"; applied?: string[]; stopped?: () => boolean; modelDown?: boolean; grant?: boolean }, line: (l: string) => void, setStop: (s: () => void) => void, emit: (e: SheetEvent) => void): Promise<SheetRunCase> {
  const t0 = Date.now();
  // a case on a non-event screen (Products, Purchase Requisitions, Purchase Orders) starts from that screen's photograph
  const first = screenForFirst(c);
  if (first) line(`This case is on the "${first.label}" screen (${first.path}), not on an event: the steps are built from that screen's ${first.controls.length} controls.`);
  const r = await runUiCase(c, opts, line, setStop, emit, first ?? undefined);
  if (opts.repair === false || opts.modelDown) return r; // a repair is the model's work: none while it is not answering
  if (opts.stopped?.()) return { ...r, status: r.status === "Pass" || r.status === "Fail" ? r.status : "Not run", why: r.status === "Pass" || r.status === "Fail" ? r.why : "The run was stopped before this case finished." };
  // A failure at a generic check (text / visible / value / count) may be the plan's own mistake (it read the
  // wrong control): get a second opinion — steps rebuilt from the photographed screen — before calling it a bug.
  if (r.status === "Fail" && /^expect_(text|visible|value|count|disabled|enabled)$/.test(r.failedStep ?? "")) {
    const g = screenFor(c, r.lastUrl);
    if (g) {
      line(`Second opinion: the failure was at a generic check, so the steps are rebuilt from the "${g.label}" screen and the case runs again.`);
      const again = await runUiCase(c, opts, line, setStop, emit, g);
      again.repaired = { how: `checked again with steps rebuilt from the "${g.label}" screen`, before: `${r.status} — ${r.why}` };
      if (again.status === "Fail") {
        again.why += " A second, independently built plan failed the same check, so this is reported.";
        return again;
      }
      if (again.status === "Pass" || again.status === "Partly checked") {
        clearFromBacklog(c.id);
        return again;
      }
      // the rebuilt plan could not decide: the first failure is not trusted either
      again.why = `The first plan failed at a generic check (${r.why}), but a rebuilt plan could not confirm it: ${again.why}`;
      return again;
    }
  }
  if (r.status === "Pass" || r.status === "Fail" || r.status === "Partly checked") {
    clearFromBacklog(c.id);
    return r;
  }
  // "light" (the home screen's quick check of a flow): a Fail still gets its second opinion above, but a case the
  // automation could not get through is said so once — no teaching, no rebuilt plan, no second attempt of minutes
  if (opts.repair === "light") return r;
  if (r.status === "Not run" && /^It starts from this/.test(r.why)) {
    addToBacklog(c, "starting event not built", r.why, []);
    return r;
  }
  const noStep = r.status === "Not run";
  const tried: string[] = [];
  let how = "";
  let ground: ScreenGround | null = null;
  if (!noStep) {
    const st = stuckSince(t0);
    if (st) {
      line(`Repairing the automation: asking the AI to find the control it could not use ("${st.label}")…`);
      const learnt = await teachStuck(st.id, line, setStop);
      tried.push(`taught the locator for "${st.label}"${learnt ? "" : " — nothing was learnt"}`);
      if (learnt) how = `learnt how to find "${st.label}" on that screen`;
    }
  }
  if (!how) {
    ground = screenFor(c, r.lastUrl);
    if (ground) {
      how = `built new steps from the "${ground.label}" screen in the screen library (its ${ground.controls.length} controls, named as on screen)`;
      tried.push(how);
    }
  }
  if (!how) {
    addToBacklog(c, noStep ? "missing step" : "control not found", r.why, tried.length ? tried : ["no photographed screen matches this case — walk that screen first"]);
    return r;
  }
  line(`Repaired: ${how}. Running the case again.`);
  const again = await runUiCase(c, opts, line, setStop, emit, ground ?? undefined);
  again.repaired = { how, before: `${r.status} — ${r.why}` };
  if (again.status === "Pass" || again.status === "Fail" || again.status === "Partly checked") clearFromBacklog(c.id);
  else addToBacklog(c, again.status === "Not run" ? "missing step" : "control not found", again.why, tried);
  if (again.status === "Fail" && again.bug && ground) again.bug.whatHappened += " This was found with steps the agent built itself from the screen library — review those steps before reporting.";
  return again;
}

/** A fresh compile the model answered is kept in the text-plan store (a cache: a failed write changes nothing about the run). */
/**
 * A stored plan belongs to the case it was compiled FOR, not to whatever case now carries its id. Ids repeat: every
 * session's quick check numbers its flows SAN-001…, and a re-read document freezes its cases under the same prefix
 * (24 Nov: the flow "Create the RFQ and line item" ran the plan stored for another document's SAN-001). So a plan is
 * reused only for the same title, and — for plans stored since — the same steps, expected result and pre-conditions.
 */
const caseSig = (c: SheetCase) => createHash("sha1").update([c.title, c.preconditions, ...c.steps, c.expected, ...(c.hints ?? []), ...(c.useEvent ? [`event:${c.useEvent}`] : [])].join("\n")).digest("hex").slice(0, 12);
/** the stored plan of this very case (not of another case that carried its id) */
const planFor = (c: SheetCase) => { const st = storedTextPlan(c.id); return st && planIsFor(st, c) ? st : undefined; };
function planIsFor(stored: { meta: unknown }, c: SheetCase): boolean {
  const m = stored.meta as { title?: string; sig?: string };
  return (!m.title || m.title === c.title) && (!m.sig || m.sig === caseSig(c));
}

function savePlanFor(c: SheetCase, sp: ReturnType<typeof sheetPrep>, compiled: Compiled): void {
  const plan = compiled.plan as { steps?: Array<{ step: string; args?: Record<string, unknown> }> };
  if (compiled.source === "fallback" || !plan?.steps?.length) return;
  // a plan fixed by hand for this case (a built flow, 14 Dec) is never overwritten by a model compile
  if ((storedTextPlan(c.id)?.meta as { pinned?: string } | undefined)?.pinned) return;
  try {
    saveTextPlan({
      meta: {
        caseId: c.id, title: c.title, sig: caseSig(c), group: c.id.replace(/-\d+[A-Z]?$/i, ""), ...((c as any).sheet ? { sheet: String((c as any).sheet) } : {}),
        compiledAt: new Date().toISOString(), tier: "fast", coverage: compiled.coverage, gaps: compiled.gaps ?? [], warnings: compiled.warnings ?? [], source: compiled.source,
        steps: plan.steps.length, stepNames: plan.steps.map((s) => s.step),
        ...(sp?.prepared && !sp.unbuilt ? { state: sp.state, screen: sp.screen } : {}), ...(sp?.unbuilt ? { unbuilt: `${sp.why} ${sp.unbuilt}`.trim() } : {}),
        ms: 0,
      } as any,
      plan: structuredClone(plan) as any,
    });
  } catch { /* cache */ }
}

/**
 * The case's stored text plan, compiled NOW when none fresh exists: the settings switch before the run reads the
 * plan's first create screen (13 Nov, SRC-AUC-009: a fresh compile had no stored plan yet, the screen opened as
 * RFP and the drawer lost the RFQ choice). The run then reuses this plan — one compile, not two.
 */

/** 14 Dec (bench R2): add_line_items takes the exact product and quantity the case's own words name. */
function withCaseProduct<T extends { steps: Array<{ step: string; args?: Record<string, unknown> }> }>(plan: T, c: SheetCase, line: (l: string) => void): T {
  const words = [(c as any).title, c.testData, ...(Array.isArray(c.steps) ? c.steps : [c.steps]), c.preconditions].map((x) => String(x ?? "")).join("\n");
  let changed = "";
  const steps = plan.steps.map((st) => {
    if (st.step !== "add_line_items") return st;
    const a: Record<string, unknown> = { ...(st.args ?? {}) };
    let q = String(a.search ?? a.product ?? "").trim();
    // 14 Dec (bench R4 watcher, SCH-004: a stored plan's "Add 1 line item(s)." had no search word, so the product was never
    // set and the sheet took the first suggestion): the product the case clicks is the search
    if (!q) {
      const pm = words.match(/[Pp]roduct["”]?\s+cell[^\n]*?click\s+["“]?([A-Z0-9][A-Z0-9 &/.\-]*[A-Z0-9])["”]?\s+in the list/) ?? words.match(/click\s+["“]?([A-Z0-9][A-Z0-9 &/.\-]{3,}[A-Z0-9])["”]?\s+in the list/);
      if (pm) { q = pm[1].trim(); a.search = q; a.product = q; changed += `product “${q}”`; }
    }
    if (q && !changed) {
      // the longest phrase in the case that starts with the searched word, up to "with quantity", " at ", a comma or a bracket
      const re = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[A-Z0-9 &/.\-]*?)(?=\s+(?:with|at|in|for|qty|quantity)\b|[,(;\n]|$)`, "i");
      // first the exact name the case clicks — 'click CYLINDER WITH KEY & KNOB in the list' (product names are capitals
      // and may hold "WITH", so the case-sensitive capitals run is read whole); then the looser phrase
      const esc = q.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const exact = words.match(new RegExp(`(?:click|choose|pick|select)\\s+(?:on\\s+)?["“]?(${esc}[A-Z0-9 &/.\\-]*[A-Z0-9])["”]?`));
      const m = exact ?? words.match(re);
      const full = m?.[1]?.trim();
      if (full && full.length > q.length) { a.search = full; a.product = full; changed += `product “${full}”`; }
    }
    if (a.quantity === undefined) {
      // 14 Dec (R3 watcher): 'Click "Quantity Requested", type 10' is the house wording
      const qm = words.match(/quantity(?:\s+requested)?["”]?\s*,?\s*(?:and\s+)?type\s+(\d+(?:\.\d+)?)\b/i) ?? words.match(/quantity(?:\s+requested)?\s*(?:of|=|:)?\s*(\d+(?:\.\d+)?)/i) ?? words.match(/\bqty\s*(?:of|=|:)?\s*(\d+(?:\.\d+)?)/i);
      if (qm) { a.quantity = qm[1]; changed += `${changed ? ", " : ""}quantity ${qm[1]}`; }
    }
    if (a.location === undefined) {
      const lm = words.match(/[Dd]elivery [Ll]ocation["”]?\s*,?\s*(?:and\s+)?(?:pick|choose|select|click)\s+["“]?([A-Z][\w .&/-]*?(?:\s*\([A-Z0-9-]+\))?)["”]?(?=\s*(?:[.,;\n]|$|in the list|from the list))/);
      if (lm) { a.location = lm[1].trim(); changed += `${changed ? ", " : ""}delivery location ${a.location}`; }
    }
    return { ...st, args: a };
  });
  // "lines of two different PRs" → select_pr picks one line in each of N different QA_Platform PRs (watcher R2, SRC-PR-049)
  const NUM: Record<string, number> = { two: 2, three: 3, four: 4 };
  const dp = words.match(/\b(two|three|four|\d)\s+different\s+(?:QA_Platform\s+)?PRs?\b/i);
  const prs = dp ? (NUM[dp[1].toLowerCase()] ?? Number(dp[1])) : 0;
  const steps2 = prs > 1 ? steps.map((st) => (st.step === "select_pr" && !(st.args as any)?.pr ? { ...st, args: { ...(st.args ?? {}), prs, items: undefined } } : st)) : steps;
  if (prs > 1 && steps2.some((st) => st.step === "select_pr")) changed += `${changed ? ", " : ""}one line in each of ${prs} different PRs`;
  if (changed) line(`Line item as the case names it: ${changed}.`);
  return { ...plan, steps: steps2 };
}
async function ensureStoredTextPlan(c: SheetCase, line: (l: string) => void, companyId?: number): Promise<void> {
  const sp = prepOf(c);
  if (sp?.unbuilt) return;
  const stored = storedTextPlan(c.id);
  if (stored && planIsFor(stored, c) && stored.meta.source !== "fallback" && textPlanIsFresh(stored) && (stored.meta.state ?? "none") === (sp?.prepared && !sp.unbuilt ? sp.state : "none") && stored.plan?.steps?.length) return;
  line("Compiling the case's steps first, so the company can be set up for the screen the plan opens.");
  const compiled = await compileTestCase(sheetCaseProse(c), "events", {
    ...(sp?.prepared ? { prepared: { ...compilePrepared(sp, VALUE_KEYS[sp.state] ?? []), companyId } } : {}),
  }).catch(() => null as Compiled | null);
  if (compiled) savePlanFor(c, sp, compiled);
}

async function runUiCase(c: SheetCase, opts: { companyId: number; headed?: boolean; applied?: string[]; stopped?: () => boolean; modelDown?: boolean; grant?: boolean }, line: (l: string) => void, setStop: (s: () => void) => void, emit: (e: SheetEvent) => void, ground?: ScreenGround, precompiled?: Compiled): Promise<SheetRunCase> {
  const sp = prepOf(c);
  if (sp?.unbuilt) return { ...base(c, "Not run", `It starts from this: ${sp.why} ${sp.unbuilt[0].toUpperCase() + sp.unbuilt.slice(1)}. Run its set-up case first and give that event's title, or run it by hand.`, 0), startedFrom: sp.why };
  const prose = sheetCaseProse(c);
  const recipe = recipeFrom(c);
  recipe.cannot.push(...builderLimits(recipe));
  if (recipe.cannot.length) {
    const why = `Set-up did not work: the case starts from ${recipe.cannot.join(" and ")}, which the builder cannot make yet. The case's own steps did not run.`;
    addToBacklog(c, "starting event not built", why, recipe.cannot.map((p) => `cannot build: ${p}`));
    return { ...base(c, "Not run", why, 0), startedFrom: sp?.why };
  }
  line(sp?.prepared ? `Starts from: ${sp.why} — built by API, opened on ${sp.screenWhat}.` : "Starts from scratch: the steps create what they need.");
  for (const v of recipe.vendors) if (v.total !== undefined && !v.lines.some((l) => l.price !== undefined) && sp?.prepared) {
    const q = recipe.lineQty[1] ?? (v.total % 10 === 0 ? 10 : 1);
    line(`The case gives Vendor ${v.n}'s bid only as a total (${v.total}); it is built as ${q} × ${Math.round((v.total / q) * 100) / 100} so the total holds.`);
  }
  // The night compile (scripts/night-compile.ts) stored this case's plan already: reuse it while it is
  // newer than the compiler and the step catalog, and was compiled for the same start state. A repair
  // (ground) or a stale plan compiles afresh, as before. Saves the 20–60 s and the model call per case.
  const stored = !ground && !precompiled ? storedTextPlan(c.id) : undefined;
  // The saved steps of this very case for the same start state — fresh or not. A fresh one is reused as before.
  // An older one (saved before the step catalog last changed) is the fallback when the model does not answer:
  // 24 Nov, 373 cases read "the model gave no usable plan" while their saved steps sat on disk.
  const saved = stored && planIsFor(stored, c) && stored.meta.source !== "fallback" && (stored.meta.state ?? "none") === (sp?.prepared && !sp.unbuilt ? sp.state : "none") && stored.plan?.steps?.length ? stored : undefined;
  const fromSaved = (): Compiled => ({ plan: lintPlan(structuredClone(saved!.plan), prose).plan, coverage: saved!.meta.coverage, gaps: saved!.meta.gaps, warnings: saved!.meta.warnings, source: saved!.meta.source as "llm" | "fallback", errors: [] as string[] });
  const reuse = !!saved && (textPlanIsFresh(saved) || !!opts.modelDown);
  if (reuse) line(`Plan reused from the stored compile (${saved!.meta.compiledAt.slice(0, 16).replace("T", " ")} UTC, ${saved!.meta.coverage})${textPlanIsFresh(saved!) ? "" : " — saved before the latest step changes; used because the model is not answering"}.`);
  let fellBack = false;
  let compiled: Compiled = precompiled
    ? precompiled
    : reuse
    // a stored plan goes through today's repairs too: they fix a plan's shape, and a plan stored before a repair existed
    // would otherwise keep failing for it (20 Nov, SSR-011: click Create Event + expect_navigated, stored that morning)
    ? fromSaved()
    : await compileTestCase(prose, "events", {
        ...(sp?.prepared ? { prepared: { ...compilePrepared(sp, VALUE_KEYS[sp.state] ?? []), companyId: opts.companyId } } : {}),
        ...(ground ? { screen: { label: ground.label, path: ground.path, controls: ground.controls, headings: ground.headings } } : {}),
      });
  // EVERY plan goes through today's lint once more right here, whichever path made it (4 Dec 2026, DEG-082: a plan
  // grounded on the PR screen kept the event chain the Create PO rule strips — the lint is idempotent, so a second pass
  // costs nothing and guarantees the screen's own chain)
  if (!precompiled && (compiled.plan as any)?.steps) {
    const again = lintPlan(structuredClone(compiled.plan as any), prose);
    const replaced = again.repairs.some((r) => /the model's \d+ step\(s\) were replaced|^not (run|applicable)/.test(r));
    // a plan the lint rebuilt from the case's words is a usable plan, whatever the model managed ("fallback" would end it "Not run")
    compiled = { ...compiled, plan: again.plan as any, ...(replaced ? { coverage: "full" as const, gaps: [], source: "llm" as const } : {}) };
    for (const r of again.repairs) if (!(compiled.warnings ?? []).includes(r)) line(`Plan repair: ${r}`);
  }
  // a require_setting the preflight refused to adopt (a hidden setting the case never named) leaves the plan
  const dropped = DROP_REQUIRE.get(c.id);
  if (dropped?.size && (compiled.plan as any)?.steps?.length) compiled = { ...compiled, plan: { ...(compiled.plan as any), steps: ((compiled.plan as any).steps as any[]).filter((st: any) => !(st.step === "require_setting" && dropped.has(String(st.args?.key ?? "")))) } };
  if (!precompiled && !reuse && !ground && compiled.source === "fallback" && saved) {
    line(`The model gave no usable steps just now — using the steps saved for this case earlier (${saved.meta.compiledAt.slice(0, 16).replace("T", " ")} UTC).`);
    compiled = fromSaved();
    fellBack = true;
    modelMissed.add(c.id);
  }
  const plan = compiled.plan as { title?: string; steps: Array<{ step: string; args?: Record<string, unknown> }>; context?: Record<string, unknown> };
  // THE STEPS ARE THE TEST (13 Dec 2026, SRC-SET-001: the compiler appended place_bid to "a live RFQ … no bid yet", so
  // the state the later cases rest on had a bid). A vendor bid / surrogate bid / counter offer the case's own words never
  // ask for is dropped from the plan before it runs, and said in the log.
  {
    // "no bid yet", "without a bid", "before any bid" are the ABSENCE of a bid: they never ask for one (attempt 2 of
    // SRC-SET-001 still bid because "no bid yet" matched)
    const own = `${(c.steps ?? []).join("\n")}\n${c.expected ?? ""}\n${c.title ?? ""}`.toLowerCase()
      .replace(/\b(no|without( a| any)?|not|before (a|any)|zero|never)\s+(a\s+)?(bids?|quotes?|quotations?)\b/g, " ")
      .replace(/\b(bids?|quotes?|quotations?)\s+(yet|so far)\b/g, " ");
    const asks = (re: RegExp) => re.test(own);
    const extra: Record<string, RegExp> = { place_bid: /\b(bid|quote|quotation|vendor portal|as vendor)\b/, surrogate_bid: /\b(surrogate|on behalf|add bid)\b/, counter_offer: /\bcounter[- ]offer/, place_bid_as_second_vendor: /\b(bid|quote)\b/ };
    const dropped = plan.steps.filter((s) => extra[s.step] && !asks(extra[s.step]));
    if (dropped.length) {
      plan.steps = plan.steps.filter((s) => !dropped.includes(s));
      line(`Dropped ${dropped.length} step${dropped.length === 1 ? "" : "s"} the case never asks for (${dropped.map((s) => s.step).join(", ")}): the steps are run as written.`);
    }
  }
  // A fresh compile the model answered is kept in the text-plan store, so the next run (and this run's second
  // attempt) reuse it and the settings switch reads the plan's first create screen (13 Nov: a stale stored plan
  // said "auction" where the fresh compile opened the RFQ screen first)
  if (!precompiled && !reuse && !ground && !fellBack) savePlanFor(c, sp, compiled);
  if (compiled.source === "fallback") return { ...base(c, "Not run", "The steps could not be turned into browser actions (the model gave no usable plan). Nothing was run in its place.", 0), startedFrom: sp?.why };
  // the lint found the case cannot be done on this company (GMMCO's Add Product form has no Product code box, 4 Dec 2026)
  const nrLint = (plan.context as Record<string, unknown> | undefined)?.notRun;
  if (nrLint) return { ...base(c, "Not run", `${String(nrLint)[0].toUpperCase()}${String(nrLint).slice(1)}. Nothing was run in its place.`, 0), startedFrom: sp?.why };
  const naLint = (plan.context as Record<string, unknown> | undefined)?.notApplicable;
  if (naLint) return { ...base(c, "Not run", `Not applicable on this company: ${String(naLint)}. Nothing was run in its place.`, 0), startedFrom: sp?.why };
  if (compiled.coverage === "none" || !plan.steps.length) {
    // The case cannot be done on THIS company, not an automation gap (GMMCO, 3 Dec 2026: "Material Code is
    // filled by SAP, not typed" — five product-code cases): say "not applicable here", in the planner's own words.
    const na = compiled.gaps.filter((g) => /read-?only|filled by sap|cannot be (done|typed|made)|not (typed|offered|available) (here|on this)|does not (exist|offer|have) (here|on this company)|this company (does not|has no)/i.test(g));
    if (na.length) return { ...base(c, "Not run", `Not applicable on this company: ${na.join("; ")}. Nothing was run in its place.`, 0), startedFrom: sp?.why };
    return { ...base(c, "Not run", `The automation has no step yet for: ${compiled.gaps.join("; ") || "what this case checks"}. Nothing was run in its place.`, 0), startedFrom: sp?.why };
  }
  // steps that only open the screen and hand the check to a person prove nothing of the case: say so, as above (15 Dec)
  if (compiled.coverage === "partial" && testerHoldsThePoint(plan.steps))
    return { ...base(c, "Not run", `The automation has no step yet for what this case checks: ${compiled.gaps.join("; ") || "its main point"}. Its steps would only open the screen and ask a person, so nothing was run in its place.`, 0), startedFrom: sp?.why };
  // Settings the plan needs (require_setting) that were not switched before the case (a fresh compile, or a
  // setting named in the case's words): switch them now, run, switch them back — the same path as Configs Needed.
  const applied = opts.applied ?? [];
  const wanted = plan.steps.filter((st) => st.step === "require_setting").filter((st) => !applied.includes(settingMark(st.args)));
  if (wanted.length) {
    const needed = await resolveRequiredSettings(wanted);
    if ("why" in needed) return { ...base(c, "Not run", needed.why, 0), startedFrom: sp?.why };
    line(`This plan needs the company setting ${needed.list.map((n) => `${n.key} = ${JSON.stringify(n.value)}`).join(", ")} — switching it for this case.`);
    const out = await withSettings(opts.companyId, needed.list, c.id, line, () => runUiCase(c, { ...opts, applied: [...applied, ...needed.marks] }, line, setStop, emit, ground, compiled), opts.grant === true);
    if ("refused" in out)
      return {
        ...base(c, "Not run", /^BLOCKED/.test(out.refused) ? `Blocked: it needs ${needed.list.map((n) => `${n.key} = ${JSON.stringify(n.value)}`).join(", ")}, and that setting cannot be switched on the test company (${out.refused.replace(/^BLOCKED — /, "")}).` : `It needs ${needed.list.map((n) => n.key).join(", ")}, but the setting could not be switched: ${out.refused}.`, 0),
        startedFrom: sp?.why,
      };
    out.result.settings = [...(out.result.settings ?? []), ...out.changed];
    if (out.changed.length) out.result.why += ` Ran with ${out.changed.map((ch) => `${ch.key} switched from ${JSON.stringify(ch.from)} to ${JSON.stringify(ch.to)}`).join(", ")}; switched back afterwards.`;
    return out.result;
  }
  // A case NEVER searches for an event by a title nobody created (cause A: "no event titled … under Live, Drafts or
  // History"). The title the pre-conditions quote is a recipe: built by API and opened directly — or, when the words
  // name no state the builder knows, the case stops here with that said.
  if (!c.useEvent && recipe.namedTitles.length) {
    const opens = plan.steps.filter((st) => st.step === "open_event" && typeof st.args?.title === "string" && recipe.namedTitles.some((t) => sameTitle(t, String(st.args!.title))));
    if (opens.length && sp?.prepared && !sp.unbuilt) {
      for (const st of opens) { st.step = "open_prepared"; st.args = { screen: sp.screen }; }
      line(`"${recipe.namedTitles[0]}" is a name nobody created: the event is built from the case's pre-conditions and opened directly, not searched for.`);
    } else if (opens.length) {
      const why = `Set-up did not work: the case opens "${String(opens[0].args!.title)}", a name nobody created, and its pre-conditions name no state the builder knows how to make (${c.preconditions.slice(0, 160)}). Nothing was searched; the case's own steps did not run.`;
      addToBacklog(c, "starting event not built", why, [`cannot build: the starting event "${String(opens[0].args!.title)}" from these words`]);
      return { ...base(c, "Not run", why, 0), startedFrom: sp?.why };
    }
  }
  line(`Plan: ${plan.steps.length} steps — ${plan.steps.map((s) => s.step).join(" → ")}`);
  if (opts.stopped?.()) return { ...base(c, "Not run", "The run was stopped before this case finished.", 0), startedFrom: sp?.why };
  const prep = await contextForPlan(prose, plan, opts.companyId, line, sp?.prepared ? { state: sp.state, technical: sp.technical, auction: sp.auction, ...(sp.shape ? { shape: sp.shape } : {}), ...(sp.strategy ? { strategy: sp.strategy } : {}) } : undefined);
  if (prep.why) return { ...base(c, "Not run", `Set-up did not work: the starting event could not be built — ${mask(prep.why)}. The case's own steps did not run.`, 0), startedFrom: sp?.why };
  // READ IT BACK BEFORE THE CASE STARTS: Vendor 1's price must be 100 if the case says 100. A difference is a set-up
  // miss, and the case's own steps do not run (a check against the wrong numbers proves nothing).
  if (prep.context && sp?.prepared && hasNumbers(recipe)) {
    const ctx = prep.context;
    const order = [ctx.vendorName, ctx.otherVendorName].map((x) => (typeof x === "string" ? x : ""));
    const diff = await readBackEvent(ctx).then((rows) => readBackDiff(recipe, rows, order)).catch((e) => [`the event could not be read back (${mask((e as Error).message)})`]);
    if (diff.length) {
      const r0 = { ...base(c, "Not run", `Set-up did not work: ${diff.join("; ")}. The case's own steps did not run.`, 0), startedFrom: sp?.why };
      r0.event = eventOf(ctx, []);
      addToBacklog(c, "starting event not built", r0.why, diff.map((d) => `read-back: ${d}`));
      return r0;
    }
    line(`Set-up checked against the case: the event holds the prices and quantities the case names.`);
  }
  if (opts.stopped?.()) return { ...base(c, "Not run", "The run was stopped before this case finished.", 0), startedFrom: sp?.why };
  const planRunId = `sheet-${c.id}-${Date.now().toString(36)}`;
  const toRun0 = prep.context ? { ...plan, context: prep.context } : plan;
  const toRun = withCaseProduct(toRun0, c, line);
  // Watch live: the steps beside the picture, numbered as the child numbers them ([plan] i/n …)
  emit({ type: "plan", id: c.id, run: planRunId, steps: plan.steps.map((s, i) => ({ n: i + 1, words: ASSERT.test(s.step) ? `Check: ${expectedWords({ step: s.step, args: s.args })}` : stepWords({ step: s.step, args: s.args }) })) });
  // what the browser said last and how it ended — the reason when it leaves no result (noResultWhy)
  const tail: string[] = [];
  let exitCode: number | null | undefined;
  let stoppedByRun = false;
  await new Promise<void>((resolve) => {
    // a sheet runs unattended: a question to the tester waits 2 minutes, not 15, then the case ends "Couldn't tell"
    const h = runUiPlan({ plan: toRun, companyId: opts.companyId, runId: planRunId, headed: !!opts.headed, askMs: waitMs(120_000), settingsApplied: applied, allowVendors: /^FLOW-/i.test(c.id) ? c.realVendors ?? [] : [] }, (e: any) => {
      if (e.type === "log" || e.type === "run-error") { tail.push(String(e.line ?? "")); if (tail.length > 25) tail.shift(); }
      if (e.type === "done") exitCode = e.exitCode;
      // the vendor portal's own pictures ("side") stay apart from the buyer's: the Home screen shows them as the lower half
      if (e.type === "frame" && (e.frame || e.pane === "side")) {
        if (sheetLive.caseId !== c.id) Object.assign(sheetLive, { caseId: c.id, frame: null, side: null, sideLabel: "", sideState: "" });
        if (e.pane === "side") Object.assign(sheetLive, { ...(e.frame ? { side: e.frame } : {}), ...(e.label ? { sideLabel: String(e.label) } : {}), ...(e.state ? { sideState: String(e.state) } : {}) });
        else sheetLive.frame = e.frame;
        sheetLive.at = Date.now();
      }
      if (e.type === "frame" && (e.frame || e.pane === "side")) emit({ type: "frame", frame: e.frame, ...(e.pane === "side" ? { pane: "side", ...(e.label ? { label: e.label } : {}), ...(e.state ? { state: e.state } : {}) } : {}) } as any);
      if (e.type === "spot") emit({ type: "spot", spot: e.spot ?? e });
      if (e.type === "ask" && e.ask) emit({ type: "tester", id: c.id, ask: e.ask });
      const ended = e.type === "log" ? String(e.line ?? "").match(/\[plan\] (\d+)\/(\d+) \S+ (✓|✗|⊘|—)\s*(.*)$/) : null;
      if (ended) emit({ type: "step", id: c.id, n: Number(ended[1]), total: Number(ended[2]), outcome: ended[3] === "✓" ? "done" : ended[3] === "✗" ? "failed" : "skipped", ...(ended[4].trim() ? { read: mask(ended[4].trim()).slice(0, 240) } : {}) });
      if (e.type === "log" && /\[plan\] \d+\/\d+/.test(String(e.line ?? ""))) line(String(e.line).replace(/^.*\[plan\]\s*/, ""));
      if (e.type === "done" || e.type === "run-error") resolve();
    });
    setStop(() => {
      stoppedByRun = true;
      h.stop();
      resolve();
    });
  });
  const result = readPlanResult(planRunId) as { steps?: Array<{ step: string; args?: Record<string, unknown>; status: string; detail?: string; evidence?: { screenshot?: string; url?: string; appSaid?: string; rule?: string }; spotlights?: Array<{ file: string; action?: string; target?: string; step?: number }> }>; observations?: Array<{ step: number; stepName: string; url: string; findings: Array<{ rule: string; detail: string }>; screenshot?: string }> } | null;
  const r = base(c, "Couldn't tell", "", 0);
  r.planRunId = planRunId;
  r.startedFrom = sp?.why ? `${sp.why}${sp.note ? ` (${sp.note})` : ""}` : undefined;
  r.event = eventOf(prep.context, result?.steps);
  if (!result?.steps?.length) {
    // Playwright leaves the last error beside its output; a network failure reaching the environment is said
    // as such (12 Nov: page.goto net::ERR_TIMED_OUT on cpanel.ag-ri.in read as "ended without a result")
    const v = noResultWhy(tail, exitCode, stoppedByRun, lastBrowserError());
    r.status = v.status;
    r.why = v.why;
    return r;
  }
  const steps = result.steps;
  r.steps = steps.map((s, i) => ({
    n: i + 1,
    words: ASSERT.test(s.step) ? `Check: ${expectedWords({ step: s.step, args: s.args })}` : stepWords({ step: s.step, args: s.args }),
    outcome: s.status === "ok" ? (ASSERT.test(s.step) ? "checked" : "done") : s.status === "failed" ? "failed" : "not reached",
    detail: s.detail ? mask(s.detail).slice(0, 400) : undefined,
  }));
  const failedAt = steps.findIndex((s) => s.status === "failed");
  if (failedAt >= 0) {
    r.lastUrl = steps[failedAt].evidence?.url;
    r.failedStep = steps[failedAt].step;
  }
  // pictures: the failing step's screenshot and frames; for a pass, the last verified picture
  const spot = (s: (typeof steps)[number] | undefined, n: number) => (s?.spotlights ?? []).map((p) => ({ file: p.file, caption: `Step ${n} · ${p.action ?? ""}${p.target ? ` · ${p.target}` : ""}` }));
  if (failedAt >= 0) {
    const f = steps[failedAt];
    if (f.evidence?.screenshot) r.shots.push({ file: f.evidence.screenshot, caption: `Step ${failedAt + 1} — the screen when it failed` });
    r.shots.push(...spot(f, failedAt + 1).slice(-2), ...(failedAt > 0 ? spot(steps[failedAt - 1], failedAt).slice(-1) : []));
  } else {
    const lastVerify = [...steps.keys()].reverse().find((i) => (steps[i].spotlights ?? []).length);
    if (lastVerify !== undefined) r.shots.push(...spot(steps[lastVerify], lastVerify + 1).slice(-2));
  }
  // Every case carries the screen BEFORE its action and the screen AFTER it (18 Nov 2026, the tester: screenshots
  // visible in the report for every case): the run's first picture and its end picture, from its evidence folder.
  r.shots = [...beforeAfterShots(planRunId, r.shots), ...r.shots].filter((s, i, all) => all.findIndex((x) => x.file === s.file) === i);
  const serverErrors = (result.observations ?? []).filter((o) => o.findings.some((f) => f.rule === "server-error"));
  // A step skipped at run time ("not tested — no step for …", a question nobody answered) is a part of the case nobody
  // checked, even when the compile called the plan full (19 Nov, SSR-001: "verify Vendor A is the only invited vendor"
  // was skipped and the case still read "Pass — every check held").
  const skippedParts = steps.filter((s) => s.status === "skipped" && !/^not reached\b/i.test(s.detail ?? "") && /nobody answered|not tested|no step for/i.test(s.detail ?? ""))
    .map((s) => String(s.detail ?? "").replace(/^.*?no step for:\s*/i, "").slice(0, 160));
  // NOTHING RUNS AFTER A PART THAT WAS NOT DONE (cause B): the child stops at that part and every later step is
  // "not reached". The case's check was never made, so it is blocked at that step — never "Partly checked", never Pass.
  const gapAt = failedAt < 0 ? firstPartNotDone(steps) : -1;
  if (gapAt >= 0) {
    const g = steps[gapAt];
    const later = steps.length - gapAt - 1;
    r.status = "Not run";
    r.why = `Blocked at step ${gapAt + 1} (${r.steps[gapAt].words}): it was not done — ${mask(String(g.detail ?? "")).slice(0, 220)}. ${later ? `The ${later} step${later === 1 ? "" : "s"} after it did not run, so the case's check was never made.` : "The case's check was never made."}`;
    r.failedStep = g.step;
  } else if (failedAt < 0) {
    // A compile gap that the plan itself answered with an ask_tester step which ran is no gap (17 Dec 2026, DM_001:
    // "the tester must identify which invoice to use at runtime" was asked, answered from the saved route, the invoice
    // opened and every check held — and the case still read "Partly checked"). Matched by the words the two share.
    const words = (t: string) => new Set(String(t).toLowerCase().match(/[a-z]{4,}/g) ?? []);
    const answered = steps.filter((s) => s.step === "ask_tester" && s.status === "ok").map((s) => words(String(s.args?.need ?? s.args?.question ?? "")));
    const coveredByAsk = (g: string) => {
      const gw = words(g);
      return answered.some((aw) => aw.size > 0 && [...aw].filter((w) => gw.has(w)).length >= Math.max(3, Math.ceil(aw.size * 0.6)));
    };
    const gaps = [...(compiled.coverage === "partial" ? compiled.gaps.filter((g) => !coveredByAsk(g)) : []), ...skippedParts];
    // A step done differently from what was written is not the step (13 Dec 2026, SRC-SET-001: "pick 24 Hrs" came back
    // "asked 1440 min, the app kept its default" and the case still read Pass). Said as a part not checked.
    const notAsWritten = steps.map((s, i) => ({ s, i })).filter(({ s }) => /asked \d+ min, the app kept/i.test(String(s.detail ?? ""))).map(({ s, i }) => `step ${i + 1} (${r.steps[i].words}): ${mask(String(s.detail ?? "")).replace(/^.*?— /, "").slice(0, 120)}`);
    const parts = [...gaps, ...notAsWritten];
    r.status = parts.length ? "Partly checked" : "Pass";
    r.why = notAsWritten.length && !gaps.length
      ? `Every step ran, but not every one as written: ${notAsWritten.join("; ")}. The state is not exactly the one the case describes.`
      : parts.length
      ? `Every step the automation could do worked, but part of the case has no step yet: ${parts.join("; ")}. That part was not checked.`
      : `All ${steps.length} steps worked and every check on the screen held.`;
  } else {
    const f = steps[failedAt];
    const d = mask(f.detail ?? "");
    const words = r.steps[failedAt].words;
    const skippedBefore = steps.slice(0, failedAt).find((s) => s.status === "skipped" && /nobody answered|not tested|no step for/i.test(s.detail ?? ""));
    // The case expects a refusal in words the writer made up ("Please enter a name for your product.") and the app
    // refused with its own ("SAP Material Description is required"): the refusal held, the wording is a note, not a
    // bug (3 Dec 2026 evening, DEG-013). Only when BOTH are refusals of the same kind (a required box).
    const expectedWords = String(f.args?.text ?? f.args?.message ?? "");
    const ownRefusal = f.step === "expect_message" && /\b(please enter|is required|required|mandatory|cannot be (blank|empty))\b/i.test(expectedWords) && d.match(/the app showed: (.+)$/i)?.[1];
    if (ownRefusal && /\b(is required|required|please (enter|select|fill)|mandatory|cannot be (blank|empty))\b/i.test(ownRefusal)) {
      r.status = "Pass";
      r.why = `The app refused as the case expects, in its own words: ${mask(ownRefusal).slice(0, 220)}. (The case wrote "${expectedWords.slice(0, 80)}" — a wording the product does not use; the check itself held.)`;
      return r;
    }
    if (/^the form refused|^the app refused .* without saying so/i.test(d) && !/\[product\]/.test(d)) {
      // the save was refused for a box the run left empty: the run's own gap, said as what the form asked for
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}): ${mask(d).slice(0, 260)}. The run did not fill that box, so the product was not judged — an automation gap, not a product bug.`;
      return r;
    }
    const missingPr = (f.step === "select_pr" || f.step === "open_pr") ? d.match(/no PR [“"]([^”"]+)[”"]/) : null;
    if (missingPr && !/^\s*made\s*$/i.test(missingPr[1])) {
      // the purchase requisition the case starts from is not on this company: the set-up case that makes it was never
      // done (3 Dec 2026: 18 Direct PO cases looked for "QA DPO Service PR", "QA DPO Maintenance Service" — no such PR
      // exists on GMMCO). Not a gap in the automation and not a product bug: the case is not run until the set-up is.
      const setup = String(c.preconditions ?? "").match(/\b([A-Z]{2,6}-SET-\d{2,3})\b/)?.[1];
      r.status = "Not run";
      r.why = `The purchase requisition the case starts from is not on this company: no “${missingPr[1]}” on Purchase Requisitions. ${setup ? `Set-up case ${setup} has not been done here, so the record does not exist yet.` : "The set-up that makes it has not been done here."} Run the set-up first, then this case.`;
    } else if (skippedBefore) {
      // a check that comes after a part nobody did proves nothing about that part (5 Nov: a revised bid was never
      // placed, and Master QCS rightly showed the first price — that is not a bug)
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) checked the screen after a part that was never done: ${stepWords({ step: skippedBefore.step, args: skippedBefore.args })} — ${String(skippedBefore.detail).slice(0, 160)}. What the screen showed is what you would expect without that part, so nothing about the product can be concluded.`;
    } else if (f.step === "publish" && /did not reach a project page/.test(d) && !/the app said:|on screen:/.test(d) && (!f.evidence?.appSaid || /did not reach a project page/.test(f.evidence.appSaid))) {
      // (appSaid is the runner's own error here, not the app's words: dry run 2 skipped this guard on exactly that)
      // Publish went nowhere and the app said nothing: usually a required sheet cell the run left empty (20 Nov dry
      // run, SSR-001: Delivery location, "confirmed" on a second event because the run did the same thing twice)
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}): Publish did not go through and the app showed no message, so nothing about the product was shown. The usual cause is a required cell the run left empty; see the screenshot. This is an automation gap until the app is seen refusing.`;
    } else if (f.step === "expect_value" && /event type/i.test(String(f.args?.label ?? "")) && /shows "\(empty\)"/.test(d)) {
      // on the create screen the event type is a button ("RFQ"), not a field: a field read finds nothing there
      // (19 and 20 Nov: "the single-stage screen shows an empty Event Type" was filed twice, both times this)
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) read "Event Type" as a form field, but on this screen the event type is a button, so the read found nothing. The screen itself was not judged; this is an automation gap, not a product bug.`;
    } else if (/^[a-z_]+ needs an? .{1,40} to (look for|check|compare|count|read)\b/i.test(d)) {
      // the step was written without the value it checks (20 Nov, SSR-006: expect_event_status with no status
      // was a "Fail", and the bug write-up turned it into a product symptom); nothing on the screen was checked
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) was written without the value it checks (${d.slice(0, 120)}), so nothing on the screen was checked. This is an automation gap, not a product bug.`;
    } else if (/^(not checked|could not tell|couldn't tell)\b[:\s]/i.test(d) || /\bcould not tell:/i.test(d.slice(0, 120))) {
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) could not be checked: ${d.replace(/^.*?(not checked|could not tell|couldn't tell):\s*/i, "")}. This is not a product failure.`;
    } else if (f.step === "expect_sheet_cell" && /variant|delivery location|plant|uom|unit/i.test(String(f.args?.column ?? "")) && /\bshows "[^"]+", expected\b|expected it to contain\b/.test(d)) {
      // Variant, delivery location and unit come from the COMPANY's master data, not from the case: a case written
      // for another tenant names "Default Variant" / "Plant Name (LOC-0001)" that PROCOL DEMO does not have
      // (7 "Fails" on 10 Nov were exactly this). The cell shows the company's own value — not a product bug.
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) compared "${String(f.args?.column)}" with the value the case's test data names, but that value comes from the company's own master data: ${d.slice(0, 180)}. The case's test data does not exist on this company; this is not a product bug.`;
    } else if ((() => {
      // the compiler guessed a name the case never wrote ("Buy" for "picks the pricing template") and the screen
      // shows a name that contains it ("Buy Template"): the case's own words hold, the guess does not (12 Nov, FL1)
      const m = d.match(/shows (?:template |the value |value )?"([^"]+)", not "([^"\n]+?)"?\s*$/i) ?? d.match(/shows (?:template |the value |value )?"([^"]+)", not "([^"]+)"/i) ?? d.match(/reads "([^"]+)", expected "([^"]+)"/i);
      if (!m) return false;
      const shown = m[1].toLowerCase(), want = m[2].toLowerCase();
      const own = `${c.title} ${c.preconditions} ${c.testData} ${c.steps.join(" ")} ${c.expected}`.toLowerCase();
      // as a whole word: "buy" inside "buyer" is not the case naming a "Buy" template
      const asWord = new RegExp(`(^|[^a-z0-9])${want.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
      return want.length >= 3 && !asWord.test(own) && shown.includes(want);
    })()) {
      const m = d.match(/shows (?:template |the value |value )?"([^"]+)", not "([^"\n]+?)"?\s*$/i) ?? d.match(/shows (?:template |the value |value )?"([^"]+)", not "([^"]+)"/i) ?? d.match(/reads "([^"]+)", expected "([^"]+)"/i)!;
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) expected "${m[2]}", a name the case never wrote (the compiler guessed it); the screen shows "${m[1]}", which contains it. The case's own words hold; the guessed name proves nothing. This is an automation gap, not a product bug.`;
    } else if (/^expect_participant(_count)?$/.test(f.step) && steps.slice(0, failedAt).some((st) => /invited every vendor the product suggested/i.test(st.detail ?? ""))) {
      // the company suggests vendors on invite (PROCOL DEMO adds ~200): the participant count is the company's doing,
      // not the case's, so "exactly the invited vendor" cannot be judged there (12 Nov, FL2 step 16)
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) counted participants after the invite step took every vendor the company suggests (the company adds its suggested vendors on invite). The count is the company's, not the case's; this cannot be judged on this company. Not a product bug.`;
    } else if (/^no control reading /i.test(d) && !f.evidence?.appSaid) {
      // the step's own words: the control it was told to judge is not on this screen — a label the compiler
      // chose, or the wrong screen; nothing about the product was judged (10 Nov: SRC-PR-028 "Purchase Items")
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) found no control with that name on the screen: ${d.slice(0, 160)}. The automation looked for a name the product may not use; this is an automation gap, not a product bug.`;
    } else if (/^expect_(text|visible|count)$/.test(f.step) && !f.evidence?.appSaid && (() => {
      const label = String(f.args?.text ?? f.args?.name ?? "");
      if (/\(\s*\d+\s*\/\s*\d+\s*\)/.test(label)) return true;
      // a single-number counter the case never wrote ("Quotation Templates (1)", 20 Nov dry run: the sanity flow was
      // called broken on it) is the compiler's guess too
      const own = `${c.title} ${c.preconditions} ${c.testData} ${c.steps.join(" ")} ${c.expected}`.toLowerCase();
      return /\(\s*\d+\s*\)\s*$/.test(label) && !own.includes(label.toLowerCase());
    })()) {
      // the compiler wrote a counter into the label ("Awarded Vendors (0/1)") — a guess at the numbers, not a label
      // Procol is known to render; its absence proves nothing (10 Nov: SRC-AWD-001 read as a Fail on exactly this)
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} looked for "${String(f.args?.text ?? f.args?.name)}", a label with a counter the compiler guessed, and did not find it. A guessed counter proves nothing about the product; see the screenshot and judge by eye. This is an automation gap, not a product bug.`;
    } else if (/^expect_(text|visible)$/.test(f.step) && compiled.gaps.some((g) => /unconfirmed label/i.test(g) && g.includes(String(f.args?.text ?? f.args?.name ?? "\u0000")))) {
      // the compiler guessed this label ("unconfirmed label") — a name the product may not use; its absence proves nothing
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} looked for "${String(f.args?.text ?? f.args?.name)}", a label the compiler itself marked as a guess, and did not find it. A guessed label proves nothing about the product; see the screenshot and judge by eye.`;
    } else if (/^expect_(value|text|sheet_cell)$/.test(f.step) && /\b(shows|reads) "?(spine-(ui|api)-automation-\d+|QA_Platform_[\w-]+)/i.test(d)) {
      // the value read is the run's own generated title: the label lookup landed on the title field, not the one named
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) read the event title the run itself typed, so it looked at the wrong field. The field the case names was never read: ${d.slice(0, 160)}. This is an automation gap, not a product bug.`;
    } else if (/\(not evidence about the product\)|^not checked:/i.test(d)) {
      // the step itself says the screen had nothing it could judge (no grid, no such column): an automation gap
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) found nothing it could judge: ${d.slice(0, 200)}. This is an automation gap, not a product bug.`;
    } else if (/automation needs update|observation pass is not installed/.test(d)) {
      r.status = "Couldn't tell";
      r.why = `Step ${failedAt + 1} (${words}) could not be judged: ${d.slice(0, 200)}. The automation, not the product, fell short.`;
    } else if (crashWhy(d, failedAt + 1, words)) {
      // Procol replaced the screen with its own crash page: the product broke, as the UI oracle has said since
      // 21 Oct. The sheet runner fell through to "automation gap, not a product bug" (ARG-NRRY8, 14 Dec).
      r.status = "Fail";
      r.why = crashWhy(d, failedAt + 1, words)!;
      r.bug = {
        title: `${c.title} — Procol crashed (“Oops! Something Broke Down…”) at ${words}`,
        severity: "High",
        whatHappened: r.why,
        expected: c.expected,
        where: f.evidence?.url,
        shots: r.shots,
      };
    } else if (/\blocator\.\w+: Timeout \d+ms exceeded|\bwaitFor: Timeout|strict mode violation|Target (page|context|browser) has been closed|page\.(goto|click|fill): Timeout/.test(d) && !f.evidence?.appSaid) {
      // the automation never reached the control (a Playwright timeout), so the screen was not judged: never a bug
      r.status = "Couldn't tell";
      r.why = `The automation could not reach the control for step ${failedAt + 1} (${words}): ${d.slice(0, 200)}. The app refused nothing, so this is an automation gap, not a product bug.`;
    } else if (ASSERT.test(f.step) || f.evidence?.appSaid || /\[product\]/.test(d)) {
      r.status = "Fail";
      r.why = ASSERT.test(f.step)
        ? `At step ${failedAt + 1} the screen did not show what the case expects. ${words.replace(/^Check: /, "Expected: ")} What it showed instead: ${d}`
        : `At step ${failedAt + 1} (${words}) the app refused: “${mask(f.evidence!.appSaid!)}”.${ruleWords(f.evidence?.rule)} The case expects this step to work.`;
      r.bug = {
        title: `${c.title} — ${ASSERT.test(f.step) ? "the screen did not match the expected result" : "the app refused a step that should work"}`,
        severity: SEV[c.priority.toLowerCase()] ?? "Medium",
        whatHappened: r.why,
        expected: c.expected,
        where: f.evidence?.url,
        appSaid: f.evidence?.appSaid ? mask(f.evidence.appSaid) : undefined,
        rule: f.evidence?.rule,
        shots: r.shots,
      };
    } else {
      r.status = "Couldn't tell";
      r.why = `The automation could not do step ${failedAt + 1} (${words}): ${d}. The app did not refuse anything, so this is an automation gap, not a product bug.`;
    }
  }
  if (serverErrors.length) {
    const o = serverErrors[0];
    const detail = o.findings.filter((f) => f.rule === "server-error").map((f) => f.detail).join("; ");
    const shots = o.screenshot ? [{ file: o.screenshot, caption: `After step ${o.step} — a server error happened here` }] : [];
    r.shots.push(...shots);
    if (!r.bug) {
      r.bug = { title: `${c.title} — the server answered with an error`, severity: "Critical", whatHappened: `While the case ran, the app's server failed: ${mask(detail)}. The screen may still have looked fine. Re-check on a fresh event before reporting.`, expected: c.expected, where: o.url, shots };
      if (r.status === "Pass") r.why += ` But the server failed once along the way (${mask(detail)}) — see the bug.`;
    }
  }
  return r;
}

/** One request of an API case, for the page's live Requests list. */
export type ApiRequestSeen = { n: number; title: string; method: string; path: string; status: number | null; ms: number | null; pass: boolean | null };
async function runApiCase(c: SheetCase, companyId: number, line: (l: string) => void, modelDown = false, onRequest?: (q: ApiRequestSeen) => void): Promise<SheetRunCase> {
  // a Build-your-own-flow case through the API: the event journey walks the flow itself, no test is written (15 Dec)
  if (isFlowApiCase(c)) return runFlowApiCase(c, companyId, line, onRequest);
  const prose = `${sheetCaseProse(c)}\n${API_CHECK_GUIDE}`;
  // The API test saved for this very case (data/compiled-plans/api — written, validated and re-checked earlier) is
  // used as it is when it speaks for the case: no model call, the same test every run. 24 Nov: 355 cases read
  // "no valid API plan could be compiled" while their saved test sat on disk.
  const saved = savedApiPlan(c);
  const speaks = !!saved && planSpeaksForCase(c.id, sheetCaseProse(c));
  const fromSaved = () => ({ plan: structuredClone(saved!.plan), coverage: saved!.meta.coverage, gaps: saved!.meta.gaps ?? [], errors: [] as string[] });
  let compiled: any;
  let usedSaved = false;
  if (saved && (speaks || modelDown)) {
    usedSaved = true;
    line(`Using the API test saved for this case (${String(saved.meta.compiledAt).slice(0, 10)}, ${saved.meta.coverage}).`);
    compiled = fromSaved();
  } else {
    line("Writing the API test from the case's steps…");
    compiled = applyLineItemCount(await compileApiPlan({ text: prose }, { llm: true, allowReason: false }).catch(() => null as any));
    const compiled0Gaps = !!compiled?.gaps?.length && !/no valid API plan could be compiled/.test(compiled.gaps.join(" "));
    if ((!compiled?.plan || compiled.coverage === "none" || compiled.errors?.length) && saved) {
      line("It could not be written just now — using the API test saved for this case earlier.");
      compiled = fromSaved();
      usedSaved = true;
      if (!compiled0Gaps) modelMissed.add(c.id);
    }
  }
  if (!compiled?.plan || compiled.coverage === "none" || compiled.errors?.length)
    return base(c, "Not run", compiled?.gaps?.length ? `The API test could not be written: ${compiled.gaps.join("; ")}.` : "The API test could not be written from these steps.", 0);
  // a failure is re-checked on a second fresh record before it counts (confirm), so one flaky answer is not a bug
  let seen = 0;
  const result = await runApiPlan(compiled.plan, {
    companyId,
    confirm: true,
    onLine: line,
    onStep: (st) => {
      if (!st.call || !onRequest) return;
      onRequest({ n: ++seen, title: st.title, method: String(st.call.method).toUpperCase(), path: st.call.path, status: st.status ?? null, ms: st.ms ?? null, pass: st.verdict === "passed" || st.verdict === "done" ? true : st.verdict === "failed" ? false : null });
    },
  });
  const h = apiResultInWords(result);
  let status: SheetVerdict = result.verdict === "passed" ? (compiled.gaps?.length ? "Partly checked" : "Pass") : result.verdict === "failed" ? "Fail" : result.verdict === "not run" ? "Not run" : "Couldn't tell";
  let why = h.summary + (status === "Partly checked" ? ` Not covered: ${compiled.gaps.join("; ")}.` : "");
  // a saved test that is weaker than the case (it only checks that the app answers without an error, or its gap is
  // the case's own point) never earns the case a Pass
  if (usedSaved && !speaks && status === "Pass") {
    status = "Partly checked";
    why += " The saved API test is weaker than this case: it shows the app answers without an error, not the case's own point. Run it again when the model is answering.";
  }
  if (status === "Fail" && !h.serverErrors && wrongPlaceOnly(h.failedChecks)) {
    status = "Couldn't tell";
    why = `Every request was answered as expected, but the API test checked the wrong place: it expected the whole reply to be a list, and the app keeps the list inside a field (usually "data"). That check proves nothing about the product. ${h.failedChecks.join("; ")}`;
  } else if (status === "Fail" && result.confirmation) {
    if (!/second fresh record/.test(why)) why += result.confirmed ? " It failed the same way on a second fresh record." : " On a second fresh record it did not fail the same way — treat it as flaky and re-check.";
  }
  const r = base(c, status, why, 0);
  r.api = { summary: h.summary, steps: h.steps };
  r.steps = h.steps.map((s, i) => ({ n: i + 1, words: `${s.title.replace(/^Step \d+ — /, "")} — ${s.sent}`, outcome: s.verdict === "failed" ? "failed" : s.verdict === "not run" ? "not reached" : "done", detail: `Came back: ${s.cameBack}${s.appSaid ? ` ${s.appSaid}` : ""}` }));
  if ((status === "Fail" && result.confirmed !== false) || h.serverErrors) {
    const decisive = result.steps.find((s) => s.decisive) ?? result.steps.find((s) => s.verdict === "failed");
    r.bug = {
      title: `${c.title} — ${h.serverErrors ? "the server answered with an error" : "the API did not answer as the case expects"}`,
      severity: h.serverErrors || isServerError(decisive?.status) ? "Critical" : SEV[c.priority.toLowerCase()] ?? "Medium",
      whatHappened: `${h.summary}${h.failedChecks.length ? ` Checks that failed: ${h.failedChecks.join("; ")}.` : ""}`,
      expected: c.expected,
      where: decisive?.call ? `${decisive.call.method} ${decisive.call.path}` : undefined,
      appSaid: decisive?.message,
      shots: [],
    };
  }
  return r;
}

/** FLOW-…-API (flowApi.ts): the flow's PR, vendors and prices walked through the API, each request saved with the run. */
async function runFlowApiCase(c: SheetCase, companyId: number, line: (l: string) => void, onRequest?: (q: ApiRequestSeen) => void): Promise<SheetRunCase> {
  const res = await runFlowApi(c, companyId, line, (st) => {
    if (!st.call || !onRequest) return;
    onRequest({ n: st.n, title: st.title, method: String(st.call.method).toUpperCase(), path: st.call.path, status: st.status ?? null, ms: st.ms ?? null, pass: st.verdict === "worked" ? true : st.verdict === "broken" || st.verdict === "refused" ? false : null });
  });
  const r = base(c, res.status, res.why, res.ms);
  r.steps = res.steps;
  if (res.runId) r.apiRunId = res.runId;
  if (res.status === "Fail" && res.failed) {
    const s = res.failed;
    r.bug = {
      title: `${c.title} — ${s.title} ${s.status && s.status >= 500 ? "broke with a server error" : "was refused"}`,
      severity: s.status && s.status >= 500 ? "Critical" : SEV[c.priority.toLowerCase()] ?? "Medium",
      whatHappened: res.why,
      expected: s.expected,
      where: s.call ? `${s.call.method} ${s.call.path}` : undefined,
      appSaid: s.message,
      shots: [],
    };
  }
  return r;
}

type Compiled = { plan: unknown; coverage: "full" | "partial" | "none"; gaps: string[]; warnings: string[]; source: "llm" | "fallback"; errors?: string[] };

/** How a require_setting step is recorded as applied: its key, or "phrase:<words>" when the case named no key. */
function settingMark(args: Record<string, unknown> | undefined): string {
  return typeof args?.key === "string" && args.key ? args.key : `phrase:${String(args?.phrase ?? "")}`;
}

/** require_setting steps → the settings to switch (a phrase is looked up in Procol's settings catalogue). */
async function resolveRequiredSettings(steps: Array<{ args?: Record<string, unknown> }>): Promise<{ list: Array<{ key: string; value: unknown; why: string }>; marks: string[] } | { why: string }> {
  const list: Array<{ key: string; value: unknown; why: string }> = [];
  const marks: string[] = [];
  for (const st of steps) {
    const a = st.args ?? {};
    // a key the catalogue does not have (the model made it up) is looked up by its words instead
    if (typeof a.key === "string" && a.key && (await isSettingKey(a.key))) {
      list.push(...parseConfigs(`${a.key} = ${String(a.value ?? "On")}`).map((n) => ({ key: n.key, value: n.value, why: "the case's plan needs it (require_setting)" })));
      marks.push(a.key);
      continue;
    }
    const phrase = String(a.phrase ?? (typeof a.key === "string" ? a.key.replace(/_/g, " ") : "")).trim();
    const found = phrase ? await settingsFor(`${phrase} ${String(a.value ?? "")}`.trim()).catch(() => null) : null;
    if (!found?.length) return { why: `It needs the company setting "${phrase || "(unnamed)"}" ${String(a.value ?? "")}, and no setting in Procol's settings catalogue clearly means that, so the company could not be set up for it.` };
    list.push(...found);
    marks.push(typeof a.key === "string" && a.key ? a.key : `phrase:${phrase}`);
  }
  return { list, marks };
}

/** The network error of the last Playwright run, read from its error context, when there is one. */
function lastBrowserError(): string | null {
  try {
    const dir = join(here, "..", "..", "..", "procol-ui-tests", "test-results");
    if (!existsSync(dir)) return null;
    const dirs = readdirSync(dir).map((d) => join(dir, d, "error-context.md")).filter((f) => existsSync(f));
    if (!dirs.length) return null;
    const latest = dirs.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
    if (Date.now() - statSync(latest).mtimeMs > 30 * 60_000) return null;
    const text = readFileSync(latest, "utf8");
    const m = text.match(/(net::ERR_[A-Z_]+|ERR_TIMED_OUT|ERR_CONNECTION_[A-Z_]+|ENETUNREACH|ETIMEDOUT) at (https?:\/\/[^\s"]+)/);
    return m ? `${m[1]} at ${m[2]}` : null;
  } catch {
    return null;
  }
}

/** The app's own rule behind a refusal, in words (the executor records it as {message, source, condition} or a string). */
function ruleWords(rule: unknown): string {
  if (!rule) return "";
  if (typeof rule === "string") return ` That message is the app's own rule (${rule}).`;
  const r = rule as { message?: string; source?: string; condition?: string };
  const where = [r.source, r.condition].filter(Boolean).join("; ");
  return where ? ` That message is the app's own rule (${where}).` : " That message is the app's own rule.";
}

// at server start (not in scripts or unit tests that load this module): close the runs a dead process left "running"
if (/[\\/]server\.ts$/.test(process.argv[1] ?? "")) {
  const closed = closeOrphanRuns();
  if (closed.length) console.log(`[sheet-runs] closed ${closed.length} run(s) a stopped server left "running": ${closed.join(", ")}`);
  // …and carries them on (19 Dec 2026: a restart no longer ends a run). Sheet and regression runs only: a Home session's
  // run is driven by its page, a campaign resumes its own (sheetCampaign.resumeCampaigns). One at a time, newest first,
  // after the campaign's own 15 s, and only when nothing else took the runner.
  const carry = closed.filter((id) => { const r = loadSheetRun(id); return !!r && !/^session-/.test(r.sheet) && !campaignRunIds().has(id) && leftOf(r).length > 0; }).reverse();
  if (carry.length) setTimeout(function next() {
    const id = carry.shift();
    if (!id) return;
    if (active) { carry.unshift(id); setTimeout(next, 60_000); return; }
    const r = continueSheetRun(id, "server restart");
    console.log(`[sheet-runs] ${r.ok ? `carrying on ${id} after the restart: ${r.left} case(s) left` : `could not carry on ${id}: ${r.why}`}`);
    if (carry.length) setTimeout(next, 60_000);
  }, 25_000);
}
/** the sheet runs that belong to a campaign (they carry on with it) */
function campaignRunIds(): Set<string> {
  const ids = new Set<string>();
  const dir = join(RUNS, "..", "sheet-campaigns");
  try { for (const n of readdirSync(dir).filter((x) => x.endsWith(".json"))) for (const m of JSON.parse(readFileSync(join(dir, n), "utf8")).modules ?? []) for (const r of m.runIds ?? []) ids.add(r); } catch { /* none */ }
  return ids;
}
