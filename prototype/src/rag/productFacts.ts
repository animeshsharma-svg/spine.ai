/**
 * PRODUCT FACTS — what the team CONFIRMED about Procol, one tap at a time.
 *
 *   questionBank()      the questions of knowledge/product-questions.md, module by module (Signing in … How the team tests)
 *   answerQuestion()    a tester's tap on the page "Product questions" → kept in data/learned/product-facts.json
 *   factsFor(text)      the confirmed facts of the modules a requirement touches, as lines for a prompt — they win over
 *                       every other note, and spine never asks what they answer
 *   beliefsFor(text)    what spine thinks but nobody confirmed yet (read from the code and live runs) — said as such
 *   openQuestionsFor()  the unanswered questions closest to a requirement — asked in the chat, a few per session
 *
 * No model: the same answer every time.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const BANK = join(here, "..", "..", "knowledge", "product-questions.md");
/** data/learned/product-facts.json (this machine only); the unit tests point it at a scratch file */
const factsFile = () => process.env.SPINE_FACTS_FILE || join(here, "..", "..", "data", "learned", "product-facts.json");

export type QType = "yn" | "one" | "multi" | "text";
export interface BankQuestion { key: string; module: string; moduleName: string; n: number; type: QType; text: string; options: string[]; thinks?: string }
export interface BankModule { code: string; name: string; match: RegExp | null; questions: BankQuestion[] }
export interface FactAnswer { key: string; module: string; question: string; type: QType; /** the options picked ("Yes"; several for a checklist); [] with unsure=true for "Not sure" */ answer: string[]; unsure?: boolean; note?: string; at: string; from?: string }

