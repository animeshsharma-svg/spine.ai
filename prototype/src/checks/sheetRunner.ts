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
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sheetCaseProse, sheetPrep, type SheetCase, compilePrepared } from "./sheetCases.js";
import { compileTestCase, lintPlan } from "../agents/planner.js";
import { saveTextPlan, storedTextPlan, textPlanIsFresh } from "./compiledUiText.js";
import { compileApiPlan, applyLineItemCount } from "../agents/apiPlanner.js";
import { runApiPlan } from "./apiPlanRunner.js";
import { apiResultInWords, API_CHECK_GUIDE, isServerError, wrongPlaceOnly, type HumanApiStep } from "./humanApi.js";
import { runUiPlan, readPlanResult } from "../ui/uiFlowRunner.js";
import { contextForPlan } from "../ui/prepareForPlan.js";
import { VALUE_KEYS } from "../agents/screenModel.js";
import { stepWords, expectedWords } from "../agents/journeyCases.js";
import { addToBacklog, clearFromBacklog, screenFor, stuckSince, teachStuck, type ScreenGround } from "./selfRepair.js";
import { isSettingKey, settingsFor, withSettings } from "./companySettings.js";
import { parseConfigs } from "../agents/caseStyle.js";
import { plainBug } from "../ai/plainWords.js";
import { oracleText, understandCase, type CaseUnderstanding } from "../agents/caseUnderstanding.js";
import { prdForSheet } from "./prdDocs.js";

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
}
export type SheetEvent =
  | { type: "case-start"; id: string; title: string; index: number; total: number }
  | { type: "line"; id: string; line: string }
  | { type: "frame"; frame: string }
  | { type: "spot"; spot: unknown }
  /** the run of a case asks the tester something (and, with `answered`, stopped waiting): {runId, n, question, detail?, options?, answered?} */
  | { type: "tester"; id: string; ask: Record<string, unknown> }
  | { type: "case-done"; result: SheetRunCase }
  | { type: "done"; run: SheetRun };

