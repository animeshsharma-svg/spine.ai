/**
 * FEATURE PACKS — API automations for one product feature, written as a flow of test cases in plain words.
 *
 * A pack is one feature (Stage-based tie ranking, In-Principle Approval), the company it is tested on, and its
 * cases in the order a tester would do them: build the event, bid, end bidding, read the ranks, start awarding…
 * Every case is an API automation: each step says in words what is sent and as whom, what came back, and the
 * checks on the reply (the same words the sheet report and the regression page show for any API case).
 *
 * The cases of one pack share what the earlier cases built (the event, its bids, the proposal), kept in the pack's
 * run state; a case that needs an event an earlier case could not build comes back "Not run" with that reason,
 * never "Fail". A refusal the case expects is a Pass; a server error (5xx) is always a bug.
 *
 * Packs are listed on the regression suite as the module "Feature packs" and run through the sheet runner like
 * every other case (sheetRunner.ts → runFeatureCase), so their results, report, workbook and bugs are the same.
 */
import type { SheetCase } from "../checks/sheetCases.js";
import type { SheetBug, SheetRunCase, SheetVerdict } from "../checks/sheetRunner.js";
import type { HumanApiStep } from "../checks/humanApi.js";
import { statusInWords } from "../checks/humanApi.js";
import { openClientContext } from "../executor.js";
import { redactSecrets } from "../checks/engine.js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const STATE_DIR = join(here, "..", "..", "data", "packs");

export type Stage = 0 | 1 | 2 | 3 | 4 | 5;

export interface Reply {
  status: number;
  ok: boolean;
  data: any;
  code?: string;
  message?: string;
  ms: number;
}

export interface PackCheck { text: string; ok: boolean | null; actual?: string }

/** A pack's run state: what earlier cases of the pack built, shared with the cases after them. */
export interface PackState {
  packId: string;
  startedAt: number;
  /** the events built so far, by the key the pack gives them ("tieTop", "ipaMain"…) */
  events: Record<string, any>;
  /** anything else a case leaves for the next (proposal ids, request ids, values read) */
  values: Record<string, any>;
  /** why an event could not be built, by key */
  failed: Record<string, string>;
}

export interface PackCtx {
  pack: FeaturePack;
  companyId: number;
  companyName: string;
  /** the buyer's API session (the company's named QA buyer) */
  api: any;
  client: any;
  state: PackState;
  line: (l: string) => void;
  /** one request as the buyer (or a vendor session), recorded as a step in words */
  call: (title: string, method: string, path: string, body?: unknown, opts?: { as?: string; api?: any; expect?: "accept" | "reject" | "any"; expectCode?: string; decisive?: boolean }) => Promise<Reply>;
  /** a step that is not a request (a wait, a read of several things), recorded in words */
  note: (title: string, what: string) => void;
  /** one check on what came back */
  check: (text: string, ok: boolean | null, actual?: string) => void;
  /** the event an earlier case built, or a "Not run" stop when it is missing */
  event: <T = any>(key: string) => T;
  steps: PackStepRec[];
}

export interface PackStepRec {
  n: number;
  title: string;
  who: string;
  call?: { method: string; path: string; body?: unknown };
  status?: number;
  code?: string;
  message?: string;
  ms: number;
  checks: PackCheck[];
  /** a step whose refusal / acceptance is the case's own point */
  decisive?: boolean;
  outcome: "done" | "failed" | "not reached";
}

export interface FeatureCase {
  id: string;
  title: string;
  /** where on the Draft → Publish → Bid → Evaluate → Award → PO flow it sits */
  stage: Stage;
  priority: "P0" | "P1" | "P2" | "P3";
  kind: "Positive" | "Negative" | "Edge";
  role?: string;
  preconditions: string;
  /** the steps in plain words, as a tester reads them */
  steps: string[];
  expected: string;
  /** what the case rests on: an event key an earlier case builds */
  needs?: string;
  /** set: the case is written for a person, not automated — why (the run marks it "Not run — for a person: …") */
  manual?: string;
  run: (ctx: PackCtx) => Promise<void>;
}

