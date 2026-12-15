/**
 * Agent runs — what the execution agents (lead + procol-executor + procol-watcher, started in the terminal) did,
 * read from their run logs so spine can show it and the team page can be fed from it.
 *
 * A run is a folder data/evidence/<run>/work/ made by the procol MCP server's run_start (it holds baseline.json):
 *   ledger.jsonl   one line per attempt at one case (ledger_append): case_id, status, actual, rfx_po, cause, evidence…
 *   calls.jsonl    every write request the tools sent       scripts.jsonl  every allow-listed script the tools ran
 *   plan.md / chains.md / batch-*.md                         the lead's plan, the start-state chains, the batch briefs
 *   run.json       the lead's own notes on the run (written by the lead after every batch):
 *                  { title, feature, ticket, company, environment, sheet, status: running|paused|done, planned,
 *                    summary, bugs: [{id, bug, priority, state, checked, isNew, note}], waiting: [{what, cases, who}] }
 * The agents' fix log is agents/IMPROVEMENTS.md (a markdown table); runs done before the agent team existed are in
 * agents/team-page/history.json (hand-kept totals). None of this is committed: it names clients and records.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const PROTO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const EVIDENCE_DIR = join(PROTO, "data/evidence");
export const AGENTS_HOME = process.env.SPINE_AGENTS_HOME ?? join(PROTO, "..", "agents");

/** The statuses a case can end with, in the order they are shown. */
export const STATUSES = ["Pass", "Fail", "Observation", "Couldn't Tell", "Blocked", "Not Run"] as const;

/** Why a case did not pass or did not run — the watcher's cause letters, in a tester's words. */
export const CAUSES: Record<string, string> = {
  A: "the starting record could not be made",
  B: "a step or tool is still missing",
  C: "needs a second person",
  D: "the screen could not be read",
  E: "needs a setting or an approval workflow",
  F: "the site was slow, down, or needed a sign-in",
  G: "our own tool broke",
  H: "result unclear — needs a second look",
};

const LIVE_MS = 20 * 60_000;
const SAFE_RUN = /^[a-z0-9][a-z0-9_-]{1,60}$/i;

