/**
 * STEP 5 — RUN THE APPROVED CASES, AND READ THE RESULT.
 *
 * The frozen sheet runs through the sheet runner — start states by API, settings switched and restored,
 * one browser, a screenshot per action, verdicts with the fairness rules, bugs in the tester's format.
 * Scope: everything, P0–P1 now (the rest queued for the night runner — session/nightQueue.ts drains it), or named sections. A failure can
 * be run again alone on a fresh event before anyone calls it a bug. The report gathers every run of the
 * session: tally, bugs, the report and workbook links the Test sheets page already serves.
 */
import { sheetCases, type SheetCase } from "../checks/sheetCases.js";
import { learnFromRun } from "./learn.js";
import { answerRunAsk, type SheetRunCase } from "../checks/sheetRunner.js";
import { applyAnswer, type RunAsk } from "../checks/runAsks.js";
import { loadSheetRun, runSheetCases, type SheetEvent, type SheetRun } from "../checks/sheetRunner.js";
import { loadSession, updateSession, type Session } from "./store.js";
import { askAndWait, askLater, cancelQuestions, onAnswer, plural, questionsOf, type SessionQuestion } from "./questions.js";
import { enqueue, waitingFor } from "./nightQueue.js";
import { briefCase, learnPlaceFromRun, originalId } from "./caseBrief.js";
import { waitMin } from "../checks/unattended.js";


/** Stop pressed while a briefed run is between cases (asking, or about to start the next): it ends there. */
const briefStops = new Set<string>();
export function stopBriefs(sessionId: string): void { briefStops.add(sessionId); cancelQuestions(sessionId); }

export type Scope = "all" | "p0p1" | "sections";
/** the first words of the pre-conditions of a case only a person can check (prompts/qa-method.md, "write") */
export const FOR_A_PERSON = /^\s*for a person to check\b/i;
export type ExecEvent = SheetEvent | { type: "queued"; sheet: string; ids: string[]; note: string } | { type: "error"; why: string };

function frozenSheet(s: Session): string | null {
  return (s.review as any)?.sheetId ?? null;
}

function pick(cases: SheetCase[], scope: Scope, sections?: string[]): { now: SheetCase[]; later: SheetCase[] } {
  // "most important" = P0 / P1 in the team's sheets, Critical / High in written cases (16 Dec: 114 offered, 0 ran)
  if (scope === "p0p1") { const top = (c: SheetCase) => /^(P[01]|critical|high)$/i.test(String(c.priority ?? "").trim()); return { now: cases.filter(top), later: cases.filter((c) => !top(c)) }; }
  if (scope === "sections" && sections?.length) { const want = new Set(sections.map((x) => x.toLowerCase())); return { now: cases.filter((c) => want.has(c.scenario.split(" — ")[0].toLowerCase())), later: [] }; }
  return { now: cases, later: [] };
}