export interface FeaturePack {
  id: string;
  label: string;
  /** one sentence for the page */
  what: string;
  companyId: number;
  companyName: string;
  /** a second company some cases run on (the control company with the setting off) */
  alsoCompany?: { companyId: number; companyName: string };
  /** minutes a whole run takes, for the page's estimate */
  minutes: number;
  cases: FeatureCase[];
}

/** thrown by a case to stop with "Not run" (something it needs is missing) — never a failure of the product */
export class PackNotRun extends Error {
  constructor(message: string) { super(message); this.name = "PackNotRun"; }
}
/** thrown by a case when the product did not do what the case expects (a Fail, with the step that showed it) */
export class PackFail extends Error {
  constructor(message: string) { super(message); this.name = "PackFail"; }
}

const SHEET = "feature-pack";
export const isFeatureCase = (c: { sheet?: string }) => c.sheet === SHEET;

const packs = new Map<string, FeaturePack>();
export function registerPack(p: FeaturePack): void { packs.set(p.id, p); }
export function listPacks(): FeaturePack[] { return [...packs.values()]; }
export function packOfCase(caseId: string): { pack: FeaturePack; c: FeatureCase; index: number } | undefined {
  for (const pack of packs.values()) {
    const index = pack.cases.findIndex((c) => c.id.toUpperCase() === caseId.toUpperCase());
    if (index >= 0) return { pack, c: pack.cases[index], index };
  }
  return undefined;
}

/** The case in the sheet's 13 columns, as the suite and the runner take it. */
export function sheetRowOf(pack: FeaturePack, c: FeatureCase): SheetCase {
  const P: Record<string, string> = { P0: "Critical", P1: "High", P2: "Medium", P3: "Low" };
  return {
    id: c.id, sheet: SHEET, module: pack.id, scenario: pack.label, title: c.title, role: c.role ?? "Buyer", portal: "API",
    preconditions: c.preconditions, configs: "None", testData: "-", steps: c.steps, expected: c.expected, priority: P[c.priority], testType: c.kind, status: "Not Run", layer: "api",
  } as SheetCase;
}

// ── the run state, one per pack, kept while the pack's cases run one after another ───────────────────────────
const states = new Map<string, PackState>();
const STATE_TTL_MS = 4 * 60 * 60_000;
/** a dry run from a script keeps its own state file (SPINE_PACK_STATE_TAG), so it never shares one with the server's run of the same pack */
const stateFile = (packId: string) => join(STATE_DIR, `${packId}${process.env.SPINE_PACK_STATE_TAG ? `-${process.env.SPINE_PACK_STATE_TAG}` : ""}.json`);
/** the state is kept on disk after every case, so a run goes on after a server restart (sessions are not kept: they are opened again) */
function saveState(s: PackState): void {
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    const values = Object.fromEntries(Object.entries(s.values).filter(([k]) => !k.startsWith("vendorApi:")));
    writeFileSync(stateFile(s.packId), JSON.stringify({ ...s, values }, null, 1));
  } catch { /* the run goes on in memory */ }
}
function loadState(packId: string): PackState | undefined {
  try { if (existsSync(stateFile(packId))) return JSON.parse(readFileSync(stateFile(packId), "utf8")) as PackState; } catch { /* none */ }
  return undefined;
}
function stateFor(pack: FeaturePack, index: number): PackState {
  const have = states.get(pack.id) ?? (index > 0 ? loadState(pack.id) : undefined);
  // the first case of the pack starts a fresh state (a new run); an old state is dropped after 4 h
  if (!have || index === 0 || Date.now() - have.startedAt > STATE_TTL_MS) {
    const s: PackState = { packId: pack.id, startedAt: Date.now(), events: {}, values: {}, failed: {} };
    states.set(pack.id, s);
    saveState(s);
    return s;
  }
  states.set(pack.id, have);
  return have;
}
/** the pack's current run state (the regression page's live view reads the event ids from it) */
export function packState(packId: string): PackState | undefined { return states.get(packId) ?? loadState(packId); }

