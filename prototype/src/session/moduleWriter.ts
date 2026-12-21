/**
 * THE CASE WRITER, MODULE BY MODULE — the way the team writes a test-case sheet by hand.
 *
 * The team's own sheets (In-Principle Approval 194 cases, Serial bidding 121, Tie ranking 132, Template validations 136,
 * PO Amendment 431 …) share one shape, and spine now writes in it:
 *   · numbered modules in the order a person meets them, from "0. Set-up" to the screens around the feature;
 *   · inside a module, short scenario tags and one small check per case, negative cases first;
 *   · 14 columns: Test Case ID (PREFIX-MOD-001), Module, Scenario, Test Case Title, User Role, Portal, Pre-conditions,
 *     Configs Needed, Test Data, Test Steps (one action a line, the screen's own labels in quotes), Expected Result
 *     (what the screen shows), Priority (Critical / High / Medium / Low), Test Type (Positive / Negative / Edge), Status;
 *   · ONE worked example (the event, the vendors, the line items, the prices, the people) reused by every case.
 *
 * How it works:
 *   1. OUTLINE   — from the reading of the document, the document itself, the product knowledge that fits (src/rag) and
 *                  the module lists of the team's closest sheets: the modules, the scenarios of each (one line each), the
 *                  worked example, and what the document leaves open that changes the cases.
 *   2. ASK       — the open points, one at a time, in plain words, each just before the module it concerns ("as we move
 *                  on"). A point a tester already answered in an earlier session is looked up instead of asked. Every
 *                  answer is kept (data/learned/product-answers.json) and binds every case after it.
 *   3. WRITE     — each module in batches: its scenarios, the document's own sentences about it (the document is
 *                  searched part by part), the product knowledge about it, and three of the team's cases closest to it
 *                  as examples of depth and voice.
 *
 * Nothing here runs anything; the cases go to the session's sheet like every other generated case.
 */
import { configsText, namedConfigs } from "./configNames.js";
import { settleExpected } from "./silentResult.js";
import { dropSignIn, forPerson, knownWords, needsAnotherPerson, peopleText, screensText, unquoteUnknown } from "./wordsOnScreen.js";
import { knowledgeFor, knowledgeText } from "./skill.js";
import { addVariants } from "./variants.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chat } from "../ai/llm.js";
import { houseExamples, prdIndex, productBrief, productSearch, rememberAnswer, warmKnowledge, type HouseCase } from "../rag/productRag.js";
import { lessonsFor, lessonsText } from "../learn/bugLessons.js";
import { formsText } from "../checks/companyForms.js";
import { requiredAgainstCodeText } from "../rag/prdRequired.js";
import { answerQuestion, bankMatch, modulesOf, openQuestionsFor, type BankQuestion } from "../rag/productFacts.js";
import { addSheetCases, sheetCases } from "../checks/sheetCases.js";
import { askAndWait, onAnswer } from "./questions.js";
import { method } from "./skill.js";
import { updateSession, type Session } from "./store.js";
import type { Understanding } from "./understanding.js";
import type { Depth, GenEvent } from "./generation.js";
import { waitMs } from "../checks/unattended.js";

/** cases a sheet gets at each depth — the team's own sheets run 120–430 for one feature */
/** The settings (from the Where step) whose server check refuses something this feature does — matched on their
 *  names, feature and messages sharing at least two real words with the feature's own words. */
const REFUSAL_STOP = new Set("the and for are not but can add any all allow allowed enabled enable setting settings show shown with from this that have will when only more than please your into what which their there been after before same other use used".split(" "));
export function refusalsText(list: Array<{ name: string; feature: string; now: "on" | "off"; flag?: boolean; known?: boolean; refusesWhen: Partial<Record<"on" | "off", string[]>> }> | undefined, text: string): string {
  if (!list?.length) return "";
  const words = (x: string) => new Set((x.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !REFUSAL_STOP.has(w)).map((w) => w.replace(/(ing|ed|s)$/, "")));
  const t = words(text);
  const pick = list.filter((r) => { let n = 0; for (const w of words(`${r.name} ${r.feature} ${Object.values(r.refusesWhen).flat().join(" ")}`)) if (t.has(w)) n++; return n >= 2; }).slice(0, 8);
  return pick.map((r) => (["on", "off"] as const).filter((w) => r.refusesWhen[w]?.length).map((w) =>
    r.flag === false
      ? `- ${r.name}: refuses ${w === "on" ? "when it is set" : "when it is not set"} with "${r.refusesWhen[w]!.slice(0, 2).join('" / "')}" — it is ${r.now === "on" ? "set" : "not set"} ${r.known === false ? "by Procol's default (this company or its template may differ)" : "here"}, so ${r.now === w ? "this can be met now" : `a case needs "${r.name}" ${w === "on" ? "set to a value" : "cleared"} under Configs Needed`}.`
      : `- ${r.name}: refuses when it is ${w.toUpperCase()} with "${r.refusesWhen[w]!.slice(0, 2).join('" / "')}" — it is ${r.now.toUpperCase()} ${r.known === false ? "by Procol's default (this company or its template may differ)" : "here"}, so ${r.now === w ? "this can be met now" : `a case needs "${r.name} = ${w === "on" ? "On" : "Off"}" under Configs Needed`}.`).join("\n")).join("\n");
}

/** What Procol's code makes a person fill in (knowledge/product/required-fields.json, scripts/required_checks.py) —
 *  the entries whose screen, field and message share at least two real words with the feature, best first. */
type RequiredEntry = { side: "screen" | "server" | "gate" | "limit" | "email" | "permission" | "status"; module: string; where: string; field: string; message: string; when?: string; rule?: string; kind?: string };
let REQUIRED: RequiredEntry[] | null = null;
function requiredList(): RequiredEntry[] {
  if (REQUIRED) return REQUIRED;
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "knowledge", "product");
  try { REQUIRED = JSON.parse(readFileSync(join(dir, "required-fields.json"), "utf8")); } catch { REQUIRED = []; }
  // what a screen greys out until something is done (scripts/greyed_out.py) — a gate a Positive case must meet first
  try {
    for (const g of JSON.parse(readFileSync(join(dir, "greyed-out.json"), "utf8")) as Array<{ where: string; label: string; while: string; says?: string }>)
      REQUIRED!.push({ side: "gate", module: "", where: g.where, field: g.label, message: g.says ?? "", when: g.while });
  } catch { /* no gates file: mandatory fields only */ }
  // what the code limits on what a person types (scripts/input_limits.py) — decimals, negatives, zero, too long, more than allowed
  try {
    for (const l of JSON.parse(readFileSync(join(dir, "input-limits.json"), "utf8")) as RequiredEntry[]) REQUIRED!.push(l);
  } catch { /* no limits file */ }
  // what the code says when something is done twice (knowledge/product/repeat-refusals.json, scripts/repeat_refusals.py)
  // is NOT given here: matched by words it put another record's "already exists" on most double-click batches
  // (checked on the metric sessions' batches) — it waits for meaning search after the metric.
  // which emails the server sends, to whom, with what subject (scripts/emails.py)
  try {
    for (const e of JSON.parse(readFileSync(join(dir, "emails.json"), "utf8")) as Array<{ purpose: string; to: string; subject: string; fromTemplate: boolean; module: string; callers: Array<{ by: string; when: string }> }>)
      REQUIRED!.push({ side: "email", module: e.module, where: "email", field: e.purpose, message: e.subject, rule: e.to + (e.fromTemplate ? " (or the company's communication template)" : ""),
        when: e.callers[0] ? `${e.callers[0].by}${e.callers[0].when ? ` when ${e.callers[0].when}` : ""}` : "" });
  } catch { /* no emails file */ }
  // who may do what (scripts/permissions.py) — the server's policies; a refusal answers "You are not authorized …" (455)
  try {
    const p = JSON.parse(readFileSync(join(dir, "permissions.json"), "utf8")) as { refused: string; rules: Array<{ record: string; action: string; who: string[]; settings: string[]; module: string }> };
    for (const r of p.rules) if (r.who.length && !(r.who.length === 1 && r.who[0] === "anyone in the company"))
      REQUIRED!.push({ side: "permission", module: r.module, where: r.record, field: r.action, message: p.refused, rule: r.who.join("; ") + (r.settings.length ? ` (settings read: ${r.settings.join(", ")})` : "") });
  } catch { /* no permissions file */ }
  // the statuses a record moves through and what the screen calls them (scripts/statuses.py)
  try {
    for (const r of JSON.parse(readFileSync(join(dir, "statuses.json"), "utf8")) as Array<{ record: string; column: string; values: string[]; shown: Record<string, string[]>; setBy: Record<string, Array<{ by: string; when: string }>>; module: string }>)
      REQUIRED!.push({ side: "status", module: r.module, where: r.record, field: r.column.replace(/_/g, " "), message: "",
        rule: r.values.filter((v) => !/^(in_active|inactive|active|deleted|hidden|disabled)$/.test(v)).slice(0, 12).map((v) => `${v.replace(/_/g, " ")}${r.shown[v]?.length ? ` (shown "${r.shown[v][0]}")` : ""}${r.setBy[v]?.length ? ` — set by ${r.setBy[v][0].by}` : ""}`).join("; ") });
  } catch { /* no statuses file */ }
  return REQUIRED!;
}
const REQ_GENERIC = /^(screen|shar|part|requir|mandatory|field|valid|enter|select|fill|least|one|atleast|detail|creation|new|buyer|name|must|send|try|again|error|something|went|wrong|click|button|data|value|item|list|page)$/;
const reqWords = (x: string) => new Set((x.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !REFUSAL_STOP.has(w))
  .map((w) => w.replace(/(ing|ed|es|s)$/, "")).filter((w) => w.length >= 3 && !REQ_GENERIC.test(w)));