function readJson<T = any>(file: string): T | null {
  try { return JSON.parse(readFileSync(file, "utf8")) as T; } catch { return null; }
}
function readLines(file: string): any[] {
  if (!existsSync(file)) return [];
  const out: any[] = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* a half-written line while the tool writes */ }
  }
  return out;
}
function mtime(file: string): number { try { return statSync(file).mtimeMs; } catch { return 0; } }
const https = (u: unknown) => (typeof u === "string" && /^https:\/\//.test(u) ? u : "");

/** "Couldn't tell", "couldnt tell", "PASS" … → the shown status. */
export function normStatus(s: unknown): string {
  const t = String(s ?? "").trim().toLowerCase().replace(/[’']/g, "");
  if (!t) return "Not Run";
  if (t.startsWith("pass")) return "Pass";
  if (t.startsWith("fail")) return "Fail";
  if (t.startsWith("obs")) return "Observation";
  if (t.startsWith("couldnt") || t === "ct") return "Couldn't Tell";
  if (t.startsWith("block")) return "Blocked";
  if (t.startsWith("error")) return "Not Run";
  return "Not Run";
}

function isAgentRun(name: string): boolean {
  if (!SAFE_RUN.test(name) || /^smoke/i.test(name)) return false;
  const b = readJson<any>(join(EVIDENCE_DIR, name, "work", "baseline.json"));
  return !!b && typeof b === "object" && "maxEventGroup" in b;
}

export function agentRunNames(): string[] {
  if (!existsSync(EVIDENCE_DIR)) return [];
  return readdirSync(EVIDENCE_DIR).filter((n) => { try { return statSync(join(EVIDENCE_DIR, n)).isDirectory() && isAgentRun(n); } catch { return false; } });
}

export interface RunSummary {
  run: string; title: string; feature: string; ticket: string; company: string; environment: string; sheet: string;
  status: "Running" | "Paused" | "Done"; started: string; updated: string; planned: number; inLog: number;
  counts: Record<string, number>; casesRun: number; notYet: number; summary: string;
  bugs: { total: number; isNew: number; fixed: number; stillFail: number }; waiting: number; who: string;
}

function runFiles(run: string) {
  const w = join(EVIDENCE_DIR, run, "work");
  return { w, baseline: join(w, "baseline.json"), ledger: join(w, "ledger.jsonl"), calls: join(w, "calls.jsonl"), scripts: join(w, "scripts.jsonl"), info: join(w, "run.json"), plan: join(w, "plan.md"), chains: join(w, "chains.md") };
}

/** Latest attempt per case, in the order the cases were first tried. */
function latestPerCase(ledger: any[]): Map<string, any> {
  const m = new Map<string, any>();
  for (const e of ledger) {
    const id = String(e.case_id ?? "").trim();
    if (!id) continue;
    const prev = m.get(id);
    m.set(id, { ...e, attempts: (prev?.attempts ?? 0) + 1, firstAt: prev?.firstAt ?? e.at });
  }
  return m;
}

function bugStateKind(state: unknown): "fixed" | "still" | "new" | "other" {
  const s = String(state ?? "").toLowerCase();
  if (/^fixed/.test(s)) return "fixed";
  if (/still|fail|open|partly/.test(s)) return "still";
  if (/^new/.test(s)) return "new";
  return "other";
}

export function summarizeRun(run: string): RunSummary | null {
  if (!isAgentRun(run)) return null;
  const f = runFiles(run);
  const base = readJson<any>(f.baseline) ?? {};
  const info = readJson<any>(f.info) ?? {};
  const ledger = readLines(f.ledger);
  const latest = latestPerCase(ledger);
  const counts: Record<string, number> = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const e of latest.values()) counts[normStatus(e.status)]++;
  const planned = Math.max(Number(info.planned) || 0, latest.size);
  const notYet = planned - latest.size;
  counts["Not Run"] += notYet;
  const touched = Math.max(mtime(f.ledger), mtime(f.calls), mtime(f.scripts), mtime(f.info));
  const declared = String(info.status ?? "").toLowerCase();
  const status: RunSummary["status"] = declared === "done" ? "Done" : declared === "paused" ? "Paused" : Date.now() - touched < LIVE_MS || declared === "running" ? "Running" : "Paused";
  const bugs = Array.isArray(info.bugs) ? info.bugs : [];
  return {
    run,
    title: String(info.title ?? run),
    feature: String(info.feature ?? info.title ?? run),
    ticket: String(info.ticket ?? ""),
    company: String(info.company ?? (base.company_id ? `company ${base.company_id}` : "")),
    environment: String(info.environment ?? ""),
    sheet: https(info.sheet),
    status,
    started: String(base.at ?? ""),
    updated: touched ? new Date(touched).toISOString() : "",
    planned,
    inLog: latest.size,
    counts,
    casesRun: planned - counts["Not Run"],
    notYet,
    summary: String(info.summary ?? ""),
    bugs: {
      total: bugs.length,
      isNew: bugs.filter((b: any) => b.isNew === true || bugStateKind(b.state) === "new").length,
      fixed: bugs.filter((b: any) => bugStateKind(b.state) === "fixed" && String(b.checked ?? "").length > 0 && b.fixedHere !== false).length,
      stillFail: bugs.filter((b: any) => bugStateKind(b.state) === "still").length,
    },
    waiting: Array.isArray(info.waiting) ? info.waiting.length : 0,
    who: "Agent team",
  };
}

export function listAgentRuns(): RunSummary[] {
  return agentRunNames().map(summarizeRun).filter((x): x is RunSummary => !!x).sort((a, b) => (b.started > a.started ? 1 : -1));
}

/** The agents' fix log (agents/IMPROVEMENTS.md table rows). */
export function improvements(): Array<{ date: string; run: string; whatFailed: string; fix: string; beforeAfter: string }> {
  const file = join(AGENTS_HOME, "IMPROVEMENTS.md");
  if (!existsSync(file)) return [];
  const rows: any[] = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!/^\|/.test(line) || /^\|\s*-/.test(line) || /^\|\s*Date\s*\|/i.test(line)) continue;
    const c = line.split("|").slice(1, -1).map((x) => x.trim());
    if (c.length < 5) continue;
    rows.push({ date: c[0], run: c[1], whatFailed: c[2], fix: c[3], beforeAfter: c[4] });
  }
  return rows;
}