const clients = new Map<number, { client: any; at: number }>();
/** the buyer session of a company, kept across the pack's cases (re-opened after 50 minutes) */
export async function buyerClient(companyId: number): Promise<any> {
  const have = clients.get(companyId);
  if (have && Date.now() - have.at < 50 * 60_000) return have.client;
  if (have) await Promise.resolve(have.client.dispose?.()).catch(() => undefined);
  const client: any = await openClientContext(companyId);
  clients.set(companyId, { client, at: Date.now() });
  return client;
}

const SECRET_KEY = /otp|token|password|secret|authorization|cookie/i;
function redactBody(body: unknown): unknown {
  if (body === undefined || body === null) return body;
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.length > 8 ? [...v.slice(0, 8).map(walk), `… ${v.length - 8} more`] : v.map(walk);
    if (v && typeof v === "object") { const o: Record<string, unknown> = {}; for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[k] = SECRET_KEY.test(k) && x ? "<redacted>" : walk(x); return o; }
    return typeof v === "string" ? redactSecrets(v) ?? v : v;
  };
  try { return walk(JSON.parse(JSON.stringify(body))); } catch { return undefined; }
}

const ACT: Record<string, string> = { GET: "Read", POST: "Create / send", PUT: "Replace", PATCH: "Change", DELETE: "Delete" };
// an id segment (mixed case, digits, base64 marks) becomes <id>; a plain word of the path (proposal, trade) stays
const strip = (p: string) => p.replace(/\?.*$/, "").replace(/\/(?![a-z_]+(?=\/|$))[A-Za-z0-9+=]{6,}(?=\/|$)/g, "/<id>");

/** a step record → the words the report shows for any API step */
export function stepWords(s: PackStepRec): HumanApiStep {
  const who = s.who === "buyer" ? "the buyer" : s.who;
  const sent = s.call ? `${ACT[s.call.method] ?? s.call.method} — ${s.call.method} ${strip(s.call.path)} as ${who}${s.call.body ? " (with the details the step needs)" : ""}` : `${who} — no request (a wait, or a reading of several things)`;
  const failed = s.checks.some((c) => c.ok === false) || s.outcome === "failed";
  return {
    title: `Step ${s.n} — ${s.title}`,
    sent,
    cameBack: s.call ? statusInWords(s.status) : "—",
    appSaid: s.message ? `“${s.message}”${s.code ? ` (error code ${s.code})` : ""}` : undefined,
    checks: s.checks.map((c) => ({ text: c.text, ok: c.ok, actual: c.actual })),
    verdict: s.outcome === "not reached" ? "not run" : failed ? "failed" : s.checks.length ? "passed" : "done",
    serverError: !!s.status && s.status >= 500,
  };
}

/**
 * Run one feature-pack case: the pack's buyer session, the pack's run state, every request recorded in words, and
 * the verdict from the checks. Returns the sheet runner's own result shape, so the report and the bugs page take it.
 */