/** Procol's everyday nouns — on a third of the cases of any feature; never enough to tie a case to one code line */
const REQ_DOMAIN = new Set("award proposal vendor event bid quote order product line quantity price approval approver rfq auction participant cannot status user company project team request purchase start end date time total gross net amount rate number less greater zero negative decimal minimum maximum value current check entri".split(" "));
/** the server's record names → the words on Procol's screens */
const PERM_NAMES: Record<string, string[]> = {
  "event group": ["project", "event", "rfx"], "trade request": ["event", "rfq", "auction", "rfx"], "proposal": ["award proposal", "proposal", "awarding"], "bid": ["bid", "quote", "response"],
  "purchase request": ["purchase requisition", "purchase request", "pr"], "purchase order": ["purchase order", "po"], "intake request": ["intake"], "template": ["template"],
  "contract": ["contract"], "vendor": ["vendor", "supplier"], "approval request": ["approval"], "invoice": ["invoice"], "grn": ["grn", "goods receipt"],
  "asn": ["asn", "shipment"], "counter offer": ["counter offer"], "product": ["product", "catalogue"], "category": ["category"], "user": ["user", "member"],
};
const aliasHit = (record: string, text: string) => (PERM_NAMES[record] ?? []).some((p) => new RegExp(`\\b${p}s?\\b`, "i").test(text));
const REQ_LIMIT = new Set("negative zero decimal maximum minimum exceed greater less".split(" "));
let REQ_IDF: { idf: Map<string, number>; rare: number } | null = null;
/** How rare each word is across the code's own lines — a word on most lines ("award", "proposal", "order") says nothing. */
function reqIdf(list: RequiredEntry[]) {
  if (REQ_IDF && list === REQUIRED) return REQ_IDF;
  const df = new Map<string, number>();
  for (const r of list) for (const w of reqWords(`${r.where} ${r.field} ${r.message} ${r.when ?? ""}`)) df.set(w, (df.get(w) ?? 0) + 1);
  const n = list.length + 1, idf = new Map<string, number>();
  for (const [w, d] of df) idf.set(w, Math.log(n / (1 + d)));
  const out = { idf, rare: Math.log(n / 7) }; // a rare word is on at most ~6 of the code's lines
  if (list === REQUIRED) REQ_IDF = out;
  return out;
}
/** The code's lines (mandatory fields, server refusals, greyed-out gates) about the same field or button as the text:
 *  two rare words of the line's own field / message in the text (or one rare + one more + its screen), and at least a
 *  third of the line's own words. Sharing two common words ("award", "proposal") matched almost every case and put
 *  another screen's message into the expected result — checked on 3,161 recorded cases of the metric sessions. */
/** the values either side of a limit a case should try ("at most 500 characters" → 500 and 501) */
function boundary(rule?: string): string {
  const m = (rule ?? "").match(/^(at most|at least|more than|less than)\s+(-?[\d.]+)(\s+(characters|decimals))?/);
  if (!m) return "";
  const n = Number(m[2]); if (!Number.isFinite(n)) return "";
  const step = m[4] ? 1 : Number.isInteger(n) ? 1 : 10 ** -((m[2].split(".")[1] ?? "").length);
  const fmt = (x: number) => String(Number(x.toFixed(10)));
  const [ok, bad] = m[1] === "at most" ? [n, n + step] : m[1] === "at least" ? [n, n - step] : m[1] === "more than" ? [n + step, n] : [n - step, n];
  const unit = m[4] ? ` ${m[4]}` : "";
  return ` — try ${fmt(ok)}${unit} (allowed) and ${fmt(bad)}${unit} (refused)`;
}
export function requiredText(text: string, list: RequiredEntry[] = requiredList(), max = 12): string {
  if (!list.length) return "";
  const { idf, rare } = reqIdf(list);
  const t = reqWords(text);
  const maily = /\b(e-?mails?|mail|notif\w*)\b/i.test(text);
  const statusy = /\b(status|statuses|state|badge)\b/i.test(text);
  const rightsy = /\b(permission|rights?|roles?|unauthori[sz]ed|not authori[sz]ed|without access|another (company|buyer|team)|other company|collaborator|owner|super admin|admin)\b/i.test(text);
  const scored = list.map((r) => {
    if ((r.side === "email" && !maily) || (r.side === "permission" && !rightsy)) return { r, n: 0 };
    if (r.side === "status") {
      if (!statusy) return { r, n: 0 };
      const own = [...reqWords(r.where)];
      const ok = PERM_NAMES[r.where] ? aliasHit(r.where, text) || own.every((w) => t.has(w)) : own.length > 1 && own.every((w) => t.has(w));
      return { r, n: ok ? 1 + own.filter((w) => t.has(w)).length : 0 };
    }
    if (r.side === "permission") {
      // every word of the action ("submit", "create clone") and a word of the record in its everyday name
      const act = [...reqWords(r.field.replace(/\b(record|index|show|all|get|params?|options?)\b/g, ""))];
      // a record with an everyday name needs one of its words; any other record needs all of its own words
      const own = [...reqWords(r.where)];
      const recOk = PERM_NAMES[r.where] ? aliasHit(r.where, text) || own.every((w) => t.has(w)) : own.length > 0 && own.every((w) => t.has(w));
      const ok = act.length > 0 && act.every((w) => t.has(w)) && recOk;
      return { r, n: ok ? 2 * act.length + own.filter((w) => t.has(w)).length : 0 };
    }
    if (r.side === "email") {
      // every word of what the email is about ("new counter offer", "event ownership transfer — event assigned")
      const head = r.field.split(" — ")[0].replace(/\b(new|e-?mail|mail)\b/g, "").trim(), about = [...reqWords(head)];
      const ok = (about.length >= 2 && about.every((w) => t.has(w))) || (head.split(" ").length >= 2 && new RegExp(`\\b${head.replace(/[^\w ]/g, "")}\\b`, "i").test(text));
      return { r, n: ok ? 2 + [...reqWords(r.field)].filter((w) => t.has(w)).length : 0 };
    }
    if (r.side === "limit") {
      // a fixed input limit has no message: the field's own words and its screen (or a two-word field) in the batch
      const f = [...reqWords(r.field)], wh = [...reqWords(r.where)];
      const ok = f.length > 0 && f.every((w) => t.has(w)) && (wh.some((w) => t.has(w)) || f.length >= 2) && /\b(long|short|characters?|limit|maximum|minimum|negative|zero|decimal|more than|less than|above|below|over|under|exceed)/i.test(text);
      return { r, n: ok ? 1 + f.length : 0 };
    }
    // a record's own check ("unit — name"): the record must be in the batch
    if (r.side === "server" && r.field.includes(" — ") && ![...reqWords(r.field.split(" — ")[0])].every((w) => t.has(w))) return { r, n: 0 };
    const core = reqWords(`${r.field} ${r.message}`), where = [...reqWords(r.where)].filter((w) => !core.has(w));
    const sc = [...core].filter((w) => t.has(w)), sw = where.filter((w) => t.has(w));
    const rw = sc.filter((w) => !REQ_DOMAIN.has(w) && (idf.get(w) ?? 0) >= rare);
    // a limit message ("cannot be negative", "must be greater than 0") about the same thing: the batch says the same
    // limit word and two more of the message's words
    const lim = sc.find((w) => REQ_LIMIT.has(w)), limitOk = !!lim && sc.length >= 3 && sc.some((w) => !REQ_DOMAIN.has(w) && !REQ_LIMIT.has(w));
    // a greyed-out button: every word of its label and a word of what greys it out ("not product added")
    const gateOk = r.side === "gate" && r.field.trim().split(/\s+/).length >= 2 && (() => {
      const lab = [...reqWords(r.field)]; const cond = [...reqWords(r.when ?? "")].filter((w) => !lab.includes(w) && (!REQ_DOMAIN.has(w) || w === "product"));
      return new RegExp(`\\b${r.field.trim().replace(/[^\w ]/g, "").replace(/\s+/g, "\\s+")}\\b`, "i").test(text) && cond.some((w) => t.has(w)); })();
    const ok = (gateOk || limitOk || rw.length >= 2 || (rw.length >= 1 && sc.length >= 2 && sw.length >= 1)) && (gateOk || sc.length / Math.max(1, core.size) >= 0.34);
    const n = sc.reduce((a, w) => a + (idf.get(w) ?? 0), 0) + 0.5 * sw.reduce((a, w) => a + (idf.get(w) ?? 0), 0);
    return { r, n: ok ? n : 0 };
  }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, max);
  return scored.map(({ r }) => r.side === "status"
    ? `- ${r.where} ${r.field}: ${r.rule}`
    : r.side === "permission"
    ? `- ${r.where} — ${r.field}: the server looks at ${r.rule}; anyone else is refused with "${r.message}"`
    : r.side === "email"
    ? `- the email "${r.field}" goes to ${r.rule || "the people the server passes"}${r.message ? `, subject "${r.message}"` : ""}${r.when ? ` — sent by ${r.when}` : ""}`
    : r.side === "gate"
    ? `- ${r.where}: "${r.field}" is greyed out while ${r.when}${r.message ? ` (the screen says "${r.message}")` : ""}`
    : r.side === "limit"
    ? `- ${r.where}${r.field ? ` — ${r.field}` : ""}: takes ${r.rule}${boundary(r.rule)}`
    : r.side === "screen"
    ? `- ${r.where}${r.field ? ` — ${r.field}` : ""}: "${r.message}"${r.rule ? ` (must be ${r.rule}${boundary(r.rule)})` : ""}`
    : `- the server refuses with "${r.message}"${r.when ? ` when ${r.when}` : ""}`).join("\n");
}

export const TARGET: Record<Depth, number> = { quick: 40, standard: 120, deep: 220 };
/** questions asked while writing (one at a time, each before its module) */
const ASK_MAX: Record<Depth, number> = { quick: 2, standard: 6, deep: 10 };
const ASK_WAIT_MS = Number(process.env.SPINE_WRITE_ASK_MS ?? 4 * 60_000);
const BATCH = 7;

export interface OutlineModule { n: number; name: string; code: string; scope: string; roles: string[]; scenarios: Array<{ tag: string; title: string; type: string; priority: string }> }
export interface OpenPoint { module: number; question: string; why: string; options: Array<{ value: string; label: string; means?: string }>; suggested: string; topic: string }
export interface Outline { prefix: string; workedExample: string; setup: string; modules: OutlineModule[]; open: OpenPoint[] }