export const YN = ["Yes", "No", "Depends on the company"];
const norm = (s: string) => String(s ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
export const keyOf = (code: string, question: string) => `${code}-${createHash("sha1").update(norm(question)).digest("hex").slice(0, 8)}`;

// ── the bank ──────────────────────────────────────────────────────────────────────────────────────────────────
let bankCache: { at: number; list: BankModule[] } | null = null;
export function questionBank(): BankModule[] {
  if (!existsSync(BANK)) return [];
  const at = statSync(BANK).mtimeMs;
  if (bankCache?.at === at) return bankCache.list;
  const list: BankModule[] = [];
  let cur: BankModule | null = null;
  for (const line of readFileSync(BANK, "utf8").split(/\r?\n/)) {
    const h = line.match(/^##\s+([A-Z]{2,4})\s*·\s*(.+)$/);
    if (h) { cur = { code: h[1], name: h[2].trim(), match: null, questions: [] }; list.push(cur); continue; }
    if (!cur) continue;
    const m = line.match(/^match:\s*(.+)$/);
    if (m) { try { cur.match = new RegExp(`(?:^|[^a-z])(?:${m[1].trim()})`, "i"); } catch { cur.match = null; } continue; }
    if (!line.startsWith("- ")) continue;
    const cells = line.slice(2).split("|").map((x) => x.trim());
    const type = cells[0] as QType;
    if (!["yn", "one", "multi", "text"].includes(type) || !cells[1]) continue;
    let thinks: string | undefined;
    const rest = cells.slice(2).filter((c) => { if (c.startsWith("=>")) { thinks = c.slice(2).trim(); return false; } return !!c; });
    const options = type === "yn" ? YN : type === "text" ? [] : (rest[0] ?? "").split(";").map((x) => x.trim()).filter(Boolean);
    cur.questions.push({ key: keyOf(cur.code, cells[1]), module: cur.code, moduleName: cur.name, n: cur.questions.length + 1, type, text: cells[1], options, ...(thinks ? { thinks } : {}) });
  }
  bankCache = { at, list };
  return list;
}
export const bankQuestion = (key: string) => questionBank().flatMap((m) => m.questions).find((q) => q.key === key);

// ── the answers ───────────────────────────────────────────────────────────────────────────────────────────────
let factCache: { at: number; file: string; map: Record<string, FactAnswer> } | null = null;
export function factAnswers(): Record<string, FactAnswer> {
  const f = factsFile();
  let at = 0;
  try { at = statSync(f).mtimeMs; } catch { return {}; }
  if (factCache?.at === at && factCache.file === f) return factCache.map;
  let map: Record<string, FactAnswer> = {};
  try { const j = JSON.parse(readFileSync(f, "utf8")); if (j && typeof j === "object" && !Array.isArray(j)) map = j; } catch { map = {}; }
  factCache = { at, file: f, map };
  return map;
}
function saveFacts(map: Record<string, FactAnswer>): void {
  const f = factsFile();
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(map, null, 1));
  factCache = null;
}
/** A tester's answer. `answer` = the options picked; "Not sure" is kept (so it is not asked again) but is no fact. */
export function answerQuestion(key: string, answer: string[], opts: { note?: string; unsure?: boolean; from?: string } = {}): FactAnswer | null {
  const q = bankQuestion(key);
  if (!q) return null;
  const picked = (answer ?? []).map((x) => String(x).trim()).filter(Boolean);
  const valid = q.type === "text" ? picked.slice(0, 1).map((x) => x.slice(0, 120)) : picked.filter((x) => q.options.includes(x) || (q.type === "multi" && x === "None of these"));
  const unsure = !!opts.unsure || (!valid.length && !opts.note?.trim());
  const a: FactAnswer = { key, module: q.module, question: q.text, type: q.type, answer: unsure ? [] : valid, ...(unsure ? { unsure: true } : {}), ...(opts.note?.trim() ? { note: opts.note.trim().slice(0, 400) } : {}), at: new Date().toISOString(), ...(opts.from ? { from: opts.from } : {}) };
  saveFacts({ ...factAnswers(), [key]: a });
  return a;
}
export function clearAnswer(key: string): void {
  const map = { ...factAnswers() };
  delete map[key];
  saveFacts(map);
}

// ── an answer as one plain sentence ──────────────────────────────────────────────────────────────────────────
const said = (q: BankQuestion, a: FactAnswer): string => {
  const note = a.note ? ` (${a.note})` : "";
  if (a.unsure || (!a.answer.length && !a.note)) return "";
  if (q.type === "yn") {
    const v = a.answer[0];
    if (v === "Depends on the company") return `It depends on the company's settings — find out which way the test company has it before testing${note}.`;
    return v ? `${v}${note}.` : `${a.note}.`;
  }
  if (q.type === "multi") {
    const yes = a.answer.filter((x) => x !== "None of these");
    const no = q.options.filter((o) => !yes.includes(o));
    return `${yes.length ? `Yes: ${yes.join(", ")}.` : "None of them."}${no.length && yes.length ? ` Not: ${no.join(", ")}.` : ""}${note}`;
  }
  return a.answer[0] ? `${a.answer[0]}${note}.` : `${a.note}.`;
};
export interface Fact { key: string; module: string; moduleName: string; question: string; says: string; line: string; confirmed: boolean; at?: string }
/**
 * The bug-finding metric (SPINE_METRIC_MODE=1) measures spine without anything written by someone who knew the bugs.
 * The question bank was written after the 17–26 Nov bug hunt, and some of its questions name the very situation a
 * bug lives in ("Can the same event be awarded twice in full?"). So in metric mode spine neither asks bank questions
 * nor uses its unconfirmed guesses; only answers a person gave (confirmed facts) are kept.
 */
const metricMode = () => process.env.SPINE_METRIC_MODE === "1";
/** every confirmed fact (a tester answered), then every belief (spine thinks, nobody confirmed) — no beliefs in metric mode */
export function allFacts(): Fact[] {
  const ans = factAnswers();
  const out: Fact[] = [];
  for (const m of questionBank()) for (const q of m.questions) {
    const a = ans[q.key];
    if (a) { const s = said(q, a); if (s) out.push({ key: q.key, module: m.code, moduleName: m.name, question: q.text, says: s, line: `[${m.name}] ${q.text} — ${s}`, confirmed: true, at: a.at }); continue; }
    if (q.thinks && !metricMode()) out.push({ key: q.key, module: m.code, moduleName: m.name, question: q.text, says: `${q.thinks}.`, line: `[${m.name}] ${q.text} — ${q.thinks}.`, confirmed: false });
  }
  return out;
}

// ── which modules a text is about ────────────────────────────────────────────────────────────────────────────
/** words every requirement uses — on their own they do not say which module it is about */
const COMMON = new Set(["vendor", "supplier", "bid", "event", "user", "product", "template", "report", "email", "mail", "test", "project", "rfq", "items", "quantity", "role", "setting", "access", "field", "column", "response", "quote", "rank", "location", "participant", "approval", "approve", "reject", "award", "download", "bug", "team", "admin", "member", "notification", "stage", "round", "draft", "title", "sheet", "terms", "conditions", "delivery", "payment", "match", "category", "unit", "seller"]);
let altCache: Map<string, Array<{ re: RegExp; w: number }>> | null = null;
function alts(m: BankModule): Array<{ re: RegExp; w: number }> {
  altCache ??= new Map();
  const key = `${m.code}|${m.match?.source ?? ""}`;
  let a = altCache.get(key);
  if (!a) {
    const src = m.match?.source.replace(/^\(\?:\^\|\[\^a-z\]\)\(\?:/, "").replace(/\)$/, "") ?? "";
    a = src.split("|").filter(Boolean).map((x) => { const bare = x.replace(/\\b/g, "").trim(); return { re: new RegExp(`(?:^|[^a-z])(?:${x})`, "gi"), w: COMMON.has(bare) ? 0.25 : /[ -]/.test(bare) ? 2 : 1 }; });
    altCache.set(key, a);
  }
  return a;
}
/**
 * Module codes a text touches, most-mentioned first. A module's own words count ("counter offer" twice, "surrogate"
 * once); words every requirement uses ("vendor", "bid") count a quarter; the title and summary (the first 600
 * characters) count three times more.
 */
export function modulesOf(text: string, max = 6): string[] {
  const t = String(text ?? "").toLowerCase();
  const lead = t.slice(0, 600);
  const hits: Array<[string, number]> = [];
  for (const m of questionBank()) {
    if (!m.match || m.code === "TST") continue;
    let n = 0;
    for (const a of alts(m)) n += a.w * (Math.min(6, (t.match(a.re) ?? []).length) + 3 * Math.min(3, (lead.match(a.re) ?? []).length));
    if (n >= 2) hits.push([m.code, n]);
  }
  return hits.sort((a, b) => b[1] - a[1]).slice(0, max).map(([c]) => c);
}

const words = (s: string) => new Set(norm(s).split(" ").filter((w) => w.length > 3));
const overlap = (a: Set<string>, b: Set<string>) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n; };