export async function runFeatureCase(row: SheetCase, line: (l: string) => void): Promise<SheetRunCase> {
  const t0 = Date.now();
  const base = (status: SheetVerdict, why: string): SheetRunCase => ({ id: row.id, title: row.title, module: row.module, layer: "api", priority: row.priority, status, why, steps: [], shots: [], ms: Date.now() - t0, case: row });
  const found = packOfCase(row.id);
  if (!found) return base("Not run", `No feature pack has a case ${row.id}.`);
  const { pack, c, index } = found;
  if (c.manual) return base("Not run", `For a person: ${c.manual}`);
  const state = stateFor(pack, index);
  const steps: PackStepRec[] = [];
  let n = 0;
  let current: PackStepRec | null = null;
  let decisive: PackStepRec | undefined;
  const companyId = pack.companyId;
  let client: any;
  try {
    client = await buyerClient(companyId);
  } catch (e) {
    return base("Not run", `Could not sign in to ${pack.companyName} as its QA buyer: ${redactSecrets((e as Error).message) ?? "sign-in failed"}.`);
  }
  const ctx: PackCtx = {
    pack, companyId, companyName: pack.companyName, api: client.ctx.buyerApi, client, state, line, steps,
    note: (title, what) => { current = { n: ++n, title, who: "the platform", ms: 0, checks: [], outcome: "done" }; steps.push(current); if (what) line(`  ${title}: ${what}`); },
    check: (text, ok, actual) => {
      if (!current) { current = { n: ++n, title: "Checks", who: "the platform", ms: 0, checks: [], outcome: "done" }; steps.push(current); }
      current.checks.push({ text, ok, actual });
      if (ok === false) current.outcome = "failed";
      line(`  ${ok === false ? "✗" : ok ? "✓" : "?"} ${text}${actual ? ` — ${actual}` : ""}`);
    },
    event: <T,>(key: string): T => {
      const ev = state.events[key];
      if (!ev) throw new PackNotRun(state.failed[key] ? `The event this case needs ("${key}") was not built: ${state.failed[key]}` : `The event this case needs ("${key}") was not built by an earlier case of this run — run the pack from its first case.`);
      return ev as T;
    },
    call: async (title, method, path, body, opts = {}) => {
      const who = opts.as ?? "buyer";
      const api = opts.api ?? client.ctx.buyerApi;
      const rec: PackStepRec = { n: ++n, title, who, call: { method, path, body: redactBody(body) }, ms: 0, checks: [], outcome: "done", decisive: opts.decisive };
      steps.push(rec);
      current = rec;
      const t = Date.now();
      let r: Reply = { status: 0, ok: false, data: null, ms: 0 };
      for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) { line("  … no answer came back (the network); trying once more in 5 s"); await new Promise((res) => setTimeout(res, 5000)); }
      try {
        const x: any = await Promise.race([
          api.attempt(method, path, body === undefined ? {} : { body }),
          new Promise((res) => setTimeout(() => res({ status: 0, ok: false, data: null, errorMessage: "no reply within 90 s" }), 90_000)),
        ]);
        r = { status: typeof x?.status === "number" ? x.status : 0, ok: !!x?.ok, data: x?.data, code: x?.errorCode !== undefined && x?.errorCode !== null ? String(x.errorCode) : undefined, message: redactSecrets(x?.errorMessage) ?? undefined, ms: Date.now() - t };
      } catch (e) {
        r = { status: 0, ok: false, data: null, message: redactSecrets(e instanceof Error ? e.message : String(e)) ?? "request failed", ms: Date.now() - t };
      }
      if (r.status !== 0) break;
      }
      rec.status = r.status; rec.code = r.code; rec.message = r.message; rec.ms = r.ms;
      if (opts.decisive) decisive = rec;
      line(`  ${method} ${strip(path)} as ${who} → ${statusInWords(r.status)}${r.message ? ` “${r.message}”` : ""}`);
      const expect = opts.expect ?? "accept";
      if (expect === "accept") rec.checks.push({ text: "the app accepts it", ok: r.ok, actual: r.ok ? undefined : `it answered ${statusInWords(r.status)}${r.message ? `: “${r.message}”` : ""}` });
      else if (expect === "reject") {
        const refused = !r.ok && r.status > 0 && r.status < 500;
        const codeOk = opts.expectCode ? r.code === opts.expectCode : true;
        rec.checks.push({ text: opts.expectCode ? `the app refuses it with error code ${opts.expectCode}` : "the app refuses it", ok: refused && codeOk, actual: refused ? (codeOk ? undefined : `it was refused with code ${r.code ?? "none"}: “${r.message ?? ""}”`) : r.ok ? "the app ACCEPTED it" : `it answered ${statusInWords(r.status)}` });
      }
      if (r.status >= 500) rec.checks.push({ text: "the app answers without a server error", ok: false, actual: statusInWords(r.status) });
      if (rec.checks.some((k) => k.ok === false)) rec.outcome = "failed";
      return r;
    },
  };

  line(`Feature pack “${pack.label}” on ${pack.companyName} — case ${index + 1} of ${pack.cases.length}.`);
  let status: SheetVerdict = "Pass";
  let why = "";
  try {
    await c.run(ctx);
  } catch (e) {
    if (e instanceof PackNotRun) { status = "Not run"; why = e.message; }
    else if (e instanceof PackFail) { status = "Fail"; why = e.message; if (current) { (current as PackStepRec).outcome = "failed"; } }
    else { status = "Couldn't tell"; why = `The automation broke before it could finish: ${redactSecrets((e as Error).message) ?? "unknown error"}.`; }
  }
  const failed = steps.flatMap((s) => s.checks.filter((k) => k.ok === false).map((k) => `${s.title}: ${k.text}${k.actual ? ` — ${k.actual}` : ""}`));
  const serverErrors = steps.filter((s) => !!s.status && s.status >= 500);
  const unanswered = steps.filter((s) => s.call && s.status === 0);
  if (status === "Pass" && (failed.length || serverErrors.length)) status = "Fail";
  // a request that never reached the app says nothing about the product
  if (status === "Fail" && unanswered.length && !serverErrors.length) { status = "Couldn't tell"; why = `No answer came back for ${unanswered.map((s) => `${s.call?.method} ${strip(s.call?.path ?? "")}`).join(", ")} (${unanswered[0].message ?? "the network"}) — the case could not be judged; run it again.`; }
  if (status === "Pass") {
    const nChecks = steps.reduce((m, s) => m + s.checks.length, 0);
    why = `Every request answered as the case expects, and every check held (${nChecks} check${nChecks === 1 ? "" : "s"} on ${steps.length} step${steps.length === 1 ? "" : "s"}).`;
  } else if (status === "Fail") {
    why = `${why ? `${why} ` : ""}${failed.length ? `${failed.length} check${failed.length === 1 ? "" : "s"} did not hold: ${failed.join("; ")}.` : ""}${serverErrors.length ? ` The app answered with a server error on ${serverErrors.map((s) => `${s.call?.method} ${strip(s.call?.path ?? "")}`).join(", ")}.` : ""}`.trim();
  }
  saveState(state);
  const words = steps.map(stepWords);
  const r = base(status, why);
  r.api = { summary: why, steps: words };
  r.steps = words.map((s, i) => ({ n: i + 1, words: `${s.title.replace(/^Step \d+ — /, "")} — ${s.sent}`, outcome: s.verdict === "failed" ? "failed" : s.verdict === "not run" ? "not reached" : s.checks.length ? "checked" : "done", detail: `Came back: ${s.cameBack}${s.appSaid ? ` ${s.appSaid}` : ""}${s.checks.length ? ` · ${s.checks.map((k) => `${k.ok === false ? "✗" : k.ok ? "✓" : "?"} ${k.text}${k.actual ? ` (${k.actual})` : ""}`).join("; ")}` : ""}` }));
  const ev = c.needs ? state.events[c.needs] : undefined;
  if (ev?.ref) r.event = { key: String(ev.eventGroupUuid ?? ev.ref), label: `${ev.ref} “${ev.title ?? ""}”` };
  if (status === "Fail") {
    const where = decisive ?? [...steps].reverse().find((s) => s.outcome === "failed");
    const bug: SheetBug = {
      title: `${c.title} — ${serverErrors.length ? "the app answered with a server error" : "the app did not do what the feature says"}`,
      severity: serverErrors.length ? "Critical" : c.priority === "P0" ? "Critical" : c.priority === "P1" ? "High" : c.priority === "P2" ? "Medium" : "Low",
      whatHappened: why,
      expected: c.expected,
      where: where?.call ? `${where.call.method} ${strip(where.call.path)}` : undefined,
      appSaid: where?.message,
      shots: [],
    };
    r.bug = bug;
  }
  r.ms = Date.now() - t0;
  return r;
}