// ── small helpers ───────────────────────────────────────────────────────────────────────────────────────────
const clean = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim();
function jsonOf(raw: string): any {
  const t = String(raw ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try { return JSON.parse(t); } catch { /* fall through */ }
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* fall through */ } }
  const c = t.indexOf("["), d = t.lastIndexOf("]");
  if (c >= 0 && d > c) { try { return JSON.parse(t.slice(c, d + 1)); } catch { /* fall through */ } }
  return null;
}
/** the complete objects of a JSON array that was cut short */
function salvage(raw: string): any[] {
  const out: any[] = [];
  const start = raw.indexOf("[");
  if (start < 0) return out;
  let depth = 0, from = -1, inStr = false, esc = false;
  for (let i = start + 1; i < raw.length; i++) {
    const ch = raw[i];
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') { inStr = true; continue; }
    if (ch === "{") { if (depth === 0) from = i; depth++; }
    else if (ch === "}") { depth--; if (depth === 0 && from >= 0) { try { out.push(JSON.parse(raw.slice(from, i + 1))); } catch { /* skip */ } from = -1; } }
  }
  return out;
}
const PRIORITIES = ["Critical", "High", "Medium", "Low"];
const prio = (x: unknown) => PRIORITIES.find((p) => p.toLowerCase() === clean(x).toLowerCase()) ?? ({ P0: "Critical", P1: "High", P2: "Medium", P3: "Low" } as Record<string, string>)[clean(x).toUpperCase()] ?? "Medium";
/** "NoRightsAccess" → "No rights access" */
const words = (x: unknown) => { const s = clean(x).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim(); return s ? s[0].toUpperCase() + s.slice(1).toLowerCase().replace(/\b(po|pr|rfq|rfp|ir|gst|qcs|erp|sap|api)\b/g, (m) => m.toUpperCase()) : s; };
const ttype = (x: unknown) => (/neg/i.test(clean(x)) ? "Negative" : /edge|bound/i.test(clean(x)) ? "Edge" : "Positive");
const stepsOf = (x: unknown): string[] => (Array.isArray(x) ? x : String(x ?? "").split(/\n|(?<=\.)\s+(?=\d+[.)]\s)/)).map((s) => clean(s).replace(/^\d+[.)]\s*/, "")).filter(Boolean);
const code3 = (name: string) => (clean(name).replace(/^\d+\.\s*/, "").match(/[A-Za-z]+/g) ?? ["MOD"]).filter((w) => !/^(the|and|of|a|an|to|on|in|for|with)$/i.test(w)).map((w) => w[0]).join("").toUpperCase().padEnd(3, "X").slice(0, 3);