/** Runs done before the agent team (hand-kept totals). */
export function historyRuns(): any[] {
  const h = readJson<any>(join(AGENTS_HOME, "team-page", "history.json"));
  return Array.isArray(h?.runs) ? h.runs : [];
}

/** The team page's address (agents/team-page/config.json → url), shown as a link in spine. */
export function teamPageUrl(): string {
  return https(readJson<any>(join(AGENTS_HOME, "team-page", "config.json"))?.url);
}

/** Everything spine shows for one run. */
export function agentRunDetail(run: string) {
  const sum = summarizeRun(run);
  if (!sum) return null;
  const f = runFiles(run);
  const info = readJson<any>(f.info) ?? {};
  const ledger = readLines(f.ledger);
  const runRoot = join(EVIDENCE_DIR, run);
  const shot = (p: unknown) => {
    const abs = resolve(String(p ?? ""));
    if (!abs.startsWith(runRoot + sep) || !/\.(png|jpe?g|webp)$/i.test(abs) || !existsSync(abs)) return null;
    return relative(runRoot, abs);
  };
  const cases = [...latestPerCase(ledger).values()].map((e) => ({
    id: String(e.case_id),
    status: normStatus(e.status),
    actual: String(e.actual ?? ""),
    rfxPo: String(e.rfx_po ?? ""),
    remarks: String(e.remarks ?? ""),
    cause: e.cause ? String(e.cause).trim().slice(0, 1).toUpperCase() : "",
    why: e.cause ? CAUSES[String(e.cause).trim().slice(0, 1).toUpperCase()] ?? String(e.cause) : "",
    agent: String(e.agent ?? ""),
    chain: String(e.chain ?? ""),
    minutes: Number(e.minutes) || 0,
    attempts: e.attempts,
    sheetWritten: e.sheet_written === true,
    at: String(e.at ?? ""),
    shots: (Array.isArray(e.evidence) ? e.evidence : []).map(shot).filter(Boolean),
  }));
  const causes: Record<string, number> = {};
  for (const c of cases) if (c.cause && c.status !== "Pass") causes[c.cause] = (causes[c.cause] ?? 0) + 1;
  const text = (p: string, max = 60_000) => (existsSync(p) ? readFileSync(p, "utf8").slice(0, max) : "");
  const fixes = improvements().filter((r) => r.run === run || run.startsWith(r.run) || r.run === "agents");
  return {
    ...sum,
    cases,
    causes: Object.entries(causes).map(([k, n]) => ({ cause: k, why: CAUSES[k] ?? k, cases: n })),
    bugs: (Array.isArray(info.bugs) ? info.bugs : []).map((b: any) => ({ id: String(b.id ?? ""), bug: String(b.bug ?? b.title ?? ""), priority: String(b.priority ?? ""), state: String(b.state ?? ""), checked: String(b.checked ?? ""), note: String(b.note ?? "") })),
    waiting: (Array.isArray(info.waiting) ? info.waiting : []).map((w: any) => ({ what: String(w.what ?? ""), cases: String(w.cases ?? ""), who: String(w.who ?? "") })),
    writes: readLines(f.calls).length,
    scripts: readLines(f.scripts).length,
    plan: text(f.plan),
    chains: text(f.chains),
    fixes,
  };
}