export async function runExecution(s: Session, scope: Scope, sections: string[] | undefined, overnightRest: boolean, emit: (e: ExecEvent) => void): Promise<Session> {
  const sheet = frozenSheet(s);
  if (!sheet) { emit({ type: "error", why: "Approve the cases first: the run takes the approved, frozen sheet." }); return s; }
  if (!s.env || s.env.kind !== "uat") { emit({ type: "error", why: "The run needs a company on Procol's UAT (the start states are built from its database)." }); return s; }
  // a case written "For a person to check" (an email's text, another person's screen) is never run by the platform
  const everything = sheetCases(sheet);
  const all = everything.filter((c) => !FOR_A_PERSON.test(c.preconditions));
  if (all.length < everything.length) emit({ type: "line", id: "run", line: `${everything.length - all.length} case(s) are for a person to check, so they are left out this time.` });
  let { now, later } = pick(all, scope, sections);
  if (!now.length) { emit({ type: "error", why: `Nothing to run for scope "${scope}"${sections?.length ? ` (${sections.join(", ")})` : ""}: the sheet has ${all.length} case(s).` }); return s; }
  if (later.length && overnightRest) { enqueue({ sheet, ids: later.map((c) => c.id), companyId: s.env.companyId, sessionId: s.id }); emit({ type: "queued", sheet, ids: later.map((c) => c.id), note: `${later.length} case(s) queued for the night runner.` }); }
  // cases this company cannot carry: ask before the browser is held (run anyway / leave out / stop)
  const kept = await askAboutUnrunnable(s, now, emit);
  if (!kept) return s;
  now = kept.cases;
  // the tester steers each case before it runs: steps, record, check (session/caseBrief.ts, 16 Dec 2026)
  if ((loadSession(s.id)?.guide as any)?.briefEachCase) {
    const say = (l: string) => emit({ type: "line", id: "run", line: l });
    briefStops.delete(s.id);
    // in the sheet's own order (DM_001, DM_002 …), whatever order the store keeps them in
    now = [...now].sort((a, b) => originalId(a).localeCompare(originalId(b), undefined, { numeric: true }));
    const from = String((loadSession(s.id)?.guide as any)?.briefFrom ?? "");
    const start = from ? Math.max(0, now.findIndex((c) => originalId(c).toUpperCase() === from.toUpperCase() || c.id.toUpperCase() === from.toUpperCase())) : 0;
    if (start) { say(`Carrying on from ${from.replace(/_/g, "-")}.`); now = now.slice(start); }
    for (let i = 0; i < now.length; i++) {
      if (briefStops.delete(s.id)) { say("Stopped, as you said."); break; }
      const b = await briefCase(s, now[i], { index: i + 1, total: now.length }, say);
      if (b.stop) { say(`Stopped before ${originalId(now[i])}, as you said.`); break; }
      if (!b.go) continue;
      const one: SheetRun = await withAsks(s, () => runSheetCases([b.case], { companyId: s.env!.companyId, companyName: s.env!.companyName, sheet, headed: false, repair: true, switchSettings: kept.switchSettings, onAsk: (a) => putAsk(s, a), askWaitMin: waitMin(ASK_WAIT_MIN), emit }));
      updateSession(s, (f) => { const prev = (f.execution as any) ?? { runIds: [] }; f.execution = { ...prev, runIds: [...(prev.runIds ?? []), one.id], lastRunAt: new Date().toISOString() }; });
      // the page the record opened on is kept: next time that record is named, the run starts there (no list search)
      if (b.record) { const at = learnPlaceFromRun(s.env!.companyId, b.record, one.cases?.[0]?.planRunId); if (at) say(`Learned where ${b.record} opens; the next case that uses it starts there.`); }
      await learnFromRun(one, say);
      if (briefStops.delete(s.id)) { say("Stopped, as you said."); break; }
    }
    return s;
  }
  const run: SheetRun = await withAsks(s, () => runSheetCases(now, { companyId: s.env!.companyId, companyName: s.env!.companyName, sheet, headed: false, repair: true, switchSettings: kept.switchSettings, onAsk: (a) => putAsk(s, a), askWaitMin: waitMin(ASK_WAIT_MIN), emit }));
  updateSession(s, (f) => { const prev = (f.execution as any) ?? { runIds: [] }; f.execution = { ...prev, runIds: [...(prev.runIds ?? []), run.id], lastRunAt: new Date().toISOString() }; });
  // a bug that showed up somewhere other than where the case clicked is kept as "this action also changes that"
  await learnFromRun(run, (l) => emit({ type: "line", id: "run", line: l }));
  return s;
}

// ── ask as you go: a stuck case asks ONE question on the Home screen and the run goes on (checks/runAsks.ts) ──────
/** how long a finished run waits for answers still open before it lets the first results stand */
const ASK_WAIT_MIN = Number(process.env.SHEET_ASK_WAIT_MIN ?? 8);
/** the sessions whose run is going now: their answers go straight to the run */
const asking = new Set<string>();
async function withAsks<T>(s: Session, work: () => Promise<T>): Promise<T> {
  asking.add(s.id);
  try { return await work(); } finally { asking.delete(s.id); }
}
/** The run's question, on the Home screen. The same topic asked again is the same question (one card, not a stack). */
function putAsk(s: Session, a: RunAsk): void {
  askLater(s, { step: "run", source: "stuck", kind: "one", text: a.text, why: a.why, options: a.options, suggested: a.suggested, ref: { ask: a.id, kind: a.kind, ...(a.free ? { free: a.free } : {}), ...(a.need ? { need: a.need } : {}) } });
}
onAnswer("stuck", (s, q) => {
  const value = q.skipped ? "out" : String(q.answer ?? "out");
  const out = /^(out|skip)$/i.test(value);
  if (asking.has(s.id) && answerRunAsk(null, String(q.ref?.ask ?? ""), value)) return out ? "Left out." : "Got it. I run it again with that.";
  return out ? "Left out." : "Got it.";
});