function cardText(card: Understanding): string {
  return [
    `FEATURE: ${card.title} — ${card.summary}`,
    card.roles.length ? `WHO: ${card.roles.map((r) => `${r.name} (${r.canDo.join(", ")})`).join("; ")}` : "",
    `FLOWS (in journey order):\n${card.flows.filter((f) => !f.skip).map((f) => `- ${f.id} ${f.name} [${f.role}] — ${f.steps.join(" → ")}${f.endState ? ` ⇒ ${f.endState}` : ""}`).join("\n")}`,
    card.rules.length ? `RULES:\n${card.rules.map((r) => `- ${r.id} (${r.kind}) ${r.text}`).join("\n")}` : "",
    card.states.length ? `STATES: ${card.states.map((s) => `${s.name} (enters: ${s.enters}; leaves: ${s.leaves})`).join("; ")}` : "",
    card.data.length ? `FIELDS: ${card.data.map((d) => `${d.field} (${d.type}${d.constraints ? `; ${d.constraints}` : ""})`).join("; ")}` : "",
    card.grounding?.settings?.length ? `COMPANY SETTINGS THAT MATTER: ${card.grounding.settings.map((x) => `${x.name} (${x.key}${x.now !== undefined ? ` — now ${JSON.stringify(x.now)}` : ""})`).join("; ")}` : "",
    card.outOfScope.length ? `OUT OF SCOPE: ${card.outOfScope.join("; ")}` : "",
    card.said?.length ? `THE TESTER TOLD YOU (binding):\n${card.said.map((x) => `- ${x}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}

/** how the team's closest sheets are cut into modules: the structure to copy (never the content) */
function houseModuleLists(q: string): string {
  const byFeature = new Map<string, Set<string>>();
  for (const h of productSearch(q, { k: 60, shelves: ["house"] })) {
    if (!h.meta) continue;
    const f = h.meta.feature;
    if (!byFeature.has(f) && byFeature.size >= 3) continue;
    byFeature.set(f, byFeature.get(f) ?? new Set());
  }
  // every module of those features, in their own order
  const lines: string[] = [];
  for (const f of byFeature.keys()) {
    const mods = new Set<string>();
    for (const h of productSearch(f, { k: 400, shelves: ["house"] })) if (h.meta?.feature === f && h.meta.module) mods.add(h.meta.module);
    const sorted = [...mods].sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
    if (sorted.length) lines.push(`"${f}": ${sorted.join(" · ")}`);
  }
  return lines.join("\n");
}

/**
 * The team's examples lend depth and voice, never content: record numbers, other clients and their people are taken out
 * before the model sees them (30 Nov 2026: a PO-form case copied "DLF Hospitality" and "RFX-2116" from an example).
 */
const CLIENTS = /\b(DLF(?: Hospitality| LIMITED)?|Amity(?: University)?|Blue Star(?: Indirect| Limited)?|Gulbrandsen|GMMCO(?: LIMITED)?|M3M(?: NOIDA)?|Decathlon|AppSecure|Carus|Grasim|Jindal|Moon Beverages|Demo Account 2|Procol Retail)\b/gi;
export const neutral = (x: string) => String(x ?? "")
  .replace(/\b(RFX|RFQ|RA|PR|IR|PO)-\d+(\.\d+)?\b/g, "the event").replace(CLIENTS, "the test company")
  .replace(/\b(Rohan Mehta|Anita Rao|Shivlok|Procol Support)\b/g, "the named user").replace(/\b\d{5,}\b/g, "…");
const houseCaseText = (c0: HouseCase, i: number) => { const c = Object.fromEntries(Object.entries(c0).map(([k, v]) => [k, neutral(String(v ?? ""))])) as unknown as HouseCase; return `Example ${i + 1} (${c.feature}, module "${c.module}"):
  Test Case ID: ${c.id} | Scenario: ${c.scenario} | Title: ${c.title} | User Role: ${c.role} | Portal: ${c.portal}
  Pre-conditions: ${c.pre.slice(0, 350)}
  Configs Needed: ${c.configs || "-"} | Test Data: ${c.data.slice(0, 250)}
  Test Steps: ${c.steps.slice(0, 700)}
  Expected Result: ${c.expected.slice(0, 350)} | Priority: ${c.priority} | Test Type: ${c.type}`; };

// ── 1. the outline ─────────────────────────────────────────────────────────────────────────────────────────────
const OUTLINE_SYSTEM = `You are the senior QA lead at Procol (a B2B procurement platform: Purchase Requests, sourcing events — RFQ, RFP, reverse auction —, the vendor portal, counter offers, awarding, approvals, Purchase Orders, contracts). You plan a complete test-case sheet for one feature the way the team does it by hand.

Plan the sheet as NUMBERED MODULES in the order a person meets the feature: "0. Set-up" (switches, data, people, what must exist first), then each part of the flow in order (create → configure → publish → vendor side → evaluate → negotiate → award → approve → PO → after), and finish with the screens around it that the feature can change (reports, emails, lists, other event types, regression). Name modules with the screen's own words. Never a code word: no HTTP or error codes (say "the page says you cannot open it"), no ids, no setting keys in titles. Quote a message or tooltip only when the document or the product knowledge gives its exact words; otherwise say what the screen should do ("is refused with a message").

"0. Set-up" is what a tester PREPARES once so the rest of the sheet can run — never a check of the feature (a refusal, something hidden, "record what happens" belong to the module of their own screen). One scenario per thing prepared, in this order, each titled by what it leaves behind: the setting(s) the feature needs are as required, each by name ("Allow tie bid is Yes on the event's template"); the people and what each may do (the buyer, a second buyer, the approver, each test vendor can log in); the things made once (products, a Purchase Requisition, a template, an approval workflow) with the worked example's names; then the event built in EACH state later modules start from, one scenario per state ("QA Counter Offer RFQ is live with Vendor 1's bid of 100 and Vendor 2's bid of 110", "… has ended", "… is awarded to Vendor 1"). Every later scenario must be able to start from one of these. Keep it short, as the team does — at most 12 scenarios: ONE for all the settings together (the scenario's case lists each with its value), ONE for the people, ONE for the things made once, and then one per event state.

Inside every module list SCENARIOS — one line each, one small check each: a short tag (2–4 words) and the case title in plain words. Cover, for every rule and field: the normal use, every refusal (negative), the limits (edge: empty, zero, the exact limit, one over, past dates, double click, two people at once), who may and may not do it, every state it can be in, what changes on the other side (vendor / approver / buyer), and what the feature changes on other screens. Put the negative scenarios of a module first.

STAY ON THE FEATURE. Every scenario must check a rule of THIS feature or something the feature changes: if the check would pass exactly the same on a Procol without the feature, it is not a scenario of this sheet. A screen the feature only passes through (a counter offer box, a login, a search, the vendor's usual quote form) gets no scenarios of its own — only what the feature changes on it. The one exception is at most one regression scenario per neighbouring screen the document names ("the counter offer still works as before"). Never pad a module with standard checks of a screen; a short module about the feature beats a long one about the screen.

WHERE ELSE DOES IT SHOW (the gap lens — 8 Dec 2026, from the developers' review of two features: most slips were in a SECOND place, not on the main screen). For every number, label, state or lock the feature changes, plan one scenario per OTHER place the same thing shows, each named by that place: the list the row sits in, the quote's own page and its warning bar, the sheet view, the approver's pending-task card, the project's history tab, every report and PDF (downloaded, emailed, attached to the PO), the email and push the other side gets, the supplier app's view of the same thing (what must NOT change for the vendor), and the same screen read a second time after the state changed (a stale copy). Then plan the SHAPES a tester never tries by default: entries made in a mixed order (not best first); a value missing (no score, no quote, an empty field); roles reversed (a buyer company invited as a vendor; a Procol staff login); a second stage of the same project (RFQ then auction; an older stage's draft still open); lots; a sell (forward) event; the setting OFF on a control company (nothing may change there, reports included); the state ended early by a button while the clock still runs, then reopened; two people (or two clicks) at the same instant; and what an outsider (another company, a vendor) is told — the message must be the plain one, and the same whether the thing exists or not. Each of these is one scenario in the module of its screen; when a shape cannot be tested on this company, still plan it and say in the title what it needs.

For every box the DOCUMENT itself adds or changes in this feature (never a box the screen already had), plan the inputs a tester always tries — one scenario each, with the box's own label in double quotes in the title ("Award Quantity" is typed as 0). A number: 0, a negative number, exactly the limit and one above it when the document gives a limit, the box left as it opens without typing. A percentage: 0 %, exactly 100 %, 101 %. A search box or a code: different capital letters, a space before and after, a hyphen. A date or time: one that has already passed, an end before the start. A file: the wrong type, an empty file, the same file twice. The title of such a scenario says only what is typed, in a few words ("Counter Price" is typed as 0); what the app must do with it is the case's expected result, never part of the title, and never "record what happens".

Write the WORKED EXAMPLE once: the test company, the people (named, with their role), the event (type, line items with unit and quantity), the vendors and their prices, the dates — concrete values every case reuses. Use the names the document and the company give; otherwise neutral ones like "QA_Platform Vendor 1".

List what the document leaves OPEN that changes the cases (who may do it, a limit's value, the exact message, what happens next, which setting) — only real gaps a tester would ask the product person, never something the document or the product knowledge you are given already answers. Each as one short question in very simple words (no more than 18 words, the screen's own words, no code words), why it matters in words anyone understands (one short sentence such as "So I know what the screen should say." or "So I test the right people." — never words like assertion, validation, payload, state), two to four answers a tester can pick with what each changes, and the one you would pick.

Answer JSON only:
{"prefix":"3–4 capital letters for the feature","setup":"one sentence: what must exist before testing","workedExample":"the worked example, several lines","modules":[{"n":0,"name":"0. Set-up","code":"SET","scope":"one sentence","roles":["…"],"scenarios":[{"tag":"…","title":"…","type":"Positive|Negative|Edge","priority":"Critical|High|Medium|Low"}]}],"open":[{"module":2,"question":"…","why":"…","options":[{"value":"a","label":"…","means":"…"}],"suggested":"a","topic":"a few words"}]}`;

/**
 * The plan of a whole sheet (~120 scenarios, up to 14,000 tokens) on the reasoning model takes longer than 4 minutes
 * on the gateway: with 240 s the reasoning model timed out on every session of 30 Nov and groq planned the sheet
 * instead (seen in the bug-finding metric's server log). It gets 10 minutes; SPINE_OUTLINE_TIMEOUT_MS overrides.
 */
const OUTLINE_TIMEOUT_MS = Number(process.env.SPINE_OUTLINE_TIMEOUT_MS ?? 600_000);

/**
 * A SHORT TASK, NOT A DOCUMENT (16 Dec 2026, Aanya, KFIN PO): "make a Purchase Order with 2 line items … submit it, then release
 * it" was planned as a whole feature sheet — 10 modules with Purchase Requisition and sourcing event, approval, reports and
 * "neighbouring screens" — because the outline is written for PRDs (flow order PR → event → … → PO → after, the gap lens, 9–13
 * modules, ~120 cases). A typed sentence gets modules only for the steps it names; anything it does not name is not planned.
 */
const TASK_OFF_SCOPE: Array<[RegExp, RegExp]> = [
  [/\b(purchase requisitions?|requisitions?|\bpr\b|sourcing|events?|rfq|rfp|auctions?|bids?|quotes?)\b/i, /\b(requisition|\bpr\b|sourcing|event|rfq|rfp|auction|bid|quote)/i],
  [/\b(approv\w*|workflows?)\b/i, /\b(approv|workflow)/i],
  [/\b(reports?|documents?|pdf|downloads?|emails?|notifications?|messages?)\b/i, /\b(report|document|pdf|download|email|notification|message)/i],
  [/\b(neighbou?ring|regression|other screens?|around it)\b/i, /\b(neighbou?r|regression)/i],
  [/\b(order activity|activity|history|audit)\b/i, /\b(activity|history|audit)/i],
];
export function taskOffScope(task: string, moduleText: string): boolean {
  return TASK_OFF_SCOPE.some(([mod, ask]) => mod.test(moduleText) && !ask.test(task));
}

export async function outlineFor(card: Understanding, prd: string, depth: Depth, place = "", task = ""): Promise<Outline> {
  const target = task ? Math.min(TARGET[depth], depth === "deep" ? 45 : depth === "quick" ? 15 : 30) : TARGET[depth];
  const subject = `${card.title} ${card.summary} ${card.features.map((f) => f.name).join(" ")}`;
  const about = `${subject} ${card.flows.map((f) => f.name).join(". ")}`;
  await warmKnowledge(about, subject).catch(() => {});
  const user = [
    cardText(card),
    place ? `WHERE IT IS TESTED (use these real names in the worked example, never invented company or vendor names):\n${place}` : "",
    `THE DOCUMENT (as given):\n${prd.slice(0, 14_000)}${prd.length > 14_000 ? "\n…(the rest is searched part by part when each module is written)" : ""}`,
    (() => { const k = productBrief(about, { k: 8, maxChars: 500, clean: neutral }); return k ? `WHAT SPINE KNOWS ABOUT THESE PARTS OF PROCOL (use it to plan modules in the product's real order and to write scenarios for what the feature touches; never list as OPEN something a line "confirmed by the team" answers; a scenario must not expect the opposite of a confirmed line):\n${k}` : ""; })(),
    (() => { const h = houseModuleLists(subject); return h ? `HOW THE TEAM CUT ITS CLOSEST SHEETS INTO MODULES (copy the structure and the depth, not the content):\n${h}` : ""; })(),
    // bugs found before in these parts of Procol (src/learn/bugLessons.ts; off in metric mode): each one that applies
    // becomes a planned scenario whose steps reach the situation — a case that fails if the bug comes back
    lessonsText(about, depth === "deep" ? 12 : 8),
    task
      ? `THIS IS A SHORT TASK THE TESTER TYPED, NOT A FEATURE DOCUMENT: “${task}”\nPlan "0. Set-up" (at most 3 scenarios) and then ONE module per step the task names, in its order — nothing else. The flow order, "the screens around it", the gap lens and the shapes list above do NOT apply: no module and no scenario for a screen before the task's first step (Purchase Requisition, sourcing event, RFQ, auction) or for anything the task does not name (approvals, reports, PDFs, emails, notifications, Order Activity, other screens, regression). The note's "Not sure" lines are questions for the tester, never modules.\nSIZE: about ${target} scenarios in all. About a third negative, a fifth edge. Never two scenarios that check the same thing.`
      : `SIZE: about ${target} scenarios in all, in ${depth === "quick" ? "5 to 7" : depth === "deep" ? "12 to 16" : "9 to 13"} modules. About a third negative, a fifth edge. Never two scenarios that check the same thing.`,
  ].filter(Boolean).join("\n\n");
  const sys = OUTLINE_SYSTEM + (method("write") ? `\n\nTHE TEAM'S WAY OF WRITING (follow it):\n${method("write")}` : "");
  let j: any = null;
  for (let attempt = 0; attempt < 2 && !j?.modules?.length; attempt++) {
    const raw = await chat([{ role: "system", content: sys }, { role: "user", content: user }], { tier: "reason", temperature: 0.2, maxTokens: 14_000, timeoutMs: OUTLINE_TIMEOUT_MS }).catch(() => "");
    j = jsonOf(raw);
  }
  const modules: OutlineModule[] = (Array.isArray(j?.modules) ? j.modules : []).map((m: any, i: number) => {
    const name = clean(m?.name) || `${i}. Module ${i}`;
    return {
      n: Number.isFinite(Number(m?.n)) ? Number(m.n) : i, name: /^\d+\./.test(name) ? name : `${i}. ${name}`, code: (clean(m?.code).toUpperCase().replace(/[^A-Z]/g, "") || code3(name)).slice(0, 4),
      scope: clean(m?.scope), roles: (Array.isArray(m?.roles) ? m.roles : []).map(clean).filter(Boolean),
      scenarios: (Array.isArray(m?.scenarios) ? m.scenarios : []).map((x: any) => ({ tag: words(x?.tag), title: clean(x?.title), type: ttype(x?.type), priority: prio(x?.priority) })).filter((x: any) => x.title),
    };
  }).filter((m: OutlineModule) => m.scenarios.length)
    // a typed task: a module about something the task never named is dropped, whatever the model planned
    .filter((m: OutlineModule) => !task || /^0\.|set-?up/i.test(m.name) || !taskOffScope(task, `${m.name} ${m.scope}`));
  // two modules with one code would give two cases one id
  const used = new Set<string>();
  for (const m of modules) { let c = m.code; for (let k = 2; used.has(c); k++) c = `${m.code.slice(0, 3)}${k}`; m.code = c; used.add(c); }
  const open: OpenPoint[] = (Array.isArray(j?.open) ? j.open : []).map((q: any) => ({
    module: Number(q?.module) || 0, question: clean(q?.question), why: clean(q?.why), topic: clean(q?.topic),
    options: (Array.isArray(q?.options) ? q.options : []).map((o: any, i: number) => ({ value: clean(o?.value) || String.fromCharCode(97 + i), label: clean(o?.label), means: clean(o?.means) })).filter((o: any) => o.label).slice(0, 4),
    suggested: clean(q?.suggested),
  })).filter((q: OpenPoint) => q.question && q.question.split(/\s+/).length <= 30);
  const we = j?.workedExample;
  const worked = Array.isArray(we) ? we.map((x: unknown) => (typeof x === "string" ? x : JSON.stringify(x))).join("\n")
    : we && typeof we === "object" ? Object.entries(we).map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`).join("\n") : String(we ?? "").trim();
  return { prefix: (clean(j?.prefix).toUpperCase().replace(/[^A-Z]/g, "") || code3(card.title)).slice(0, 4), workedExample: worked, setup: clean(j?.setup), modules, open };
}

/**
 * STAY ON THE FEATURE (8 Dec 2026): on the tie-ranking sheet 37 of 184 written cases never mentioned a rank — the
 * planner had padded the counter offer module with the counter price box's standard checks. A scenario is about the
 * feature when its words (with its module's) share a word with the feature's own vocabulary: its title, summary, rules,
 * flows, states and fields. The set-up module and a scenario the plan marks as regression are kept whatever their words.
 * Returns the titles left out.
 */
const FOCUS_SMALL = new Set(["the", "and", "for", "can", "does", "that", "with", "from", "are", "was", "has", "have", "must", "may", "when", "what", "which", "who", "how", "many", "one", "than", "this", "their", "they", "its", "not", "any", "all", "some", "more", "most", "into", "after", "before", "while", "once", "then", "than", "page", "screen", "click", "clicks", "open", "opens", "user", "buyer", "vendor", "event", "events", "rfq", "rfp", "auction", "procol", "test", "case", "typed", "type", "box", "field", "value", "button", "shows", "show", "read", "reads", "sees", "see", "list", "tab", "message", "error", "refused", "allowed", "same", "other", "each", "every", "new", "again", "still", "only", "also", "very"]);
const focusStem = (w: string) => { for (const suf of ["ings", "ing", "ies", "es", "ed", "s"]) if (w.length > suf.length + 3 && w.endsWith(suf)) return w.slice(0, -suf.length) + (suf === "ies" ? "y" : ""); return w; };
const focusWords = (t: string) => new Set(String(t ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(" ").filter((w) => w.length > 2 && !FOCUS_SMALL.has(w)).map(focusStem));
export function focusFilter(card: Understanding, o: Outline): string[] {
  const vocab = focusWords([card.title, card.summary, ...card.features.map((f) => `${f.name} ${(f as any).what ?? ""}`), ...card.rules.map((r) => r.text), ...card.flows.map((f) => `${f.name} ${f.endState ?? ""}`), ...card.states.map((s) => s.name), ...card.data.map((d) => d.field)].join(". "));
  if (vocab.size < 4) return [];
  const out: string[] = [];
  for (const m of o.modules) {
    if (/set-?up/i.test(m.name)) continue;
    const modWords = focusWords(`${m.name} ${m.scope}`);
    const modOn = [...modWords].some((w) => vocab.has(w));
    const keep: typeof m.scenarios = [];
    for (const sc of m.scenarios) {
      if (/regression|still works|as before|unchanged/i.test(`${sc.tag} ${sc.title}`)) { keep.push(sc); continue; }
      const on = [...focusWords(`${sc.tag} ${sc.title}`)].some((w) => vocab.has(w));
      if (on || (modOn && !/\bis typed as\b|\bleft (empty|blank)\b|\btyped (as|with)\b/i.test(sc.title))) keep.push(sc);
      else out.push(sc.title);
    }
    m.scenarios = keep;
  }
  o.modules = o.modules.filter((m) => m.scenarios.length);
  return out;
}

/**
 * A plan below the size the depth asks for is topped up module by module: "list N more scenarios for this module, none
 * of which repeats these". (30 Nov 2026: a weaker model planned 62 of 120; the team's sheets run 120–430.)
 */
export async function topUp(card: Understanding, o: Outline, depth: Depth): Promise<number> {
  const target = TARGET[depth];
  let have = o.modules.reduce((n, m) => n + m.scenarios.length, 0);
  let added = 0;
  for (let round = 0; round < 2 && have < target * 0.85; round++) {
    const short = target - have;
    const per = Math.max(2, Math.ceil(short / o.modules.length));
    await Promise.all(o.modules.map(async (m) => {
      const user = `FEATURE: ${card.title} — ${card.summary}\nMODULE: ${m.name} — ${m.scope}\nRULES OF THE FEATURE:\n${card.rules.slice(0, 30).map((r) => `- ${r.text}`).join("\n")}\nSCENARIOS ALREADY IN THIS MODULE (never repeat or reword these):\n${m.scenarios.map((x) => `- ${x.title}`).join("\n")}\n\nList ${per} MORE scenarios for this module that a careful tester would add — each about THIS feature's rules or what it changes, never a standard check of a screen the feature only passes through (a scenario that would pass the same without the feature is not wanted): missing refusals, limits (empty, zero, the exact limit, one over, past dates, double click, two people at once), who may not do it, other states, the other side (vendor / approver), what it changes on other screens. One small check each, plain words, no code words. JSON only: {"scenarios":[{"tag":"…","title":"…","type":"Positive|Negative|Edge","priority":"Critical|High|Medium|Low"}]}`;
      const raw = await chat([{ role: "system", content: OUTLINE_SYSTEM }, { role: "user", content: user }], { tier: "fast", temperature: 0.3, maxTokens: 3000, timeoutMs: 120_000 }).catch(() => "");
      const j = jsonOf(raw);
      const list = (Array.isArray(j?.scenarios) ? j.scenarios : Array.isArray(j) ? j : []).map((x: any) => ({ tag: words(x?.tag), title: clean(x?.title), type: ttype(x?.type), priority: prio(x?.priority) }))
        .filter((x: any) => x.title && !m.scenarios.some((y) => y.title.toLowerCase() === x.title.toLowerCase()));
      m.scenarios.push(...list.slice(0, per + 2));
      added += Math.min(list.length, per + 2);
    }));
    have = o.modules.reduce((n, m) => n + m.scenarios.length, 0);
  }
  return added;
}