const mask = (s: string) => String(s ?? "").replace(/(access-token|lightspeed-token|token|authorization)=([^&\s'"]+)/gi, "$1=…").replace(/eyJ[A-Za-z0-9_-]{20,}/g, "…");
// checks, and the steps that judge the app's answer themselves (extend_time: the sum, the refusal's words)
const ASSERT = /^(expect_|attempt$|extend_time$)/;

let active: { id: string; stop: () => void } | null = null;
export function activeSheetRun(): string | null {
  return active?.id ?? null;
}
export function stopSheetRun(id: string): boolean {
  if (!active || active.id !== id) return false;
  active.stop();
  return true;
}

function save(run: SheetRun): void {
  mkdirSync(RUNS, { recursive: true });
  writeFileSync(join(RUNS, `${run.id}.json`), JSON.stringify(run, null, 1));
}
export function loadSheetRun(id: string): SheetRun | null {
  const f = join(RUNS, `${id.replace(/[^\w.-]/g, "")}.json`);
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as SheetRun) : null;
}
export function listSheetRuns(limit = 30): Array<Pick<SheetRun, "id" | "sheet" | "startedAt" | "endedAt" | "status" | "total"> & { counts: Record<string, number> }> {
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
      return { id: r.id, sheet: r.sheet, startedAt: r.startedAt, endedAt: r.endedAt, status: r.status, total: r.total, counts };
    });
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

export async function runSheetCases(cases: SheetCase[], opts: { companyId: number; sheet: string; headed?: boolean; repair?: boolean | "light"; understand?: boolean; emit: (e: SheetEvent) => void }): Promise<SheetRun> {
  if (active) throw new Error(`a sheet run is already going (${active.id}) — wait for it or stop it`);
  const run: SheetRun = { id: `sheet-${Date.now().toString(36)}`, sheet: opts.sheet, companyId: opts.companyId, startedAt: new Date().toISOString(), status: "running", total: cases.length, cases: [] };
  let stopped = false;
  let stopChild: (() => void) | null = null;
  active = { id: run.id, stop: () => { stopped = true; stopChild?.(); } };
  save(run);
  try {
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      if (stopped) {
        run.cases.push(base(c, "Not run", "The run was stopped before this case.", 0));
        continue;
      }
      opts.emit({ type: "case-start", id: c.id, title: c.title, index: i + 1, total: cases.length });
      const line = (l: string) => opts.emit({ type: "line", id: c.id, line: mask(l) });
      const t0 = Date.now();
      let r: SheetRunCase;
      let u: CaseUnderstanding | null = null;
      try {
        // Read the case first (the runner prompt + the sheet's PRD): its checks, what the PRD says must be true,
        // and anything it needs that this run cannot use. The PRD is the judge, never the code under test.
        if (opts.understand !== false) {
          const prd = prdForSheet(opts.sheet);
          line(prd ? `Reading the case against the PRD "${prd.name}"…` : "Reading the case…");
          u = await understandCase(c, prd).catch(() => null);
          if (u?.difference) line(`The case and the PRD differ — judging by the PRD: ${u.difference}`);
        }
        const cc: SheetCase = u?.judgeBy ? { ...c, oracle: oracleText(u) } : c;
        // A case that needs a company set up a certain way: its "Configs Needed" names the settings (else they are
        // looked up from the pre-condition's words); switch them for this case, switch them back.
        const listed = parseConfigs(c.configs);
        // …and the settings its stored plan asks for (require_setting{key}) — the compiler writes one for a
        // needed setting instead of calling it a gap (12 Nov: 181 sourcing cases were partial for this alone)
        if (c.layer === "ui")
          for (const st of planFor(c)?.plan?.steps ?? [])
            if (st.step === "require_setting" && typeof st.args?.key === "string" && !listed.some((n) => n.key === st.args!.key) && (await isSettingKey(st.args.key)))
              listed.push(...parseConfigs(`${st.args.key} = ${String(st.args.value ?? "On")}`).map((n) => ({ ...n, why: "the case's plan needs it (require_setting)" })));
        // a stop must also end the repairs and the second opinions of the case in hand, not only skip the next cases
        // (24 Nov: "skip the rest" during a repair waited for a whole new attempt, event build and all)
        const caseOpts = { ...opts, applied: listed.map((n) => n.key), stopped: () => stopped };
        const runOne = () => (cc.layer === "api" ? runApiCase(cc, opts.companyId, line) : runUiWithRepair(cc, caseOpts, line, (s) => (stopChild = s), (e) => opts.emit(e)));
        // The single-stage drawer re-renders when its event type is changed and loses the choice (the drawer
        // "closed before Save"): 6 cases in a row on 10 Nov, 20 min each. The create screen opens with the
        // company's default event type, so a case whose plan configures one (rfq / rfp / auction — the values
        // of EVENT_TYPE in the dashboard) gets default_event_type switched to it for the case, and back.
        // The plan's FIRST configure_single_stage names the type the fresh create screen must open with; it wins
        // over the sheet's own default_event_type line (13 Nov, SRC-AUC-006: the sheet said "auction" because the
        // case is about an auction, but the plan reaches Dutch through an RFQ that is converted — its first screen
        // is the RFQ's, and opening it as an auction lost the RFQ choice in the drawer).
        if (c.layer === "ui") await ensureStoredTextPlan(c, line, opts.companyId);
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
        else if (setting) {
          const needed = listed.length ? listed.map((n) => ({ key: n.key, value: n.value, why: n.why ?? "named in the case" })) : await settingsFor(setting).catch(() => null);
          if (!needed) {
            r = base(c, "Not run", `It needs ${setting}, and no company setting in Procol's settings catalogue clearly means that, so the company could not be set up for it. Run it on a company set up as it says.`, 0);
            addToBacklog(c, "starting event not built", r.why, ["looked for a matching company setting"]);
          } else {
            line(`This case needs ${setting} — that is the company setting ${needed.map((n) => `${n.key} = ${JSON.stringify(n.value)}`).join(", ")}.`);
            const out = await withSettings(opts.companyId, needed, c.id, line, runOne);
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
      } catch (e) {
        r = base(c, "Couldn't tell", `The run broke before it could finish: ${mask((e as Error).message)}.`, 0);
      }
      r.case = c;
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
      run.cases.push(r);
      save(run);
      opts.emit({ type: "case-done", result: r });
    }
  } finally {
    run.status = stopped ? "stopped" : "done";
    run.endedAt = new Date().toISOString();
    save(run);
    active = null;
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

async function runUiWithRepair(c: SheetCase, opts: { companyId: number; headed?: boolean; repair?: boolean | "light"; applied?: string[]; stopped?: () => boolean }, line: (l: string) => void, setStop: (s: () => void) => void, emit: (e: SheetEvent) => void): Promise<SheetRunCase> {
  const t0 = Date.now();
  const r = await runUiCase(c, opts, line, setStop, emit);
  if (opts.repair === false) return r;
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
const caseSig = (c: SheetCase) => createHash("sha1").update([c.title, c.preconditions, ...c.steps, c.expected].join("\n")).digest("hex").slice(0, 12);
/** the stored plan of this very case (not of another case that carried its id) */
const planFor = (c: SheetCase) => { const st = storedTextPlan(c.id); return st && planIsFor(st, c) ? st : undefined; };
function planIsFor(stored: { meta: unknown }, c: SheetCase): boolean {
  const m = stored.meta as { title?: string; sig?: string };
  return (!m.title || m.title === c.title) && (!m.sig || m.sig === caseSig(c));
}

function savePlanFor(c: SheetCase, sp: ReturnType<typeof sheetPrep>, compiled: Compiled): void {
  const plan = compiled.plan as { steps?: Array<{ step: string; args?: Record<string, unknown> }> };
  if (compiled.source === "fallback" || !plan?.steps?.length) return;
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
async function ensureStoredTextPlan(c: SheetCase, line: (l: string) => void, companyId?: number): Promise<void> {
  const sp = sheetPrep(c);
  if (sp?.unbuilt) return;
  const stored = storedTextPlan(c.id);
  if (stored && planIsFor(stored, c) && stored.meta.source !== "fallback" && textPlanIsFresh(stored) && (stored.meta.state ?? "none") === (sp?.prepared && !sp.unbuilt ? sp.state : "none") && stored.plan?.steps?.length) return;
  line("Compiling the case's steps first, so the company can be set up for the screen the plan opens.");
  const compiled = await compileTestCase(sheetCaseProse(c), "events", {
    ...(sp?.prepared ? { prepared: { ...compilePrepared(sp, VALUE_KEYS[sp.state] ?? []), companyId } } : {}),
  }).catch(() => null as Compiled | null);
  if (compiled) savePlanFor(c, sp, compiled);
}

async function runUiCase(c: SheetCase, opts: { companyId: number; headed?: boolean; applied?: string[]; stopped?: () => boolean }, line: (l: string) => void, setStop: (s: () => void) => void, emit: (e: SheetEvent) => void, ground?: ScreenGround, precompiled?: Compiled): Promise<SheetRunCase> {
  const sp = sheetPrep(c);
  if (sp?.unbuilt) return { ...base(c, "Not run", `It starts from this: ${sp.why} ${sp.unbuilt[0].toUpperCase() + sp.unbuilt.slice(1)}. Run its set-up case first and give that event's title, or run it by hand.`, 0), startedFrom: sp.why };
  const prose = sheetCaseProse(c);
  line(sp?.prepared ? `Starts from: ${sp.why} — built by API, opened on ${sp.screenWhat}.` : "Starts from scratch: the steps create what they need.");
  // The night compile (scripts/night-compile.ts) stored this case's plan already: reuse it while it is
  // newer than the compiler and the step catalog, and was compiled for the same start state. A repair
  // (ground) or a stale plan compiles afresh, as before. Saves the 20–60 s and the model call per case.
  const stored = !ground && !precompiled ? storedTextPlan(c.id) : undefined;
  const reuse = stored && planIsFor(stored, c) && stored.meta.source !== "fallback" && textPlanIsFresh(stored) && (stored.meta.state ?? "none") === (sp?.prepared && !sp.unbuilt ? sp.state : "none") && stored.plan?.steps?.length;
  if (reuse) line(`Plan reused from the stored compile (${stored!.meta.compiledAt.slice(0, 16).replace("T", " ")} UTC, ${stored!.meta.coverage}).`);
  const compiled: Compiled = precompiled
    ? precompiled
    : reuse
    // a stored plan goes through today's repairs too: they fix a plan's shape, and a plan stored before a repair existed
    // would otherwise keep failing for it (20 Nov, SSR-011: click Create Event + expect_navigated, stored that morning)
    ? { plan: lintPlan(structuredClone(stored!.plan), prose).plan, coverage: stored!.meta.coverage, gaps: stored!.meta.gaps, warnings: stored!.meta.warnings, source: stored!.meta.source as "llm" | "fallback", errors: [] as string[] }
    : await compileTestCase(prose, "events", {
        ...(sp?.prepared ? { prepared: { ...compilePrepared(sp, VALUE_KEYS[sp.state] ?? []), companyId: opts.companyId } } : {}),
        ...(ground ? { screen: { label: ground.label, path: ground.path, controls: ground.controls, headings: ground.headings } } : {}),
      });
  const plan = compiled.plan as { title?: string; steps: Array<{ step: string; args?: Record<string, unknown> }>; context?: Record<string, unknown> };
  // A fresh compile the model answered is kept in the text-plan store, so the next run (and this run's second
  // attempt) reuse it and the settings switch reads the plan's first create screen (13 Nov: a stale stored plan
  // said "auction" where the fresh compile opened the RFQ screen first)
  if (!precompiled && !reuse && !ground) savePlanFor(c, sp, compiled);
  if (compiled.source === "fallback") return { ...base(c, "Not run", "The steps could not be turned into browser actions (the model gave no usable plan). Nothing was run in its place.", 0), startedFrom: sp?.why };
  if (compiled.coverage === "none" || !plan.steps.length)
    return { ...base(c, "Not run", `The automation has no step yet for: ${compiled.gaps.join("; ") || "what this case checks"}. Nothing was run in its place.`, 0), startedFrom: sp?.why };
  // Settings the plan needs (require_setting) that were not switched before the case (a fresh compile, or a
  // setting named in the case's words): switch them now, run, switch them back — the same path as Configs Needed.
  const applied = opts.applied ?? [];
  const wanted = plan.steps.filter((st) => st.step === "require_setting").filter((st) => !applied.includes(settingMark(st.args)));
  if (wanted.length) {
    const needed = await resolveRequiredSettings(wanted);
    if ("why" in needed) return { ...base(c, "Not run", needed.why, 0), startedFrom: sp?.why };
    line(`This plan needs the company setting ${needed.list.map((n) => `${n.key} = ${JSON.stringify(n.value)}`).join(", ")} — switching it for this case.`);
    const out = await withSettings(opts.companyId, needed.list, c.id, line, () => runUiCase(c, { ...opts, applied: [...applied, ...needed.marks] }, line, setStop, emit, ground, compiled));
    if ("refused" in out)
      return {
        ...base(c, "Not run", /^BLOCKED/.test(out.refused) ? `Blocked: it needs ${needed.list.map((n) => `${n.key} = ${JSON.stringify(n.value)}`).join(", ")}, and that setting cannot be switched on the test company (${out.refused.replace(/^BLOCKED — /, "")}).` : `It needs ${needed.list.map((n) => n.key).join(", ")}, but the setting could not be switched: ${out.refused}.`, 0),
        startedFrom: sp?.why,
      };
    out.result.settings = [...(out.result.settings ?? []), ...out.changed];
    if (out.changed.length) out.result.why += ` Ran with ${out.changed.map((ch) => `${ch.key} switched from ${JSON.stringify(ch.from)} to ${JSON.stringify(ch.to)}`).join(", ")}; switched back afterwards.`;
    return out.result;
  }
  line(`Plan: ${plan.steps.length} steps — ${plan.steps.map((s) => s.step).join(" → ")}`);
  if (opts.stopped?.()) return { ...base(c, "Not run", "The run was stopped before this case finished.", 0), startedFrom: sp?.why };
  const prep = await contextForPlan(prose, plan, opts.companyId, line, sp?.prepared ? { state: sp.state, technical: sp.technical, auction: sp.auction, ...(sp.shape ? { shape: sp.shape } : {}), ...(sp.strategy ? { strategy: sp.strategy } : {}) } : undefined);
  if (prep.why) return { ...base(c, "Couldn't tell", `The starting event could not be built: ${mask(prep.why)}.`, 0), startedFrom: sp?.why };
  if (opts.stopped?.()) return { ...base(c, "Not run", "The run was stopped before this case finished.", 0), startedFrom: sp?.why };
  const planRunId = `sheet-${c.id}-${Date.now().toString(36)}`;
  const toRun = prep.context ? { ...plan, context: prep.context } : plan;
  await new Promise<void>((resolve) => {
    // a sheet runs unattended: a question to the tester waits 2 minutes, not 15, then the case ends "Couldn't tell"
    const h = runUiPlan({ plan: toRun, companyId: opts.companyId, runId: planRunId, headed: !!opts.headed, askMs: 120_000, settingsApplied: applied }, (e: any) => {
      if (e.type === "frame" && e.frame) emit({ type: "frame", frame: e.frame });
      if (e.type === "spot") emit({ type: "spot", spot: e.spot ?? e });
      if (e.type === "ask" && e.ask) emit({ type: "tester", id: c.id, ask: e.ask });
      if (e.type === "log" && /\[plan\] \d+\/\d+/.test(String(e.line ?? ""))) line(String(e.line).replace(/^.*\[plan\]\s*/, ""));
      if (e.type === "done" || e.type === "run-error") resolve();
    });
    setStop(() => {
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
    const net = lastBrowserError();
    r.why = net
      ? `The environment did not answer the browser (${net}): a network problem on the way to the environment, not the product. Run the case again.`
      : "The browser run ended without a result (it may have been stopped, or the login failed). Nothing can be concluded.";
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
  const skippedParts = steps.filter((s) => s.status === "skipped" && /nobody answered|not tested|no step for/i.test(s.detail ?? ""))
    .map((s) => String(s.detail ?? "").replace(/^.*?no step for:\s*/i, "").slice(0, 160));
  if (failedAt < 0) {
    const gaps = [...(compiled.coverage === "partial" ? compiled.gaps : []), ...skippedParts];
    r.status = gaps.length ? "Partly checked" : "Pass";
    r.why = gaps.length
      ? `Every step the automation could do worked, but part of the case has no step yet: ${gaps.join("; ")}. That part was not checked.`
      : `All ${steps.length} steps worked and every check on the screen held.`;
  } else {
    const f = steps[failedAt];
    const d = mask(f.detail ?? "");
    const words = r.steps[failedAt].words;
    const skippedBefore = steps.slice(0, failedAt).find((s) => s.status === "skipped" && /nobody answered|not tested|no step for/i.test(s.detail ?? ""));
    if (skippedBefore) {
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

async function runApiCase(c: SheetCase, companyId: number, line: (l: string) => void): Promise<SheetRunCase> {
  const prose = `${sheetCaseProse(c)}\n${API_CHECK_GUIDE}`;
  line("Writing the API test from the case's steps…");
  const compiled = applyLineItemCount(await compileApiPlan({ text: prose }, { llm: true, allowReason: false }).catch(() => null as any));
  if (!compiled?.plan || compiled.coverage === "none" || compiled.errors?.length)
    return base(c, "Not run", compiled?.gaps?.length ? `The API test could not be written: ${compiled.gaps.join("; ")}.` : "The API test could not be written from these steps.", 0);
  // a failure is re-checked on a second fresh record before it counts (confirm), so one flaky answer is not a bug
  const result = await runApiPlan(compiled.plan, { companyId, confirm: true, onLine: line });
  const h = apiResultInWords(result);
  let status: SheetVerdict = result.verdict === "passed" ? (compiled.gaps?.length ? "Partly checked" : "Pass") : result.verdict === "failed" ? "Fail" : result.verdict === "not run" ? "Not run" : "Couldn't tell";
  let why = h.summary + (status === "Partly checked" ? ` Not covered: ${compiled.gaps.join("; ")}.` : "");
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
