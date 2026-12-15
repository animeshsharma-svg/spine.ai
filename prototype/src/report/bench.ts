/**
 * Benchmark metrics (14 Dec 2026, docs/Prompt_Benchmark_Day_2026-12-13.md §1) — one strict funnel per bench run, read
 * from what the harness and the agents wrote; nothing here writes except saveMetrics/registerRound.
 *
 * A bench run lives in data/evidence/<run>/:
 *   bench/cases.json        the cases given (id, module, title, steps, expected, configs, checker verdict)
 *   bench/routes.json       spine's understanding of each case (layer, coverage full/partial/none, gaps, planned steps)
 *   bench/spine/<ID>.json   spine's own run of the case (spine_run_case result) + the settings the harness switched
 *   bench/costs.json        agent tokens / minutes per executor batch (written by the lead from the batch's usage)
 *   work/ledger.jsonl       every attempt (procol ledger_append; the harness adds spine-alone passes in the same shape)
 *   work/steps/<ID>.json    the agent's step trace
 * Rounds: agents/bench/rounds.json (R0 → Rn), each pointing at its run.
 *
 * Strict stages (a compiler's "full" is not a run):
 *   given → understood → routable (coverage full) → start state reached → ran to the end (every written step has a
 *   "saw") → verdict with proof (Pass / Fail / Observation with evidence)
 */
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const PROTO = join(here, "..", "..");
export const EVID = join(PROTO, "data", "evidence");
export const AGENTS = join(PROTO, "..", "agents");
export const ROUNDS = join(AGENTS, "bench", "rounds.json");
export const SPECS = join(AGENTS, "pw-regression", "tests");

export const benchDir = (run: string) => {
  if (!/^[a-z0-9][a-z0-9_-]{1,60}$/i.test(run)) throw new Error("run name: letters, digits, - and _ only");
  return join(EVID, run, "bench");
};
const readJson = (f: string, dflt: any = null) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return dflt; } };
const readJsonl = (f: string) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);

export interface BenchCase { id: string; module: string; title: string; priority?: string; steps: string[]; expected: string; configs?: string; checker?: { ready: boolean; reasons: string[] } }

/** "1. Log in\n2. Events …" → ["Log in", "Events …"] (numbered lines; a line without a number continues the one before) */
export function splitSteps(text: string): string[] {
  const out: string[] = [];
  for (const raw of String(text ?? "").split(/\n+|(?<=\.)\s+(?=\d+[.)]\s)/)) {
    const l = raw.trim();
    if (!l) continue;
    const m = l.match(/^(\d+)[.)]\s*(.*)$/);
    if (m) out.push(m[2].trim());
    else if (out.length) out[out.length - 1] += " " + l;
    else out.push(l);
  }
  return out;
}

const PROOF = new Set(["Pass", "Fail", "Observation"]);
const STUCK = new Set(["Couldn't Tell", "Blocked", "Not Run", "Error"]);
/** spine's plain "why" → a cause letter (A start state · B missing step/tool · C second person · D screen read · E setting · F environment · G tool bug · H judge doubt) */
export function causeOfSpine(why: string): string {
  const w = String(why ?? "").toLowerCase();
  if (/no step yet|no assertion|vocabulary|not understood|has no plan|cannot be compiled|unknown step/.test(w)) return "B";
  if (/start state|could not build|not found in the list|no event|nothing to open|state is not/.test(w)) return "A";
  if (/setting|configuration|config/.test(w)) return "E";
  if (/vendor|second person|another user|approver/.test(w)) return "C";
  if (/timeout|timed out|net::|network|front end|sign[- ]in|login|502|503|econn/.test(w)) return "F";
  if (/did not show|expected|not every one as written|partly/.test(w)) return "H";
  return "G";
}

export interface CaseRow {
  id: string; module: string; title: string; written: number; checker: "Ready" | "Needs fixing" | "-";
  understood: boolean; coverage: string; layer?: string; gaps: string[];
  spine?: { status: string; why?: string; steps: number; done: number; ms?: number; shots: string[]; settings: string[] };
  status: string; cause?: string; ranBy: "spine" | "agent" | "both" | "playwright" | "none";
  startReached: boolean; ranToEnd: boolean; proof: boolean; stepsOk: number; stepsTraced: number; minutes?: number;
  actual?: string; rfxPo?: string; evidence: string[]; spec?: { file: string; passing?: boolean; stable?: boolean; healed?: boolean };
  watcher?: string;
}

function specFor(id: string): string | undefined {
  if (!existsSync(SPECS)) return undefined;
  for (const d of readdirSync(SPECS, { withFileTypes: true })) {
    if (d.isDirectory()) { const f = join(SPECS, d.name, `${id}.spec.ts`); if (existsSync(f)) return f; }
    else if (d.name === `${id}.spec.ts`) return join(SPECS, d.name);
  }
  return undefined;
}