/**
 * THE GAP LENS (8 Dec 2026). The developers' review of the tie-ranking and In-Principle changes (PR 18139 / 17764)
 * found ~30 slips; spine's 184 written cases would have caught 4. Nearly every miss was the SAME number shown in a
 * second place (the quote page's bar, the pending-task card, the vendor's PDF, a cached report) or a data shape the
 * writer never varies (quotes in a mixed order, a missing score, a buyer company as vendor, RFQ then auction, lots,
 * a sell event, the setting off, ended-by-button, two clicks at once, an outsider's message). After the outline and
 * the top-up, one more pass asks, lens item by lens item, whether a scenario covers it, and adds one where none does.
 */
export const GAP_LENS: Array<{ key: string; ask: string }> = [
  { key: "list row", ask: "the list the row sits in (Responses / the event list / the project list) shows the changed value" },
  { key: "quote page + bar", ask: "the quote's own page and its warning bar (e.g. 'not your L1 vendor') agree with the main screen" },
  { key: "sheet view", ask: "the sheet view of the same quote agrees with the main screen" },
  { key: "pending-task card", ask: "the approver's pending-task card shows the changed value / state" },
  { key: "history tab", ask: "the project's history / approvals tab lists the change and nothing else's" },
  { key: "reports + PDFs", ask: "every report and PDF (downloaded, emailed, attached to the PO) shows the changed value, and a copy made before the change is not served after it" },
  { key: "email / push", ask: "the email and push the other side gets say the right thing and link to the right page" },
  { key: "supplier app unchanged", ask: "the supplier app's view of the same thing keeps today's rule where the feature is buyer-only" },
  { key: "read twice", ask: "the same screen read again after the state changed shows the new state (no stale copy)" },
  { key: "mixed order", ask: "entries made in a mixed order (not best first) rank / sort the same" },
  { key: "missing value", ask: "a missing value (no score, no quote, an empty field) does not become first or break the screen" },
  { key: "roles reversed", ask: "a buyer company invited as a vendor, or a Procol staff login, sees the right side's view" },
  { key: "second stage", ask: "a second stage of the same project (RFQ then auction; an older stage's draft still open) follows the rule for its own stage" },
  { key: "lots", ask: "with lots, only the lot concerned changes" },
  { key: "sell event", ask: "a sell (forward) event ranks the other way round" },
  { key: "setting off", ask: "on a company with the setting OFF nothing changes, reports included" },
  { key: "ended early / reopened", ask: "ended early by a button while the clock still runs, and reopened, the state follows the real status" },
  { key: "same instant", ask: "two people (or two clicks) at the same instant leave one consistent result" },
  { key: "outsider's message", ask: "another company or a vendor gets the plain message, the same whether the thing exists or not" },
];
export async function lensPass(card: Understanding, o: Outline): Promise<{ added: number; uncovered: string[]; covered: string[] }> {
  const titles = o.modules.flatMap((m) => m.scenarios.map((x) => `[${m.n}] ${x.title}`));
  const user = `FEATURE: ${card.title} — ${card.summary}\nRULES OF THE FEATURE:\n${card.rules.slice(0, 30).map((r) => `- ${r.text}`).join("\n")}\nMODULES: ${o.modules.map((m) => `${m.n}=${m.name}`).join("; ")}\nSCENARIOS PLANNED (module number in brackets):\n${titles.join("\n")}\n\nTHE GAP LENS — for each item say whether a planned scenario already covers it FOR THIS FEATURE (name the scenario), or add ONE scenario that would (module number, tag, plain title, type, priority), or say "not relevant" when the feature has no such place or shape (e.g. no reports are touched). A scenario about a place the feature does not change is not wanted. Items:\n${GAP_LENS.map((g) => `- ${g.key}: ${g.ask}`).join("\n")}\n\nJSON only: {"items":[{"key":"…","status":"covered|added|not relevant","by":"the covering scenario's title (when covered)","module":2,"tag":"…","title":"…","type":"Positive|Negative|Edge","priority":"Critical|High|Medium|Low"}]}`;
  const raw = await chat([{ role: "system", content: OUTLINE_SYSTEM }, { role: "user", content: user }], { tier: "fast", temperature: 0.2, maxTokens: 3500, timeoutMs: 150_000 }).catch(() => "");
  const j = jsonOf(raw);
  const items: any[] = Array.isArray(j?.items) ? j.items : [];
  let added = 0; const uncovered: string[] = []; const covered: string[] = [];
  for (const it of items) {
    const key = String(it?.key ?? "");
    if (it?.status === "covered") { covered.push(key); continue; }
    if (it?.status !== "added" || !clean(it?.title)) { continue; }
    const m = o.modules.find((x) => x.n === Number(it.module)) ?? o.modules[o.modules.length - 1];
    if (!m || m.scenarios.some((y) => y.title.toLowerCase() === clean(it.title).toLowerCase())) continue;
    m.scenarios.push({ tag: words(it.tag) || key, title: clean(it.title), type: ttype(it.type), priority: prio(it.priority) });
    added++; uncovered.push(key);
  }
  return { added, uncovered, covered };
}