/** The confirmed facts of the modules a requirement touches, closest first — lines for a prompt ("" when there are none). */
export function factsFor(text: string, max = 40): string {
  const mods = modulesOf(text);
  const tw = words(text);
  const facts = allFacts().filter((f) => f.confirmed && (mods.includes(f.module) || overlap(words(f.question), tw) >= 3));
  return facts.map((f) => ({ f, n: overlap(words(f.question), tw) + (mods.indexOf(f.module) === 0 ? 2 : mods.includes(f.module) ? 1 : 0) }))
    .sort((a, b) => b.n - a.n).slice(0, max).map((x) => `- ${x.f.line}`).join("\n");
}
/** What spine thinks about these modules but nobody confirmed yet. */
export function beliefsFor(text: string, max = 14): string {
  const mods = modulesOf(text, 4);
  const tw = words(text);
  return allFacts().filter((f) => !f.confirmed && mods.includes(f.module)).map((f) => ({ f, n: overlap(words(f.question), tw) }))
    .sort((a, b) => b.n - a.n).slice(0, max).map((x) => `- ${x.f.line}`).join("\n");
}
const stem = (w: string) => { for (const suf of ["ings", "ing", "ies", "es", "ed", "s"]) if (w.length > suf.length + 3 && w.endsWith(suf)) return w.slice(0, -suf.length) + (suf === "ies" ? "y" : ""); return w; };
const stems = (s: string) => new Set(norm(s).split(" ").filter((w) => w.length > 2 && !SMALL.has(w)).map(stem));
/**
 * The same thing said in other words (8 Dec 2026): a question asks "can the maker take back a request that is waiting?"
 * and the document says "the initiator can recall a pending request" — one sentence answers the other, so the words
 * are read as one before they are compared. Only the product's own synonyms, never anything that changes the meaning.
 */