export function caseRows(run: string): CaseRow[] {
  const dir = benchDir(run);
  const cases: BenchCase[] = readJson(join(dir, "cases.json"), { cases: [] }).cases ?? [];
  const routes: Record<string, any> = readJson(join(dir, "routes.json"), {}) ?? {};
  const ledger = readJsonl(join(EVID, run, "work", "ledger.jsonl"));
  const latest = new Map<string, any>(); for (const e of ledger) latest.set(e.case_id, e);
  const specRuns: Record<string, any> = readJson(join(dir, "spec-results.json"), {}) ?? {};
  const audit: Record<string, string> = readJson(join(dir, "watcher-audit.json"), {})?.cases ?? {};
  return cases.map((c) => {
    const r = routes[c.id];
    const sp = readJson(join(dir, "spine", `${c.id}.json`));
    const spSteps: any[] = sp?.result?.steps ?? [];
    const spine = sp ? { status: String(sp.status ?? "unknown"), why: sp.why ? String(sp.why).slice(0, 300) : undefined, steps: spSteps.length, done: spSteps.filter((s) => s.outcome === "done" || s.outcome === "checked").length, ms: sp.result?.ms, shots: (sp.result?.shots ?? []).map((s: any) => s.file), settings: (sp.benchSettings ?? []).map((s: any) => `${s.key}: ${s.line}`) } : undefined;
    const led = latest.get(c.id);
    const stepFile = readJson(join(EVID, run, "work", "steps", `${c.id}.json`));
    const traced: any[] = led?.steps ?? stepFile?.steps ?? [];
    const written = c.steps.length;
    // 14 Dec (watcher): a spine "Pass" with a planned step not done is not a Pass of the written case
    const spineClean = !!spine && spine.status === "Pass" && r?.coverage === "full" && spine.steps > 0 && spine.done === spine.steps;
    const status = led?.status ?? (spine ? (spineClean ? "Pass (spine, unrecorded)" : "Not finished") : "Not reached");
    const ranBy = (led?.ran_by as CaseRow["ranBy"]) ?? (led ? "agent" : spine ? "spine" : "none");
    const evidence: string[] = [...(led?.evidence ?? []), ...(stepFile?.steps ?? []).map((s: any) => s.evidence).filter(Boolean), ...(ranBy === "spine" || ranBy === "both" ? spine?.shots ?? [] : [])];
    const withSaw = traced.filter((s) => String(s.saw ?? "").trim());
    // ran to the end: the agent traced every written step with a "saw"; or spine alone finished every planned step on a full route
    const ranToEnd = led && ranBy !== "spine" ? withSaw.length >= written && written > 0 : !!spine && r?.coverage === "full" && spine.steps > 0 && spine.done === spine.steps && /^(Pass|Fail)$/.test(spine.status);
    const st = String(status);
    const proof = PROOF.has(st) && evidence.length > 0 && (st !== "Pass" || ranToEnd);
    const cause = st === "Pass" ? undefined : led?.cause ?? (spine && spine.status !== "Pass" ? causeOfSpine(spine.why ?? "") : r && r.coverage !== "full" ? "B" : undefined);
    const startReached = !!led ? !(st === "Blocked" && /^A/.test(String(led.cause ?? ""))) && st !== "Not Run" : !!spine && !/start state|could not build|not found in the list/i.test(spine.why ?? "") && spine.done > 0;
    const sf = specFor(c.id);
    return {
      id: c.id, module: c.module, title: c.title, written, checker: c.checker ? (c.checker.ready ? "Ready" : "Needs fixing") : "-",
      // 14 Dec: understood = turned into steps by spine's planner OR traced step by step by the agent (AWD-008/020 were Passes the agent traced in full but "not understood")
      understood: (!!r && !r.error && (r.plannedSteps?.length ?? 0) > 0) || (!!led && traced.length > 0), coverage: r?.coverage ?? "-", layer: r?.layer, gaps: (r?.gaps ?? []).map(String),
      spine, status: st, cause, ranBy, startReached, ranToEnd: !!ranToEnd, proof,
      stepsOk: traced.filter((s) => s.ok).length, stepsTraced: traced.length, minutes: led?.minutes ?? (spine?.ms ? Math.round(spine.ms / 6000) / 10 : undefined),
      actual: led?.actual ? String(led.actual).slice(0, 400) : spine?.why, rfxPo: led?.rfx_po, evidence: [...new Set(evidence)].slice(0, 12),
      spec: sf ? { file: sf, passing: specRuns[c.id]?.passing, stable: specRuns[c.id]?.stable, healed: specRuns[c.id]?.healed } : undefined,
      watcher: audit[c.id],
    };
  });
}