/** The cases whose latest result still carries a question that has an answer now: what "resume" would run. */
function resumable(s: Session): Array<{ q: SessionQuestion; items: Array<{ c: SheetCase; r: SheetRunCase }> }> {
  const ids: string[] = (s.execution as any)?.runIds ?? [];
  const latest = new Map<string, SheetRunCase>();
  for (const id of ids) for (const c of loadSheetRun(id)?.cases ?? []) latest.set(c.id, c);
  const out: Array<{ q: SessionQuestion; items: Array<{ c: SheetCase; r: SheetRunCase }> }> = [];
  for (const q of questionsOf(s)) {
    if (q.source !== "stuck" || q.ref?.used || !(q.answer || q.skipped)) continue;
    const items = [...latest.values()].filter((r) => r.ask?.id === q.ref?.ask && r.case).map((r) => ({ c: r.case as SheetCase, r }));
    if (items.length) out.push({ q, items });
  }
  return out;
}
export const resumableCount = (s: Session) => resumable(s).filter((x) => !x.q.skipped && !/^(out|skip)$/i.test(x.q.answer ?? "")).reduce((n, x) => n + x.items.length, 0);

/** The tester answered after the run ended: the cases that waited for that answer run now, changed as the answer says. */
export async function resumeWaiting(s: Session, emit: (e: ExecEvent) => void): Promise<Session> {
  const sheet = frozenSheet(s);
  if (!sheet || !s.env) { emit({ type: "error", why: "There is no run to carry on." }); return s; }
  const todo: SheetCase[] = [];
  let grant = false;
  const used: string[] = [];
  for (const { q, items } of resumable(s)) {
    const ask = { id: String(q.ref?.ask), kind: String(q.ref?.kind ?? "how"), text: q.text, why: q.why ?? "", options: [], suggested: "", need: q.ref?.need, caseIds: items.map((x) => x.c.id) } as unknown as RunAsk;
    const res = applyAnswer(ask, q.skipped ? "out" : String(q.answer ?? "out"), items);
    if (res.grant) grant = true;
    todo.push(...res.requeue);
    used.push(q.qid);
  }
  updateSession(s, (f) => { for (const q of (f.questions ?? []) as SessionQuestion[]) if (used.includes(q.qid)) q.ref = { ...(q.ref ?? {}), used: "1" }; });
  if (!todo.length) { emit({ type: "error", why: "Nothing is waiting for an answer." }); return s; }
  emit({ type: "line", id: "run", line: `Running the ${todo.length} test case(s) that waited for your answer.` });
  const run: SheetRun = await withAsks(s, () => runSheetCases(todo, { companyId: s.env!.companyId, companyName: s.env!.companyName, sheet, headed: false, repair: true, switchSettings: grant, onAsk: (a) => putAsk(s, a), askWaitMin: waitMin(ASK_WAIT_MIN), emit }));
  updateSession(s, (f) => { const prev = (f.execution as any) ?? { runIds: [] }; f.execution = { ...prev, runIds: [...(prev.runIds ?? []), run.id], lastRunAt: new Date().toISOString() }; });
  await learnFromRun(run, (l) => emit({ type: "line", id: "run", line: l }));
  return s;
}

/**
 * BEFORE THE RUN — the one thing no answer during the run can mend: cases that invite a vendor on a company with
 * no test vendor. Asked once (leave out / run anyway / stop). Everything else a case may lack — a setting, a start
 * the platform cannot build, a step it does not know — is asked when that case comes up, and the run goes on.
 */