const SYN: Array<[RegExp, string]> = [
  [/\b(maker|requester|requestor|creator|raiser|submitter|owner of the request)\b/g, "initiator"],
  [/\b(take back|takes back|taken back|withdraw|withdraws|withdrawn|cancel the request|pull back|pulls back)\b/g, "recall"],
  [/\b(waiting|awaiting|open|in progress|not yet (approved|decided|answered))\b/g, "pending"],
  [/\b(approver|approvers|approving person|the person who approves)\b/g, "approver"],
  [/\b(turn down|turned down|turns down|decline|declines|declined|refuse|refuses|refused)\b/g, "reject"],
  [/\b(okay|ok|accept|accepts|accepted|sign off|signs off|signed off)\b/g, "approve"],
  [/\b(supplier|suppliers|seller|sellers|bidder|bidders|participant|participants)\b/g, "vendor"],
  [/\b(quote|quotes|quoted|offer|offers|offered)\b/g, "bid"],
  [/\b(grey(ed)?( |-)?out|disabled|not clickable|cannot be clicked|inactive)\b/g, "greyed"],
  [/\b(message|toast|tooltip|error text|notice)\b/g, "message"],
  [/\b(mandatory|compulsory|needed|must be given|must be filled)\b/g, "required"],
  [/\b(remark|remarks|comment|comments|note|reason)\b/g, "reason"],
];
const canon = (s: string) => { let t = String(s ?? "").toLowerCase(); for (const [re, to] of SYN) t = t.replace(re, to); return t; };
const SMALL = new Set(["the", "and", "for", "can", "does", "that", "with", "from", "are", "was", "has", "have", "must", "may", "when", "what", "which", "who", "how", "many", "one", "than", "this", "their", "they", "its", "not", "any", "all", "some", "more", "most", "into", "after", "before", "while", "once"]);
/**
 * The unanswered questions closest to a requirement — never one a tester marked "Not sure", and never one the
 * document itself answers: a question whose words are (mostly) in one sentence of `answeredBy` (the document's
 * rules) is not a gap. What spine has no idea about comes before what it only wants confirmed.
 */
export function openQuestionsFor(text: string, k = 3, opts: { answeredBy?: string[]; modules?: string[] } = {}): BankQuestion[] {
  if (metricMode()) return []; // the bank's questions were written by someone who knew the bugs the metric measures
  const ans = factAnswers();
  const mods = opts.modules ?? modulesOf(text, 5);
  const tw = stems(text);
  const sentences = (opts.answeredBy ?? []).flatMap((x) => String(x).split(/(?<=[.!?;])\s+/)).map((x) => stems(canon(x))).filter((x) => x.size >= 3);
  // one sentence, or two next to each other (a rule and its exception are often two sentences)
  const said = sentences.flatMap((r, i) => (i + 1 < sentences.length ? [r, new Set([...r, ...sentences[i + 1]])] : [r]));
  const told = (q: BankQuestion) => { const qs = stems(canon(q.text)); if (qs.size < 3) return false; return said.some((r) => { let n = 0; for (const w of qs) if (r.has(w)) n++; return n / qs.size >= 0.6; }); };
  return questionBank().flatMap((m) => m.questions).filter((q) => !ans[q.key] && mods.includes(q.module))
    .map((q) => { let n = 0; for (const w of stems(q.text)) if (tw.has(w)) n++; return { q, n: n * 2 + (5 - mods.indexOf(q.module)) * 0.2 + (q.thinks ? 0 : 1.5) }; })
    .filter((x) => x.n >= 3.5 && !told(x.q)).sort((a, b) => b.n - a.n).slice(0, k).map((x) => x.q);
}
/** A bank question that asks the same thing as a question spine is about to ask — with its answer when there is one. */
export function bankMatch(question: string): { q: BankQuestion; fact: Fact | null } | null {
  const want = words(question);
  if (want.size < 3) return null;
  let best: { q: BankQuestion; n: number } | null = null;
  for (const q of questionBank().flatMap((m) => m.questions)) {
    const have = words(q.text);
    const n = overlap(want, have) / Math.max(3, Math.min(want.size, have.size));
    if (n >= 0.75 && (!best || n > best.n)) best = { q, n };
  }
  if (!best) return null;
  return { q: best.q, fact: allFacts().find((f) => f.key === best!.q.key && f.confirmed) ?? null };
}

export function bankProgress(): { total: number; answered: number; unsure: number; modules: Array<{ code: string; name: string; total: number; answered: number }> } {
  const ans = factAnswers();
  const modules = questionBank().map((m) => ({ code: m.code, name: m.name, total: m.questions.length, answered: m.questions.filter((q) => ans[q.key]).length }));
  return { total: modules.reduce((n, m) => n + m.total, 0), answered: modules.reduce((n, m) => n + m.answered, 0), unsure: Object.values(ans).filter((a) => a.unsure).length, modules };
}