export interface Metrics {
  run: string; at: string; given: number;
  funnel: Array<{ stage: string; n: number; pct: number }>; routable?: number; passedOutsideFunnel?: number;
  status: Record<string, number>; ranBy: Record<string, number>; checker: Record<string, number>;
  fidelityPct: number; minutesPerCase?: number; agentTokensPerCase?: number;
  causes: Array<{ cause: string; label: string; n: number }>; topGaps: Array<{ gap: string; n: number; cases: string[] }>;
  modules: Array<{ module: string; given: number; routable: number; ran: number; proof: number; passed: number; spineAlone: number; minPerCase?: number }>;
  automations: { specs: number; passing: number; stable: number; healed: number };
  watcher?: { checked: number; agreed: number; note?: string };
}
const CAUSE_LABEL: Record<string, string> = { A: "start state", B: "missing step / tool", C: "second person", D: "screen read", E: "setting / workflow", F: "environment", G: "tool bug", H: "judging doubt" };

export function computeMetrics(run: string): Metrics {
  const rows = caseRows(run);
  const n = rows.length || 1;
  const count = (f: (r: CaseRow) => boolean) => rows.filter(f).length;
  const stage = (s: string, k: number) => ({ stage: s, n: k, pct: Math.round((k / n) * 1000) / 10 });
  const tally = (f: (r: CaseRow) => string | undefined) => rows.reduce((m: Record<string, number>, r) => { const k = f(r); if (k) m[k] = (m[k] ?? 0) + 1; return m; }, {});
  const gapMap = new Map<string, { n: number; cases: string[] }>();
  for (const r of rows) {
    if (r.status === "Pass") continue;
    const gs = [...r.gaps, ...(r.spine && r.spine.status !== "Pass" && r.spine.why ? [r.spine.why.split(/[.:—]/)[0]] : [])];
    for (const g of gs.map((x) => x.replace(/\s+/g, " ").trim().slice(0, 140)).filter(Boolean)) {
      const e = gapMap.get(g) ?? { n: 0, cases: [] }; e.n++; e.cases.push(r.id); gapMap.set(g, e);
    }
  }
  const traced = rows.filter((r) => r.stepsTraced > 0 || (r.ranBy === "spine" && r.spine));
  const fidelity = traced.length ? traced.reduce((a, r) => a + (r.ranBy === "spine" ? (r.spine!.steps ? r.spine!.done / r.spine!.steps : 0) : r.written ? Math.min(1, r.stepsOk / r.written) : 0), 0) / traced.length : 0;
  const mins = rows.map((r) => r.minutes).filter((x): x is number => typeof x === "number");
  const costs = readJson(join(benchDir(run), "costs.json"), { batches: [] });
  const agentCases = rows.filter((r) => r.ranBy === "agent" || r.ranBy === "both").length;
  const agentTokens = (costs.batches ?? []).reduce((a: number, b: any) => a + Number(b.tokens ?? 0), 0);
  const modules = [...new Set(rows.map((r) => r.module))].map((m) => {
    const rs = rows.filter((r) => r.module === m);
    const mm = rs.map((r) => r.minutes).filter((x): x is number => typeof x === "number");
    return { module: m, given: rs.length, routable: rs.filter((r) => r.coverage === "full").length, ran: rs.filter((r) => r.ranToEnd).length, proof: rs.filter((r) => r.proof).length, passed: rs.filter((r) => r.status === "Pass").length, spineAlone: rs.filter((r) => r.ranBy === "spine" && r.status === "Pass").length, minPerCase: mm.length ? Math.round((mm.reduce((a, b) => a + b, 0) / mm.length) * 10) / 10 : undefined };
  });
  const audit = readJson(join(benchDir(run), "watcher-audit.json"));
  return {
    run, at: new Date().toISOString(), given: rows.length,
    funnel: [
      stage("given", rows.length),
      // 14 Dec: a STRICT funnel — each stage counts only cases that also passed every stage before it (before, "verdict
      // with proof" 79 > "ran to the end" 77: a Blocked with a quoted row had proof but never ran). "routable" is a
      // property of spine alone (the agent runs cases outside it), so it is a side measure, not a gate.
      stage("understood", count((r) => r.understood)),
      stage("start state reached", count((r) => r.understood && r.startReached)),
      stage("ran to the end (every written step seen)", count((r) => r.understood && r.startReached && r.ranToEnd)),
      stage("verdict with proof", count((r) => r.understood && r.startReached && r.ranToEnd && r.proof)),
      stage("passed", count((r) => r.understood && r.startReached && r.ranToEnd && r.proof && r.status === "Pass")),
    ],
    routable: count((r) => r.coverage === "full"),
    passedOutsideFunnel: count((r) => r.status === "Pass" && !(r.understood && r.startReached && r.ranToEnd && r.proof)),
    status: tally((r) => r.status), ranBy: tally((r) => r.ranBy), checker: tally((r) => r.checker),
    fidelityPct: Math.round(fidelity * 1000) / 10,
    minutesPerCase: mins.length ? Math.round((mins.reduce((a, b) => a + b, 0) / mins.length) * 10) / 10 : undefined,
    agentTokensPerCase: agentCases && agentTokens ? Math.round(agentTokens / agentCases) : undefined,
    causes: Object.entries(tally((r) => (STUCK.has(r.status) || /Not (reached|finished)/.test(r.status) ? r.cause ?? "?" : undefined))).map(([cause, k]) => ({ cause, label: CAUSE_LABEL[cause] ?? (cause === "?" ? "not reached yet" : cause), n: k })).sort((a, b) => b.n - a.n),
    topGaps: [...gapMap.entries()].map(([gap, v]) => ({ gap, n: v.n, cases: v.cases.slice(0, 12) })).sort((a, b) => b.n - a.n).slice(0, 20),
    modules,
    automations: { specs: count((r) => !!r.spec), passing: count((r) => !!r.spec?.passing), stable: count((r) => !!r.spec?.stable), healed: count((r) => !!r.spec?.healed) },
    watcher: audit ? { checked: Number(audit.checked ?? 0), agreed: Number(audit.agreed ?? 0), note: audit.note } : undefined,
  };
}