// ── 2. ask, one point at a time, just before the module it concerns ────────────────────────────────────────────
/** A point a tester already answered (in this or an earlier session) is not asked again. */
function alreadyAnswered(p: OpenPoint): string | null {
  const fact = bankMatch(p.question)?.fact; // confirmed on the page "Product questions"
  if (fact) return `${fact.question} — ${fact.says} (confirmed by the team)`;
  const best = productSearch(`${p.question} ${p.topic}`, { k: 1, shelves: ["answer"] })[0];
  if (!best) return null;
  const want = new Set(p.question.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const have = new Set(best.title.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const shared = [...want].filter((w) => have.has(w)).length;
  return shared >= Math.max(3, Math.ceil(want.size * 0.6)) ? best.text : null;
}

/** words a tester would not say to a colleague */
const JARGON = /\b(assert\w*|payload|endpoint|api|http|schema|validation\w*|mapped|mapping|state machine|boolean|null|enum|backend|frontend|config\w*|flag|parameter|field value|instance|entity id|trigger(ed)? condition|regex|ui)\b/i;
/** A question in a colleague's words: short, plain, the screen's own labels. Rewritten once by the model when it is not. */
export async function plainPoint(p: OpenPoint): Promise<OpenPoint> {
  const all = `${p.question} ${p.why} ${p.options.map((o) => `${o.label} ${o.means ?? ""}`).join(" ")}`;
  if (!JARGON.test(all) && p.question.split(/\s+/).length <= 18 && p.why.split(/\s+/).length <= 16) return p;
  const raw = await chat([{ role: "system", content: "Rewrite this question for a busy colleague in very simple, everyday words: the question at most 15 words, the reason at most 12 words, each answer at most 6 words with what it means at most 12 words. Keep the meaning and the screen's own labels in quotes. No technical words (no assertion, payload, validation, mapped, endpoint, API, field value). JSON only, the same shape." }, { role: "user", content: JSON.stringify({ question: p.question, why: p.why, options: p.options }) }], { tier: "fast", temperature: 0, maxTokens: 700, timeoutMs: 40_000 }).catch(() => "");
  const j = jsonOf(raw);
  if (!j?.question) return p;
  const options = Array.isArray(j.options) && j.options.length === p.options.length ? p.options.map((o, i) => ({ ...o, label: clean(j.options[i]?.label) || o.label, means: clean(j.options[i]?.means) || o.means })) : p.options;
  return { ...p, question: clean(j.question) || p.question, why: clean(j.why) || p.why, options };
}

async function askPoint(s: Session, p0: OpenPoint, moduleName: string, emit: (e: GenEvent) => void): Promise<string | null> {
  const known = alreadyAnswered(p0);
  if (known) { emit({ type: "line", line: `I looked this up instead of asking: ${known}` }); return known; }
  const p = await plainPoint(p0);
  const a = await askAndWait(s, {
    step: "cases", source: "writing", kind: "one",
    text: p.question, why: p.why || `It changes the test cases of “${moduleName.replace(/^\d+\.\s*/, "")}”.`,
    options: p.options.length ? p.options : [{ value: "unsure", label: "I am not sure", means: "I write a case that records what happens." }],
    suggested: p.suggested || p.options[0]?.value || "",
    ref: { module: moduleName, topic: p.topic, free: "Or tell me in your own words", options: JSON.stringify(p.options) },
  }, waitMs(ASK_WAIT_MS));
  if (a.answer === null) return null;
  const label = p.options.find((o) => o.value === a.answer)?.label ?? a.answer;
  const means = p.options.find((o) => o.value === a.answer)?.means;
  const said = `${p.question} → ${label}${means ? ` (${means})` : ""}${a.how === "deadline" ? " [no answer in time: my own suggestion]" : ""}`;
  // only a person's answer is product knowledge for the next session; a suggestion taken at the deadline is not
  if (a.how === "answered") rememberAnswer({ question: p.question, answer: `${label}${means ? ` — ${means}` : ""}`, topic: p.topic, session: s.id });
  // the same thing is a question of the product question bank: a plain Yes / No answers it there too
  const bank = a.how === "answered" ? bankMatch(p.question)?.q : null;
  if (bank && bank.options.some((o) => o.toLowerCase() === label.toLowerCase())) answerQuestion(bank.key, [bank.options.find((o) => o.toLowerCase() === label.toLowerCase())!], { from: s.id });
  return said;
}
/** product questions (knowledge/product-questions.md) asked while writing, one before the module it is about */
const BANK_WHILE_WRITING = Number(process.env.SPINE_PRODUCT_ASK_WRITING ?? 2);
/** One question of the product question bank, asked like any other point; a person's answer becomes a product fact. */
async function askBank(s: Session, b: BankQuestion, moduleName: string): Promise<string | null> {
  const labels = b.type === "yn" ? ["Yes", "No", "It depends on the company"] : b.options;
  const options = [...labels.map((label, i) => ({ value: `o${i + 1}`, label, means: "" })), { value: "unsure", label: "I am not sure", means: "I write a case that records what happens." }];
  const guess = b.thinks ? labels.findIndex((l) => l.toLowerCase().startsWith(b.thinks!.toLowerCase().slice(0, 6))) : -1;
  const a = await askAndWait(s, {
    step: "cases", source: "writing", kind: "one", text: b.text,
    why: `About “${b.moduleName}” in Procol — the document does not say. I keep your answer and never ask this again.`,
    options, suggested: guess >= 0 ? `o${guess + 1}` : "unsure", ref: { module: moduleName, topic: b.moduleName, bank: b.key, free: "Or tell me in your own words" },
  }, waitMs(ASK_WAIT_MS));
  if (a.answer === null || a.how !== "answered") return null; // a suggestion taken at the deadline is not product knowledge
  if (a.answer === "unsure") { answerQuestion(b.key, [], { unsure: true, from: s.id }); return null; }
  const label = options.find((o) => o.value === a.answer)?.label;
  const fixed = label === "It depends on the company" ? "Depends on the company" : label;
  if (fixed && b.options.includes(fixed)) answerQuestion(b.key, [fixed], { from: s.id });
  else answerQuestion(b.key, [], { note: a.answer, from: s.id });
  return `${b.text} → ${label ?? a.answer} (confirmed by the tester)`;
}

onAnswer("writing", (_s, q) => (q.skipped ? "Skipped — I went with my suggestion." : "Got it. I use this in the test cases from here on."));

// ── 3. write a module ──────────────────────────────────────────────────────────────────────────────────────────
const WRITE_SYSTEM = `You are a senior QA engineer at Procol writing test cases into the team's sheet, exactly like the examples you are given (same depth, same voice, same columns).

Rules for every case:
- ONE small check. The title says what is checked, in plain words.
- Test Steps: numbered, ONE action a line, as a person does it: "Log in to the buyer portal as …", "Open the project from the Projects list", "Click the "Master QCS" tab", "Type 0 in "Award Quantity"". Use the screen's own labels in double quotes. Never a code word, an API, a status code or a database name.
- Expected Result: what the screen shows — the exact message when the document gives it, the value, the state, who sees what. Never "works correctly".
- Pre-conditions: what must already be true, concrete (which event, in which state, with which numbers, who is logged in). When CASES ALREADY IN THE SHEET lists the case that builds this starting situation, give its ID in "from" — the sheet is a flow, each case starting where an earlier one ended, as the team writes them.
- Use ONLY the company, people, events and values of the worked example. The team's example cases are there for depth and voice: never copy their company, people, event numbers, settings or data.
- Configs Needed: only a setting THIS case needs, by its name and key and value ("In-Principle Approval = On (in_principle_approval_price_recovery)"), or "None". When "THE SETTINGS THIS PART NAMES" is given, use those names and keys exactly, and say "Event template setting: …" for one that sits on the event's template. Never invent a key and never write "key not provided": with no key known, write the name as the document says it and the value. Only settings go here — an approval workflow that must exist ("Approval workflow: a two-step award approval"), a person's permission (User Role) and anything chosen while creating the event (price cap value, decrement, stage dates → Pre-conditions with the exact value) are not settings.
- Test Data: the worked example's concrete values this case uses.
- User Role and Portal: who does it ("Buyer (event owner)", "Vendor (QA_Platform Vendor 1)", "Approver (step 1)") and where ("Buyer portal", "Vendor portal", "Email").
- More than one person in a case (a second buyer, an approver, a vendor after the buyer): User Role names every one of them, and each step done by someone other than the first begins with who does it ("As QA Second Buyer: open the same Purchase Requisition"). Two people acting at the same moment is its own step ("Both click "Create PO" at the same moment"), and the expected result says what each of them then sees.
- Quote ONLY words that stand in the document, in WHAT PROCOL'S CODE SAYS, in WHAT SPINE KNOWS or on THE SCREENS below. A message none of them gives is written without quotes and without inventing its words ("a refusal that names the product code", "the product is not saved").
- PEOPLE: write for the people listed under WHO CAN ACT HERE. A case that needs anyone else (a second buyer, an approver, a read-only user, a developer, another company's buyer) is still written, but its "pre" begins "For a person to check: needs <who>" — it is then given to a person, never to the runner. Never write "supplied", "authorised" or "fixture" for a person or a record: name the person from the list, or say what must be created.
- Sign in ONCE: the sign-in line belongs to the set-up cases. A case whose "from" names an earlier case begins on the screen that case left, with no sign-in line.
- Priority: Critical (money, wrong award or PO, security, data loss), High (main flow), Medium, Low (wording, looks).
- Test Type: Positive, Negative or Edge.
- The Expected Result says only what THIS case checks — take the part of the document's sentence that is about it, not the whole sentence.
- The expected result comes from the document. Where the document says nothing but Procol's own code does (WHAT PROCOL'S CODE SAYS ON THESE SCREENS, below — only a line about the SAME screen and the SAME field or button as the case; a message from another screen or field is not this case's result) or a line confirmed by the team does, the expected result is those exact words — a case that can fail. Where neither says, do what the team does in its own sheets — never a bare "Record what happens": (a) if the title already says what must hold ("Vendor cannot see another vendor's price sheet"), that IS the expected result; (b) otherwise write the two outcomes a tester would accept and the one that is a bug: "Either the app refuses it with a message that names the field, or it saves 7% and shows 7% on the summary and the PDF. It must not save a different rate. (The document does not say which — note it.)" A case must always be able to fail. Offer only outcomes that make sense for that box or button (a number box never "saves abc": there the two are "the box does not take the letters" or "it is refused with a message that names the box").
- The steps go all the way to what the case checks: the last step opens the screen where the result shows (the Purchase Order, the vendor's event page, the approval, the report) or does the final action (Publish Event, Submit, Approve). A case that stops before its outcome cannot fail.
- Where a limit is known (WHAT PROCOL'S CODE SAYS, "try … (allowed) and … (refused)"), the case types exactly those values.
- Write the negative cases of the module first.

Answer JSON only: an array, one object per scenario you were given, in the same order:
[{"scenario":"the tag","title":"…","role":"…","portal":"…","pre":"…","configs":"…","data":"…","steps":["…","…"],"expected":"…","priority":"Critical|High|Medium|Low","type":"Positive|Negative|Edge","prd":"the document's sentence this rests on, or empty","from":"the ID of the case in CASES ALREADY IN THE SHEET whose result this case starts from, or empty"}]`;

async function writeBatch(card: Understanding, o: Outline, m: OutlineModule, batch: OutlineModule["scenarios"], prdParts: string, said: string[], settingsNow: Record<string, unknown> = {}, built: Array<{ id: string; title: string; leaves: string }> = [], ctx: { companyId?: number | null } = {}): Promise<any[]> {
  const q = `${card.title} ${m.name} ${m.scope} ${batch.map((x) => x.title).join(" ")}`;
  await warmKnowledge(q).catch(() => {});
  const ex = houseExamples(q, 3);
  const user = [
    `FEATURE: ${card.title} — ${card.summary}`,
    `MODULE: ${m.name} — ${m.scope}${m.roles.length ? ` (who: ${m.roles.join(", ")})` : ""}`,
    o.setup ? `SET-UP FOR EVERY CASE: ${o.setup}` : "",
    /set-?up/i.test(m.name) ? `THIS IS THE SET-UP MODULE. Each case PREPARES one thing the rest of the sheet starts from; it does not test the feature. Test Steps: how a tester prepares it, with every name and number of the worked example. Expected Result: what now exists, said so a later case can start from it ("QA Counter Offer RFQ is live. Responses shows Vendor 1's bid of INR 100 for 6 pieces."). Test Type is Positive.` : "",
    o.workedExample ? `THE WORKED EXAMPLE (reuse these exact values):\n${o.workedExample}` : "",
    prdParts ? `WHAT THE DOCUMENT SAYS ABOUT THIS MODULE (quote it for expected results):\n${prdParts}` : "",
    (() => { const k = productBrief(q, { k: 4, maxChars: 450, clean: neutral, primerModules: 2 }); return k ? `WHAT SPINE KNOWS ABOUT THESE SCREENS (the buttons' and screens' real names; a line "confirmed by the team" decides the expected result where the document is silent — then write that result, not "Record what happens"):\n${k}` : ""; })(),
    (() => {
      const { lessons } = lessonsFor(q, 4);
      return lessons.length ? `BUGS FOUND BEFORE HERE — when a scenario below is about one of them, its steps must reach that exact situation (these steps reached it) and its expected result is the right behaviour:\n${lessons.map((l) => `- ${l.area}: when ${l.when} → ${l.should}. Steps that reached it: ${l.steps.join(" → ")}`).join("\n")}` : "";
    })(),
    (() => { const r = requiredText(q, undefined, 8); return r ? `WHAT PROCOL'S CODE SAYS ON THESE SCREENS (read from its code; the exact words a person sees — the expected result of a case that leaves one of these empty, or meets the gate):\n${r}` : ""; })(),
    (() => { const c = configsText(`${q}\n${prdParts}`, settingsNow, 8); return c ? `THE SETTINGS THIS PART NAMES (Procol's own name and key, where each is switched, what it does — read from Procol's settings list):\n${c}` : ""; })(),
    built.length ? `CASES ALREADY IN THE SHEET THAT BUILD A STARTING SITUATION (the team's sheets chain their cases: when a case starts from what one of these leaves behind, its Pre-conditions say so and end with that case's ID in brackets — "QA Counter Offer RFQ is live with Vendor 1's quote of 100 (set up in ${built[0].id})". Never describe a starting event no case builds: either point to one of these, or say in Pre-conditions exactly what must be created, with its numbers):\n${[...built.filter((b) => /-SET-/.test(b.id)).slice(0, 8), ...built.filter((b) => !/-SET-/.test(b.id)).slice(-6)].map((b) => `- ${b.id}: ${b.title}${b.leaves ? ` → leaves: ${b.leaves}` : ""}`).join("\n")}` : "",
    said.length ? `THE TESTER TOLD YOU (binding for every case):\n${said.map((x) => `- ${x}`).join("\n")}` : "",
    `WHO CAN ACT HERE (the only people a run can sign in as on this company):\n${peopleText(ctx.companyId)}`,
    (() => { const kn = knowledgeFor(`${q} ${prdParts.slice(0, 3000)}`, 2); return kn.length ? `WHAT THE TEAM KNOWS ABOUT THESE SCREENS (where things are and what the screen says — when the document and this disagree about a menu or a button, this is the screen as it is):\n${knowledgeText(kn).slice(0, 3500)}` : ""; })(),
    (() => { const t = screensText(ctx.companyId); return t ? `THE SCREENS, PHOTOGRAPHED ON THIS COMPANY (the names on them, letter for letter — use these for steps and quotes):\n${t}` : ""; })(),
    card.flows.length ? `THE FLOWS OF THE FEATURE (for the right screens and order):\n${card.flows.filter((f) => !f.skip).slice(0, 14).map((f) => `- ${f.name}: ${f.steps.join(" → ")}`).join("\n")}` : "",
    ex.length ? `THE TEAM'S OWN CASES CLOSEST TO THIS MODULE — copy their depth and voice (not their content):\n${ex.map(houseCaseText).join("\n")}` : "",
    `WRITE THESE ${batch.length} SCENARIOS, one case each, in this order:\n${batch.map((x, i) => `${i + 1}. [${x.type}, ${x.priority}] ${x.tag}: ${x.title}`).join("\n")}`,
  ].filter(Boolean).join("\n\n");
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chat([{ role: "system", content: WRITE_SYSTEM }, { role: "user", content: user }], { tier: "fast", temperature: 0.25, maxTokens: 9000, timeoutMs: 180_000 }).catch(() => "");
    let list: any[] = (() => { const j = jsonOf(raw); return Array.isArray(j) ? j : j && typeof j === "object" ? ((Object.values(j).find(Array.isArray) as any[]) ?? []) : []; })();
    if (!list.length && raw) list = salvage(raw);
    if (list.length) return list;
  }
  return [];
}

// ── the whole sheet ────────────────────────────────────────────────────────────────────────────────────────────
export async function runModuleGeneration(s: Session, card: Understanding, prd: string, depth: Depth, emit: (e: GenEvent) => void, fix?: (row: any) => void): Promise<{ total: number; modules: Array<{ name: string; code: string; count: number }>; asked: number; notes: string[] }> {
  const sheet = `gen-${s.id}`;
  const notes: string[] = [];
  const known = knownWords(prd, s.env?.companyId, card.flows.map((f) => f.steps.join(" ")).join(" "));
  emit({ type: "line", line: `Planning the sheet: modules in the order a person meets them, about ${TARGET[depth]} cases (${depth}).` });
  const env = s.env;
  const place = env ? [`Company: ${env.companyName ?? `company ${env.companyId}`} on ${env.kind === "uat" ? "Procol's UAT (buyer portal cpanel.ag-ri.in, vendor portal vendor-app.ag-ri.in)" : env.url}.`,
    `The people a run can sign in as here (plan the scenarios for them; a scenario that needs anyone else — an approver, a second buyer, a read-only user, a developer — is still planned, named so, and goes to a person):\n${peopleText(env.companyId)}`,
    env.snapshot?.vendors?.names?.length ? `Test vendors that can bid: ${env.snapshot.vendors.names.slice(0, 4).join("; ")}.` : "No test vendor is set up on this company.",
    `The buyer is the company's test buyer (call them "the buyer (event owner)"); approvers and other people are named by their role unless the document names them.`,
    // what this company makes mandatory although the document may never say so (read from its settings in the Where step)
    env.snapshot?.settings?.mandatory?.length ? `\nTHIS COMPANY MAKES THESE MANDATORY (its own settings, switched on — the document may not say so): ${env.snapshot.settings.mandatory.map((m) => `${m.name} — ${m.description}${Array.isArray(m.value) && m.value.length ? ` (${(m.value as unknown[]).slice(0, 6).join(", ")})` : ""}`).join("; ")}. For each one the feature touches: plan a Negative scenario where it is left empty or skipped and the action is refused, and give it in every positive case's steps.` : "",
    (() => { const r = refusalsText(env.snapshot?.settings?.refusing, `${card.title} ${card.summary} ${card.flows.map((x) => x.name).join(" ")}`); return r ? `\nSETTINGS THAT MAKE THE SERVER REFUSE IN THIS FEATURE (read from Procol's code; this company's value now):\n${r}\nWhere the refusal can be met as things stand, plan a Negative scenario that meets it and expects that exact message. Where it needs the setting the other way, a case may name the setting and the value under Configs Needed — never switch it as a step.` : ""; })(),
    (() => { const f = formsText(env.snapshot?.forms, `${card.title} ${card.summary} ${card.flows.map((x) => x.name).join(" ")}`); return f ? `\nTHIS COMPANY'S OWN FORMS (its templates — the document may not list these fields): \n${f}\nA required field left empty must be refused (a Negative scenario per field the feature touches); every positive case fills it with a real value.` : ""; })(),
  ].join(" ") : "";
  // what Procol's code makes a person fill in on these screens, whatever the company (the document may not say so)
  const req = requiredText(`${card.title} ${card.summary} ${card.flows.map((x) => x.name).join(" ")}`);
  const placeAndRequired = place + (req ? `\nWHAT PROCOL'S CODE MAKES MANDATORY HERE (the words a person sees when it is left empty; read from the code, not the document):\n${req}\nA Negative case may leave ONE of these empty and expect that exact message (or check a greyed-out control stays greyed out while its condition holds); every Positive case fills them all and meets each gate first, so a step that skips one is wrong.` : "");
  const settingsNow = (env?.snapshot?.settings as any)?.key ?? {};
  const docSettings = configsText(prd, settingsNow, 12);   // the settings the document names: Procol's own name, key, and whether it is the company's or the event template's
  const docReq = requiredAgainstCodeText(prd);   // the document's required fields, each against the code's own check
  const task = String((s as any).intake?.brief ?? "").trim();
  const o = await outlineFor(card, prd, depth, placeAndRequired + (docSettings ? `\nTHE SETTINGS THE DOCUMENT NAMES (Procol's own name and key; a setting on the event's template is switched on the template, not in the company's settings — plan one scenario with it On and one with it Off where the document says both matter):\n${docSettings}` : "") + (docReq ? `\n${docReq}` : ""), task);
  if (!o.modules.length) throw new Error("I could not plan the modules just now (the model gave no usable outline). Try again in a minute.");
  // a typed task is not padded toward a feature sheet's size (16 Dec 2026)
  const more = task ? 0 : await topUp(card, o, depth);
  const off = focusFilter(card, o);
  if (off.length) emit({ type: "line", line: `${off.length} planned scenario(s) were about a screen the feature only passes through, not about the feature — left out: ${off.slice(0, 3).map((t) => `“${t.slice(0, 60)}”`).join(", ")}${off.length > 3 ? "…" : ""}.` });
  if (more) emit({ type: "line", line: `Added ${more} more scenario(s) where the plan was thin.` });
  // the gap lens: the second places the same thing shows, and the shapes a writer never varies by default
  const lens = await lensPass(card, o).catch(() => ({ added: 0, uncovered: [] as string[], covered: [] as string[] }));
  if (lens.added) emit({ type: "line", line: `The gap lens added ${lens.added} scenario(s) the plan had missed: ${lens.uncovered.slice(0, 6).join(", ")}${lens.uncovered.length > 6 ? "…" : ""}.` });
  else if (lens.covered.length) emit({ type: "line", line: `The gap lens found every relevant second place and data shape already planned (${lens.covered.length} items).` });
  // the inputs a tester always tries on a field and the plan left out (zero, a negative number, capital letters, the field left as it opens …)
  const tried = addVariants(o.modules);
  if (tried.length) emit({ type: "line", line: `Added ${tried.length} input(s) the plan had not tried (${[...new Set(tried.map((t) => `"${t.field}"`))].slice(0, 4).join(", ")}).` });
  emit({ type: "line", line: `Planned ${o.modules.length} modules, ${o.modules.reduce((n, m) => n + m.scenarios.length, 0)} cases; ${o.open.length} point(s) the document leaves open.` });
  updateSession(s, (f) => { (f as any).outline = { at: new Date().toISOString(), depth, prefix: o.prefix, setup: o.setup, workedExample: o.workedExample, modules: o.modules.map((m) => ({ name: m.name, code: m.code, scope: m.scope, scenarios: m.scenarios.length })), open: o.open }; });
  const doc = prdIndex(prd);
  const said = [...(card.said ?? [])];
  const askMax = ASK_MAX[depth];
  let asked = 0;
  let bankAsked = 0;
  const featureModules = modulesOf(`${card.title}. ${card.summary} ${card.features.map((f) => f.name).join(". ")}`, 4);
  const answeredBy = [card.summary, ...card.rules.map((r) => r.text), ...prd.split(/\n+/).filter((l) => l.trim().length > 20).slice(0, 400)];
  const already = sheetCases(sheet);
  const seen = new Set(already.map((c) => c.title.toLowerCase()));
  const done: Array<{ name: string; code: string; count: number }> = [];
  // the cases that build something later cases start from: the set-up module's, then each module's positive cases as they are written
  const built: Array<{ id: string; title: string; leaves: string }> = already.filter((c: any) => /set-?up/i.test(String(c.module ?? ""))).map((c: any) => ({ id: c.id, title: c.title, leaves: String(c.expected ?? "").slice(0, 140) }));
  let total = 0;
  for (const m of o.modules) {
    // the open points of this module, asked now — one at a time
    for (const p of o.open.filter((x) => x.module === m.n)) {
      if (asked >= askMax) break;
      asked++;
      const ans = await askPoint(s, p, m.name, emit).catch(() => null);
      if (ans) said.push(ans);
    }
    // one product question the document does not answer, when this module is about a part of Procol spine has a gap in
    if (asked < askMax && bankAsked < BANK_WHILE_WRITING) {
      const about = `${m.name}. ${m.scope} ${m.scenarios.map((x) => x.title).join(". ")}`;
      // only about the feature's own part of Procol (its first module) — the rest is answered on the page "Product questions"
      const b = modulesOf(about, 3).includes(featureModules[0]) ? openQuestionsFor(about, 1, { answeredBy, modules: featureModules.slice(0, 1) })[0] : undefined;
      if (b && (b.type === "yn" || b.type === "one") && !o.open.some((p) => bankMatch(p.question)?.q.key === b.key)) {
        asked++; bankAsked++;
        const ans = await askBank(s, b, m.name).catch(() => null);
        if (ans) said.push(ans);
      }
    }
    emit({ type: "section-start", kind: "module" as any, basis: m.name, planned: m.scenarios.length, label: m.name.replace(/^\d+\.\s*/, ""), how: m.scope } as any);
    const parts = doc.search(`${m.name} ${m.scope} ${m.scenarios.map((x) => `${x.tag} ${x.title}`).join(" ")}`, 4).map((p) => `[part ${p.n}${p.heading ? ` — ${p.heading}` : ""}] ${p.text}`).join("\n");
    // negative first, as the team writes them
    const order = [...m.scenarios].sort((a, b) => (a.type === "Negative" ? 0 : a.type === "Edge" ? 1 : 2) - (b.type === "Negative" ? 0 : b.type === "Edge" ? 1 : 2));
    const batches: Array<typeof order> = [];
    for (let i = 0; i < order.length; i += BATCH) batches.push(order.slice(i, i + BATCH));
    const got: any[][] = new Array(batches.length);
    for (let i = 0; i < batches.length; i += 2) await Promise.all(batches.slice(i, i + 2).map(async (b, k) => { got[i + k] = await writeBatch(card, o, m, b, parts, said, settingsNow, built, { companyId: s.env?.companyId }); }));
    let n = 0;
    const rows = got.flatMap((list, bi) => list.map((c: any, ci: number) => ({ c, plan: batches[bi][ci] })));
    const written: any[] = [];
    for (const { c, plan } of rows) {
      const title = clean(c?.title) || plan?.title || "";
      const steps = stepsOf(c?.steps);
      if (!title || steps.length < 2 || !clean(c?.expected) || seen.has(title.toLowerCase())) continue;
      seen.add(title.toLowerCase());
      n++; total++;
      // settings by Procol's own name; a value typed on the event itself moves to Pre-conditions, where the starting event is described
      const cfg = namedConfigs(clean(c?.configs) || "None");
      const preWith = (pre: string) => (cfg.onEvent.length && !cfg.onEvent.every((x) => pre.toLowerCase().includes(x.toLowerCase())) ? `${pre === "-" ? "" : `${pre.replace(/\s*\.?\s*$/, "")}. `}On the event: ${cfg.onEvent.join("; ")}.` : pre);
      // the words a case may quote, the people the run has, one sign-in per sheet (wordsOnScreen.ts)
      const from = clean(c?.from);
      const role = clean(c?.role) || m.roles[0] || "Buyer";
      const other = /set-?up/i.test(m.name) ? null : needsAnotherPerson(role, s.env?.companyId);
      const pre0 = chained(preWith(clean(c?.pre) || "-"), from, built);
      const steps2 = dropSignIn(steps, !!from && !/set-?up/i.test(m.name));
      const exp = unquoteUnknown(settleExpected({ title, expected: clean(c?.expected), steps: steps2 }).expected, known);
      if (exp.dropped.length) notes.push(`${m.name}: quotes dropped around words the document does not give — ${exp.dropped.slice(0, 2).map((x) => `“${x.slice(0, 50)}”`).join(", ")}`);
      const row = {
        id: `${o.prefix}-${m.code}-${String(n).padStart(3, "0")}`, module: m.name, scenario: words(c?.scenario) || plan?.tag || "", title,
        role, portal: clean(c?.portal) || "Buyer portal", preconditions: other ? forPerson(pre0, other) : pre0,
        configs: cfg.text, testData: clean(c?.data) || "-", steps: steps2, expected: exp.text,
        priority: prio(c?.priority ?? plan?.priority), testType: ttype(c?.type ?? plan?.type),
        why: `Module “${m.name}”: ${plan?.title ?? title}`, source: `module: ${m.name}`, layer: "ui" as const,
        ...(clean(c?.prd) ? { prdRef: clean(c.prd) } : {}),
      };
      fix?.(row);
      written.push(row);
      // what this case leaves behind can be the start of a later one (set-up cases always; elsewhere the positive ones)
      if (/set-?up/i.test(m.name) || row.testType === "Positive") built.push({ id: row.id, title: row.title, leaves: row.expected.slice(0, 140) });
      emit({ type: "case", row } as any);
    }
    if (written.length) addSheetCases(written.map((r) => ({ ...r, status: "", reference: `generated for session ${s.id}; ${r.source}` })) as any, sheet);
    const note = n < m.scenarios.length ? `${n} of ${m.scenarios.length} planned came back usable` : undefined;
    if (note) notes.push(`${m.name}: ${note}`);
    done.push({ name: m.name, code: m.code, count: n });
    emit({ type: "section-done", kind: "module" as any, count: n, existing: 0, note } as any);
  }
  return { total, modules: done, asked, notes };
}

/** The case this one starts from, said the team's way at the end of its Pre-conditions: "… (set up in COFR-SET-002)". Only an ID of a case that is really in the sheet. */
export function chained(pre: string, from: string, built: Array<{ id: string }>): string {
  const id = (from.match(/[A-Z]{2,6}-[A-Z0-9]{2,6}-\d{3}/) ?? [])[0];
  if (!id || !built.some((b) => b.id === id) || pre.includes(id)) return pre;
  return `${pre === "-" ? "" : pre.replace(/\s*\.?\s*$/, "")} (set up in ${id})`.trim();
}

/** for scripts/rewrite-trial.ts only: one batch, written exactly as the sheet's own loop asks for it */
export async function __writeBatch(card: Understanding, o: Outline, m: OutlineModule, batch: OutlineModule["scenarios"], prd: string, settingsNow: Record<string, unknown>, built: Array<{ id: string; title: string; leaves: string }>, companyId?: number | null): Promise<any[]> {
  const parts = prdIndex(prd).search(`${m.name} ${m.scope} ${m.scenarios.map((x) => `${x.tag} ${x.title}`).join(" ")}`, 4).map((p) => `[part ${p.n}${p.heading ? ` — ${p.heading}` : ""}] ${p.text}`).join("\n");
  return writeBatch(card, o, m, batch, parts, card.said ?? [], settingsNow, built, { companyId });
}

/** for the dry-run script only: one module's first batch, written as the sheet would get it */
export async function __writeOne(card: Understanding, o: Outline, m: OutlineModule, prd: string): Promise<any[]> {
  const parts = prdIndex(prd).search(`${m.name} ${m.scope} ${m.scenarios.map((x) => `${x.tag} ${x.title}`).join(" ")}`, 4).map((p) => `[part ${p.n}${p.heading ? ` — ${p.heading}` : ""}] ${p.text}`).join("\n");
  return writeBatch(card, o, m, m.scenarios.slice(0, BATCH), parts, card.said ?? []);
}