async function askAboutUnrunnable(s: Session, now: SheetCase[], emit: (e: ExecEvent) => void): Promise<{ cases: SheetCase[]; switchSettings: boolean } | null> {
  const company = s.env?.companyName ?? `company ${s.env?.companyId}`;
  const noVendor = (s.env?.snapshot?.vendors?.count ?? 0) === 0;
  const say = (line: string) => emit({ type: "line", id: "run", line });
  // settings are not asked about here any more: the run asks when the first case that needs one comes up (ask as you go)
  const switchSettings = false;
  const reasons = new Map<string, string>();
  for (const c of now) if (noVendor && /\b(invite|vendor|supplier)\b/i.test(`${c.steps.join(" ")} ${c.preconditions}`)) reasons.set(c.id, `invites a vendor, and ${company} has no QA test vendor`);
  if (reasons.size) {
    const a = await askAndWait(s, {
      step: "run", source: "run", kind: "one",
      text: `${plural(reasons.size, "case")} of the ${now.length} invite a vendor, and ${company} has no test vendor. What should I do with them?`,
      options: [
        { value: "out", label: "Leave them out this time", means: "The rest run now; these stay “Not run” on the report." },
        { value: "anyway", label: "Run them anyway", means: "They will most likely come back “Couldn't tell”, with the reason." },
        { value: "stop", label: "Stop", means: "Nothing runs; fix the company or pick another environment first." },
      ],
      suggested: "out",
      ref: { caseIds: [...reasons.keys()].join(",") },
    }, 5 * 60_000);
    const pick = a.answer === null ? "stop" : /^(stop)/i.test(a.answer) ? "stop" : /^(anyway|run)/i.test(a.answer) ? "anyway" : "out";
    if (pick === "stop") { emit({ type: "error", why: "Stopped before the run, as you chose." }); return null; }
    if (pick === "anyway") say(`Running all ${now.length}, as you chose; ${reasons.size} will most likely come back “Couldn't tell”.`);
    else { now = now.filter((c) => !reasons.has(c.id)); say(`${reasons.size} case(s) left out this time (${[...reasons.keys()].slice(0, 8).join(", ")}${reasons.size > 8 ? ", …" : ""}); running ${now.length}.`); }
  }
  if (!now.length) { emit({ type: "error", why: "Every case in this scope was left out, so nothing ran." }); return null; }
  return { cases: now, switchSettings };
}

/** Run one case again, alone, on a fresh event (a failure is confirmed this way before it is a bug). */
export async function rerunCase(s: Session, caseId: string, emit: (e: ExecEvent) => void): Promise<Session> {
  const sheet = frozenSheet(s);
  const c = sheet ? sheetCases(sheet).find((x) => x.id.toUpperCase() === caseId.toUpperCase()) : undefined;
  if (!sheet || !c) { emit({ type: "error", why: `No case ${caseId} on the approved sheet.` }); return s; }
  if (!s.env || s.env.kind !== "uat") { emit({ type: "error", why: "The run needs a company on Procol's UAT." }); return s; }
  const run = await runSheetCases([c], { companyId: s.env.companyId, sheet, headed: false, repair: true, emit });
  updateSession(s, (f) => { const prev = (f.execution as any) ?? { runIds: [] }; f.execution = { ...prev, runIds: [...(prev.runIds ?? []), run.id], lastRunAt: new Date().toISOString() }; });
  return s;
}

export interface Report {
  sheet: string | null;
  runs: Array<{ id: string; startedAt: string; endedAt?: string; status: string; total: number; tally: Record<string, number>; report: string; workbook: string }>;
  tally: Record<string, number>;
  /** the latest verdict per case */
  latest: Record<string, { id: string; status: string; why: string; runId: string; /** the browser run of a UI case (Watch again) */ planRunId?: string; /** the agent's step-by-step record */ agent?: SheetRunCase["agent"] }>;
  bugs: Array<{ caseId: string; title: string; severity?: string; whatHappened?: string; expected?: string; runId: string; event?: string; repeat: Repeat }>;
  /** failed once, then passed when run again on a fresh event: not a bug until it fails again */
  flaky: Array<{ caseId: string; failedRun: string; passedRun: string; why: string }>;
  /** every run of this session, for the Bugs page (#/bugs?run=a,b) */
  bugsLink: string | null;
  queued: number;
}

/**
 * Whether a standing failure was repeated on a fresh event (a Fail is a bug only after that, plan §8):
 * "confirmed" — it failed the same way on a second, different event; "once" — it has failed one time only;
 * "same event" — it failed twice, but both runs were on one event, so the repeat proves nothing new.
 */
export type Repeat = { state: "confirmed" | "once" | "same event"; words: string };