export function saveMetrics(run: string): Metrics {
  const m = computeMetrics(run);
  mkdirSync(benchDir(run), { recursive: true });
  writeFileSync(join(benchDir(run), "metrics.json"), JSON.stringify(m, null, 1));
  return m;
}

export interface Round { round: string; run: string; label: string; at: string; input: string; summary?: Record<string, number> }
export function rounds(): Round[] { return readJson(ROUNDS, { rounds: [] }).rounds ?? []; }
export function registerRound(r: Omit<Round, "at"> & { at?: string }): void {
  const all = rounds().filter((x) => !(x.round === r.round && x.run === r.run));
  all.push({ ...r, at: r.at ?? new Date().toISOString() });
  mkdirSync(dirname(ROUNDS), { recursive: true });
  writeFileSync(ROUNDS, JSON.stringify({ rounds: all }, null, 1));
}

/** Everything the Benchmark tab draws: every round with its funnel (live-computed), the latest run's detail. */
export function benchOverview(): { rounds: Array<Round & { metrics: Metrics | null }>; latest?: string } {
  const rs = rounds();
  const out = rs.map((r) => { let m: Metrics | null = null; try { m = existsSync(join(benchDir(r.run), "cases.json")) ? computeMetrics(r.run) : null; } catch { m = null; } return { ...r, metrics: m }; });
  return { rounds: out, latest: rs[rs.length - 1]?.run };
}

export function benchCase(run: string, id: string): (CaseRow & { route?: any; spineLines?: string[]; trace?: any; text?: BenchCase }) | null {
  const row = caseRows(run).find((r) => r.id === id);
  if (!row) return null;
  const dir = benchDir(run);
  const route = (readJson(join(dir, "routes.json"), {}) ?? {})[id];
  const sp = readJson(join(dir, "spine", `${id}.json`));
  const trace = readJson(join(EVID, run, "work", "steps", `${id}.json`));
  const text = (readJson(join(dir, "cases.json"), { cases: [] }).cases ?? []).find((c: BenchCase) => c.id === id);
  return { ...row, route, spineLines: sp?.lines?.slice(-30), trace, text };
}

/** A picture of a bench case — only inside the run's evidence folder or spine's own evidence folder (never elsewhere). */
export function benchFile(run: string, f: string): { file: string; type: string } | null {
  try { benchDir(run); } catch { return null; }
  const { resolve, extname } = require_path();
  const file = resolve(f.startsWith("/") ? f : join(EVID, run, f));
  const roots = [resolve(join(EVID, run)), resolve(join(PROTO, "..", "procol-ui-tests", "evidence"))];
  if (!roots.some((r) => file.startsWith(r + "/")) || !existsSync(file)) return null;
  const ext = extname(file).toLowerCase();
  const type = ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".gif" ? "image/gif" : ext === ".webm" ? "video/webm" : ext === ".zip" ? "application/zip" : "";
  return type ? { file, type } : null;
}
import * as nodePath from "node:path";
function require_path() { return nodePath; }