/** A screenshot of one run, by its path inside the run's folder (never outside it). */
export function agentRunShot(run: string, rel: string): { file: string; type: string } | null {
  if (!isAgentRun(run)) return null;
  const root = join(EVIDENCE_DIR, run);
  const abs = resolve(root, rel);
  if (!abs.startsWith(root + sep) || !existsSync(abs)) return null;
  const ext = abs.split(".").pop()!.toLowerCase();
  const type = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : /jpe?g/.test(ext) ? "image/jpeg" : "";
  return type ? { file: abs, type } : null;
}

/**
 * The four tables the team page draws — text only (no screenshots, no tokens, no people's contact details).
 *   runs     one row per run (agent runs + earlier runs)       bugs     the agent runs' bugs (from run.json)
 *   waiting  what waits on a person                             fixes    how the agents were improved
 */
export function teamTables() {
  const day = (iso: string) => (iso ? iso.slice(0, 10) : "");
  const runs: any[] = [];
  const bugs: any[] = [];
  const waiting: any[] = [];
  for (const s of listAgentRuns()) {
    const d = agentRunDetail(s.run)!;
    runs.push({
      run: s.run, feature: s.feature, ticket: s.ticket, company: s.company, who: s.who, status: s.status,
      started: day(s.started), updated: s.updated, planned: s.planned, cases_run: s.casesRun,
      pass: s.counts.Pass, fail: s.counts.Fail, observation: s.counts.Observation, couldnt_tell: s.counts["Couldn't Tell"],
      blocked: s.counts.Blocked, not_run: s.counts["Not Run"], bugs_new: s.bugs.isNew, bugs_retested: s.bugs.total - s.bugs.isNew,
      bugs_fixed: s.bugs.fixed, waiting: s.waiting, sheet: s.sheet, summary: s.summary,
    });
    for (const b of d.bugs) bugs.push({ key: `${s.run}:${b.id}`, run: s.run, feature: s.feature, id: b.id, bug: b.bug, priority: b.priority, state: b.state, checked: b.checked, note: b.note });
    d.waiting.forEach((w: { what: string; cases: string; who: string }, i: number) => waiting.push({ key: `${s.run}:${i + 1}`, run: s.run, feature: s.feature, what: w.what, cases: w.cases, who: w.who }));
  }
  for (const h of historyRuns()) {
    runs.push({
      run: String(h.run), feature: String(h.feature ?? ""), ticket: String(h.ticket ?? ""), company: String(h.company ?? ""),
      who: String(h.who ?? "Claude, before the agent team"), status: "Done", started: String(h.started ?? ""), updated: String(h.ended ?? h.started ?? ""),
      planned: Number(h.planned) || 0, cases_run: (Number(h.planned) || 0) - (Number(h.not_run) || 0),
      pass: Number(h.pass) || 0, fail: Number(h.fail) || 0, observation: Number(h.observation) || 0, couldnt_tell: Number(h.couldnt_tell) || 0,
      blocked: Number(h.blocked) || 0, not_run: Number(h.not_run) || 0, bugs_new: Number(h.bugs_new) || 0, bugs_retested: Number(h.bugs_retested) || 0,
      bugs_fixed: Number(h.bugs_fixed) || 0, waiting: 0, sheet: https(h.sheet), summary: String(h.summary ?? ""),
    });
  }
  runs.sort((a, b) => (b.started > a.started ? 1 : b.started < a.started ? -1 : 0));
  const fixes = improvements().map((r, i) => ({ key: String(i + 1), date: r.date, run: r.run, what_failed: r.whatFailed.replace(/`/g, ""), fix: r.fix.replace(/`/g, ""), before_after: r.beforeAfter }));
  return { runs, bugs, waiting, fixes };
}