export function report(s: Session): Report {
  const sheet = frozenSheet(s);
  const ids: string[] = (s.execution as any)?.runIds ?? [];
  const runs: Report["runs"] = [];
  const latest: Report["latest"] = {};
  const bugs: Report["bugs"] = [];
  const tally: Record<string, number> = {};
  // every run of each case, in order: the re-run history a bug's confirmation is read from
  const history = new Map<string, Seen[]>();
  for (const id of ids) {
    const r = loadSheetRun(id);
    if (!r) continue;
    const t: Record<string, number> = {};
    for (const c of r.cases) {
      t[c.status] = (t[c.status] ?? 0) + 1;
      latest[c.id] = { id: c.id, status: c.status, why: c.why, runId: r.id, ...(c.planRunId ? { planRunId: c.planRunId } : {}), ...(c.agent ? { agent: c.agent } : {}) };
      // a case with no start state creates its own event in the browser, so each run of it is on a new one
      if (!/^Not run$/.test(c.status)) history.set(c.id, [...(history.get(c.id) ?? []), { status: c.status, runId: r.id, event: c.event ?? eventInWords(c.steps), ownEvent: !c.startedFrom, at: c.failedStep }]);
      if (c.bug) bugs.push({ caseId: c.id, title: c.bug.title, severity: (c.bug as any).severity, whatHappened: (c.bug as any).whatHappened, expected: (c.bug as any).expected, runId: r.id, event: (c.event ?? eventInWords(c.steps))?.label, repeat: { state: "once", words: "" } });
    }
    runs.push({ id: r.id, startedAt: r.startedAt, endedAt: r.endedAt, status: r.status, total: r.total, tally: t, report: `/api/sheets/report?run=${r.id}`, workbook: `/api/sheets/export?run=${r.id}` });
  }
  for (const v of Object.values(latest)) tally[v.status] = (tally[v.status] ?? 0) + 1;
  // the latest verdict of a case decides whether its bug still stands
  const standing = bugs.filter((b) => latest[b.caseId]?.runId === b.runId && latest[b.caseId]?.status === "Fail");
  for (const b of standing) b.repeat = repeatOf(history.get(b.caseId) ?? []);
  const flaky: Report["flaky"] = [];
  for (const [caseId, h] of history) {
    const last = h.at(-1);
    const failed = [...h].reverse().find((x) => x.status === "Fail");
    if (last?.status === "Pass" && failed && fresh(failed, last))
      flaky.push({ caseId, failedRun: failed.runId, passedRun: last.runId, why: `Failed in ${failed.runId}${failed.event ? ` on ${failed.event.label}` : ""}, then passed on a fresh event${last.event ? ` (${last.event.label})` : ""}. Not a bug unless it fails again.` });
  }
  const queued = sheet ? waitingFor(sheet) : 0;
  return { sheet, runs, tally, latest, bugs: standing, flaky, bugsLink: runs.length ? `#/bugs?run=${runs.map((r) => r.id).join(",")}` : null, queued };
}

/** a run saved before cases recorded their event: the publish step's own words name it ("published as Z2tna2dj") */
function eventInWords(steps: Array<{ detail?: string }>): Seen["event"] {
  const id = steps.map((x) => x.detail?.match(/\b(?:published as|project) ((?=[A-Za-z]*\d)[A-Za-z0-9]{6,12})\b/)?.[1]).filter((x): x is string => !!x).at(-1);
  return id ? { key: id, label: `project ${id}` } : undefined;
}
/** one run of a case; `at` is the plan step it failed at (a repeat counts only when it failed at the same one) */
export type Seen = { status: string; runId: string; event?: { key: string; label: string }; ownEvent: boolean; at?: string };
/** two runs were on different events: both events known and different, or the case makes its own each time */
function fresh(a: Seen, b: Seen): boolean {
  if (a.event && b.event) return a.event.key !== b.event.key;
  return a.ownEvent && b.ownEvent;
}
export function repeatOf(h: Seen[]): Repeat {
  const fails = h.filter((x) => x.status === "Fail");
  const last = fails.at(-1);
  if (!last || fails.length < 2) return { state: "once", words: "Failed once. Run it again on a fresh event before reporting it." };
  // the same way = at the same step: a case that failed at Publish, then at the first check, is two problems, not
  // one confirmed (20 Nov: SSR-001 read "confirmed" on exactly that)
  const sameWay = fails.slice(0, -1).filter((x) => !x.at || !last.at || x.at === last.at);
  if (!sameWay.length) return { state: "once", words: `Failed again on a fresh event, but at a different step (${fails.at(-2)?.at ?? "?"}, then ${last.at ?? "?"}): not the same problem. Run it again before reporting it.` };
  const other = sameWay.reverse().find((x) => fresh(x, last));
  if (other) return { state: "confirmed", words: `Failed the same way on a fresh event: ${other.event?.label ?? `the event of ${other.runId}`}, then ${last.event?.label ?? `the event of ${last.runId}`}.` };
  return { state: "same event", words: `Failed ${fails.length} times, but on the same event${last.event ? ` (${last.event.label})` : ""}; run it again on a fresh event.` };
}
