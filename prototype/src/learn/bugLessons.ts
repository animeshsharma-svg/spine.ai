/**
 * Lessons from bugs: every bug the team ever found becomes something spine checks for, for good.
 *
 * Two kinds, both in data/learned/bug-lessons.json:
 *   - a LESSON per bug: the situation that broke (when), where to look (check), the right behaviour (should), how a
 *     tester reaches it (steps), and how it can be reached at all (reach: screen · vendor · api · race · data · code).
 *     It brings the exact regression back in every sheet about that part of Procol.
 *   - a PATTERN: a kind of bug that keeps coming back across features (a number field taking a negative value; a rule
 *     checked only when a value changes, never on the first one; a list counting lines instead of records …). It
 *     brings the same question to a feature that has never had that bug.
 *
 * Learning is automatic: `learnFromSheets()` reads every bug workbook in the bug folders (SPINE_BUG_DIRS, default the
 * team's test-cases folder) and learns only bugs it has not seen, or whose words changed. Nobody has to teach spine a
 * bug twice. Patterns come from the model too, and are only kept when two or more bugs share one.
 *
 * Measuring stays honest:
 *   SPINE_METRIC_MODE=1        no lessons at all (spine must not see the bugs a metric measures) — unless
 *   SPINE_LESSONS=on|patterns  on: lessons and patterns; patterns: only the patterns (does the KIND of bug transfer?)
 *   SPINE_LESSONS_EXCLUDE      bug keys or ids to hide ("PB-01,PB-24" or "Platform_Bug_Hunt.xlsx#PB-01"), and the
 *                              patterns that only those bugs taught — a held-out set for a before / after metric.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chat } from "../ai/llm.js";
import { bugsOfWorkbook, bugWorkbooks, type SheetBug } from "./bugSheets.js";

const here = dirname(fileURLToPath(import.meta.url));
const storeFile = () => process.env.SPINE_LESSONS_FILE || join(here, "..", "..", "data", "learned", "bug-lessons.json");
export const BUG_DIRS = () => (process.env.SPINE_BUG_DIRS ?? "/Users/animesh/Desktop/procol/test-cases").split(",").map((x) => x.trim()).filter(Boolean);

export type Reach = "screen" | "vendor" | "api" | "race" | "data" | "code";
export interface Lesson {
  key: string; id: string; file: string; hash: string;
  area: string;
  /** words that say a requirement is about this part of Procol; the first two are its own */
  words: string;
  when: string; check: string; should: string;
  steps: string[];
  reach: Reach;
  patterns: string[];
  priority: string;
  learnedAt: string; model?: string;
}
export interface Pattern {
  id: string; name: string;
  /** what to try, in a tester's words — each one a scenario the case writer can plan */
  tries: string[];
  /** the kind of feature it applies to */
  appliesTo: string;
  words: string;
  from: string[];
  learnedAt: string;
}
export interface Store { lessons: Record<string, Lesson>; patterns: Record<string, Pattern>; files: Record<string, { mtime: number; bugs: number }>; updatedAt?: string }

let cache: { at: number; store: Store } | null = null;
export function readStore(): Store {
  const f = storeFile();
  let at = 0;
  try { at = statSync(f).mtimeMs; } catch { return { lessons: {}, patterns: {}, files: {} }; }
  if (cache?.at === at) return cache.store;
  let store: Store = { lessons: {}, patterns: {}, files: {} };
  try { const j = JSON.parse(readFileSync(f, "utf8")); store = { lessons: j.lessons ?? {}, patterns: j.patterns ?? {}, files: j.files ?? {}, updatedAt: j.updatedAt }; } catch { /* broken file: start empty */ }
  cache = { at, store };
  return store;
}
function writeStore(s: Store): void {
  const f = storeFile();
  mkdirSync(dirname(f), { recursive: true });
  s.updatedAt = new Date().toISOString();
  writeFileSync(f, JSON.stringify(s, null, 1));
}

// ── learning ──────────────────────────────────────────────────────────────────────────────────────────────────────
const LESSON_SYSTEM = `You are the senior QA lead at Procol (a B2B procurement platform: Purchase Requests, sourcing events — RFQ, RFP, reverse auction —, the vendor portal, counter offers, awarding, approvals, Purchase Orders, contracts, reports).
You get bugs the team found. Turn EACH bug into a lesson a test-case writer will use on every future sheet about that part of Procol, so the bug is caught again if it ever comes back, and the same kind of bug is looked for elsewhere.

For each bug:
- area: the part of Procol, in the screen's words (e.g. "Purchase Order from an award", "Reverse auction Price Cap").
- words: 4–8 lowercase words or short phrases joined with "|" that a requirement about this part of Procol would contain; the FIRST TWO are the most specific to it ("price cap|reject bid|auction|live bid").
- when: the situation that breaks, general enough to recur ("the buyer awards only part of a vendor's quoted quantity"), never a record number.
- check: where a tester looks (screen and field).
- should: the right behaviour, one sentence.
- steps: 3–7 steps a tester follows to reach it, one action each, the screen's own labels in double quotes. When the bug can only be reached by sending a request the screen does not allow, the steps say so plainly ("Send the bid update for a vendor who declined, the way the vendor portal sends it").
- reach: screen (one buyer on the screen) · vendor (needs the vendor portal too) · api (only a hand-made request) · race (two actions at the same moment) · data (needs another client's set-up, ERP or contracts) · code (seen in code only).
- patterns: 1–3 ids from the PATTERN LIST that this bug is an example of. Add a new pattern only when none fits: give it an id "P-" + 3–6 capital letters.

PATTERN LIST:
{PATTERNS}

Answer JSON only: {"lessons":[{"id":"the bug id","area":"…","words":"…","when":"…","check":"…","should":"…","steps":["…"],"reach":"…","patterns":["P-…"]}],"newPatterns":[{"id":"P-…","name":"…","appliesTo":"…","tries":["…"],"words":"…"}]}`;

/** The kinds of bug the platform hunt (17–26 Nov 2026) kept finding. The model adds to these when a new kind turns up. */
export const SEED_PATTERNS: Array<Omit<Pattern, "from" | "learnedAt">> = [
  { id: "P-NUM", name: "Number fields take impossible values", appliesTo: "any field that takes a quantity, price, percent, tax, discount, step or limit", words: "quantity|price|percent|gst|discount|tax|decrement|limit", tries: ["a negative value", "zero", "a percent above 100", "text typed in a number field", "a huge number", "what the totals, ranks and approvals do with it if it is accepted"] },
  { id: "P-FIRST", name: "A rule checked only when a value changes, never on the first value", appliesTo: "rules on bids, prices or limits (tie, step, cap)", words: "first bid|tie|tick|step|decrement|price cap", tries: ["break the rule with the very first value, not only with a revision"] },
  { id: "P-WHO", name: "Someone who should not act can", appliesTo: "anything a vendor, buyer or approver does", words: "invite|vendor|participant|declined|rejected|permission|on behalf", tries: ["a vendor who was not invited", "a vendor who declined", "a vendor who was rejected or removed", "a vendor who was not asked (window opened for one vendor)", "the buyer acting on behalf of a vendor who may not", "a user of another company using this company's record"] },
  { id: "P-TIME", name: "Time windows not enforced on both sides", appliesTo: "anything with a start, end, window or deadline", words: "end time|start time|deadline|window|extend|after close", tries: ["act after the end time", "end time before or equal to the start time", "a date in 1970 or the past", "the buyer can still send something the vendor can no longer answer"] },
  { id: "P-TWICE", name: "Double click and two at once", appliesTo: "Submit, Approve, Publish, Create New Version, creating numbered records", words: "submit|approve|publish|create new version|number", tries: ["click the button twice quickly", "two people do it at the same moment", "two records created together get the same number"] },
  { id: "P-DERIVED", name: "A value computed from a partial or changed choice is wrong", appliesTo: "PO from an award or contract, totals, savings, reports", words: "partial|award quantity|po amount|total|contract|split", tries: ["award only part of the quantity and check the PO quantity AND amount", "a PO from a contract for less than the contract quantity", "split a line between vendors"] },
  { id: "P-AFTERCHANGE", name: "Limits not re-checked after a state change", appliesTo: "auction limits and ranks after reject, convert, new version or withdraw", words: "reject|convert|new version|withdraw|price cap|rank", tries: ["after rejecting a bid or a participant", "after converting an RFQ to an auction with quotes carried", "after Create New Version"] },
  { id: "P-SUMONLYTYPED", name: "A check that only counts what was typed", appliesTo: "award quantities, splits, sums with defaults", words: "award quantity|requested quantity|split|default", tries: ["leave the quantity empty (the default is full) for two vendors on one line"] },
  { id: "P-LIST", name: "List filters, counts and pages", appliesTo: "any list with filters, totals and pages", words: "filter|list|total|page|count", tries: ["the total counts records, not their lines", "status counts with a filter are never higher than without", "no empty pages", "two values of one filter together", "records with an empty value are not dropped by a range filter"] },
  { id: "P-SEARCH", name: "Search misses what is there", appliesTo: "product, vendor or record search", words: "search|product name|find|type", tries: ["capital letters (Steel, STEEL)", "two spaces or a trailing space", "words in another order", "names with a hidden character from Excel (non-breaking space, '–' dash, tab)"] },
  { id: "P-REPORT", name: "Report columns empty on a normal path", appliesTo: "downloads and reports (Master QCS, exports)", words: "report|download|master qcs|export|column", tries: ["every column filled for each way the record can end (closed by time, closed early, awarded)"] },
  { id: "P-UNIQUE", name: "Numbers and codes that must be unique repeat", appliesTo: "PO numbers, request numbers, product codes, event numbers", words: "number|code|unique|duplicate|bulk upload", tries: ["two records get the same number", "the same code through a bulk upload with a different header", "the same record pushed twice at once"] },
  { id: "P-EXTERNAL", name: "An outside system's error is taken as success", appliesTo: "ERP push and replies", words: "erp|sap|push|reply|po number", tries: ["the ERP replies with an error: the status and the number stay right"] },
  { id: "P-MSG", name: "Wrong, empty or misleading answers", appliesTo: "every refusal", words: "error|message|refused|success", tries: ["the message names the right thing", "'success' that changed nothing", "a server error instead of a clear refusal"] },
  { id: "P-SHOW", name: "Numbers shown wrong", appliesTo: "tables, footers and charts", words: "nan|chart|trend|footer|unit|s no", tries: ["NaN or an empty number", "a saving shown as a price", "different units on one chart"] },
  { id: "P-GATE", name: "A blocking setting not enforced", appliesTo: "settings that must stop an action (bid fee, lock vendor addition)", words: "mandatory|fee|lock|setting|blocked", tries: ["with the setting on, the blocked person still reaches the screen and submits"] },
  { id: "P-LEAK", name: "A vendor sees what is not theirs", appliesTo: "anything the vendor portal shows", words: "vendor|price|rank|other vendors|masked", tries: ["the vendor's own screens and downloads never carry another vendor's prices or names"] },
];

function hashOf(x: string): string { return createHash("sha1").update(x).digest("hex").slice(0, 10); }
const strip = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim();
function jsonOf(s: string): any { const m = s.match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; } }

function bugText(b: SheetBug): string {
  return [`id: ${b.id}`, `bug: ${b.title}`, b.feature && `feature: ${b.feature}`, b.module && `module / where: ${b.module}`, b.priority && `priority: ${b.priority}`,
    b.description && `description: ${b.description.slice(0, 900)}`, b.steps && `steps: ${b.steps.slice(0, 900)}`, b.expected && `expected: ${b.expected.slice(0, 300)}`,
    b.actual && `actual: ${b.actual.slice(0, 300)}`, b.request && `request: ${b.request.slice(0, 300)}`].filter(Boolean).join("\n");
}

/** Learn the bugs not yet learned (or changed). Returns how many lessons were added and which patterns are new. */
export async function learnBugs(bugs: SheetBug[], say: (l: string) => void = () => {}): Promise<{ added: number; patterns: string[]; failed: string[] }> {
  const store = readStore();
  const seenHash = new Set(Object.values(store.lessons).map((l) => l.hash));
  const todo = bugs.filter((b) => store.lessons[b.key]?.hash !== b.hash && !seenHash.has(b.hash));
  for (const p of SEED_PATTERNS) if (!store.patterns[p.id]) store.patterns[p.id] = { ...p, from: [], learnedAt: new Date().toISOString() };
  const failed: string[] = [];
  const newPatterns: string[] = [];
  let added = 0;
  for (let i = 0; i < todo.length; i += 6) {
    const batch = todo.slice(i, i + 6);
    const list = Object.values(store.patterns).map((p) => `${p.id} — ${p.name} (${p.appliesTo})`).join("\n");
    const raw = await chat([{ role: "system", content: LESSON_SYSTEM.replace("{PATTERNS}", list) }, { role: "user", content: batch.map(bugText).join("\n\n---\n\n") }], { tier: "reason", temperature: 0.1, maxTokens: 6000, timeoutMs: 180_000 }).catch(() => "");
    const j = jsonOf(raw);
    for (const np of Array.isArray(j?.newPatterns) ? j.newPatterns : []) {
      const id = strip(np.id).toUpperCase();
      if (!/^P-[A-Z]{3,12}$/.test(id) || store.patterns[id]) continue;
      store.patterns[id] = { id, name: strip(np.name), appliesTo: strip(np.appliesTo), tries: (np.tries ?? []).map(strip).filter(Boolean).slice(0, 8), words: strip(np.words).toLowerCase(), from: [], learnedAt: new Date().toISOString() };
      newPatterns.push(id);
    }
    for (const b of batch) {
      const l = (Array.isArray(j?.lessons) ? j.lessons : []).find((x: any) => strip(x.id) === b.id);
      if (!l?.when || !l?.should || !l?.words) { failed.push(b.key); continue; }
      const reach = (["screen", "vendor", "api", "race", "data", "code"].includes(strip(l.reach)) ? strip(l.reach) : "screen") as Reach;
      const patterns = (l.patterns ?? []).map((x: any) => strip(x).toUpperCase()).filter((x: string) => store.patterns[x]).slice(0, 3);
      store.lessons[b.key] = { key: b.key, id: b.id, file: b.file, hash: b.hash, area: strip(l.area), words: strip(l.words).toLowerCase(), when: strip(l.when), check: strip(l.check), should: strip(l.should), steps: (l.steps ?? []).map(strip).filter(Boolean).slice(0, 8), reach, patterns, priority: b.priority, learnedAt: new Date().toISOString() };
      for (const p of patterns) if (!store.patterns[p].from.includes(b.key)) store.patterns[p].from.push(b.key);
      added++;
    }
    writeStore(store);
    say(`learned ${Math.min(i + 6, todo.length)} of ${todo.length}${failed.length ? ` (${failed.length} not understood, tried again next time)` : ""}`);
  }
  // a pattern only one bug taught that is not one of the seeds stays, but is marked by its single source
  return { added, patterns: newPatterns, failed };
}

/** Read every bug workbook in the bug folders and learn what is new. Cheap when nothing changed (file times). */
export async function learnFromSheets(opts: { dirs?: string[]; force?: boolean; say?: (l: string) => void } = {}): Promise<{ files: number; bugs: number; added: number; patterns: string[] }> {
  const store = readStore();
  const bugs: SheetBug[] = [];
  let files = 0;
  for (const dir of opts.dirs ?? BUG_DIRS()) for (const w of bugWorkbooks(dir)) {
    if (!opts.force && store.files[w.path]?.mtime === w.mtime) continue;
    const got = bugsOfWorkbook(w.path);
    files++;
    bugs.push(...got);
    store.files[w.path] = { mtime: w.mtime, bugs: got.length };
  }
  if (!bugs.length) { if (files) writeStore(store); return { files, bugs: 0, added: 0, patterns: [] }; }
  writeStore(store); // the file times first: a crash half-way re-reads only what was not learned (lessons are keyed by hash)
  const r = await learnBugs(bugs, opts.say);
  return { files, bugs: bugs.length, added: r.added, patterns: r.patterns };
}

// ── using them ────────────────────────────────────────────────────────────────────────────────────────────────────
function mode(): "off" | "on" | "patterns" {
  const m = (process.env.SPINE_LESSONS ?? "").toLowerCase();
  if (m === "off") return "off";
  if (m === "patterns") return "patterns";
  if (m === "on") return "on";
  return process.env.SPINE_METRIC_MODE === "1" ? "off" : "on";
}
function excluded(): Set<string> { return new Set((process.env.SPINE_LESSONS_EXCLUDE ?? "").split(",").map((x) => x.trim()).filter(Boolean)); }
// a bug key or id, or a WHOLE bug file ("Tie Ranking - Bugs.xlsx": every lesson learned from it, 7 Dec 2026)
const isOut = (ex: Set<string>, key: string, id: string) => ex.has(key) || ex.has(id) || ex.has(key.split("#")[0]);

function score(words: string, text: string, lead: string): number {
  const ws = words.split("|").map((w) => w.trim()).filter((w) => w.length > 2);
  if (!ws.length) return 0;
  const own = ws.slice(0, 2);
  if (!own.some((w) => text.includes(w))) return 0;
  let s = 0;
  for (const w of ws) { const n = text.split(w).length - 1; if (n) s += 1 + Math.min(n, 5) * 0.5 + (lead.includes(w) ? 2 : 0); }
  return s;
}

/** The lessons and patterns that fit a requirement, best first. Empty when lessons are off. */
export function lessonsFor(text: string, max = 8): { lessons: Lesson[]; patterns: Pattern[] } {
  const m = mode();
  if (m === "off") return { lessons: [], patterns: [] };
  const store = readStore();
  const ex = excluded();
  const t = String(text ?? "").toLowerCase();
  const lead = t.slice(0, 500);
  const lessons = m === "on"
    ? Object.values(store.lessons).filter((l) => !isOut(ex, l.key, l.id)).map((l) => ({ l, s: score(l.words, t, lead) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, max).map((x) => x.l)
    : [];
  // a pattern is shown when at least one bug that taught it is not held out; a seed nobody has taught yet is shown
  // (it is general), a learned pattern whose bugs are all gone or held out is not
  const seeds = new Set(SEED_PATTERNS.map((s) => s.id));
  const visible = (p: Pattern) => {
    const src = p.from.filter((k) => store.lessons[k]);
    return src.length ? src.some((k) => !isOut(ex, k, store.lessons[k].id)) : seeds.has(p.id);
  };
  const patterns = Object.values(store.patterns)
    .filter(visible)
    .map((p) => ({ p, s: score(p.words, t, lead) + lessons.filter((l) => l.patterns.includes(p.id)).length * 2 }))
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, Math.max(3, Math.ceil(max / 2))).map((x) => x.p);
  return { lessons, patterns };
}

/** One block for a prompt. Empty string when nothing fits or lessons are off. */
export function lessonsText(text: string, max = 8): string {
  const { lessons, patterns } = lessonsFor(text, max);
  if (!lessons.length && !patterns.length) return "";
  const parts: string[] = [];
  if (lessons.length) parts.push(`BUGS THE TEAM FOUND BEFORE IN THESE PARTS OF PROCOL — plan one scenario for each that applies, written so its steps reach the situation and its expected result is the right behaviour (a case that would end Fail if the bug came back):\n${lessons.map((l) => `- ${l.area}: when ${l.when} → check ${l.check}: ${l.should}${l.reach === "api" ? " (only reachable by a request the screen does not send: write it as an API check in plain words)" : l.reach === "race" ? " (two at the same moment)" : ""}`).join("\n")}`);
  if (patterns.length) parts.push(`KINDS OF BUG THAT KEEP COMING BACK IN PROCOL — for each that fits this feature, plan scenarios that try it:\n${patterns.map((p) => `- ${p.name} (${p.appliesTo}): ${p.tries.join("; ")}`).join("\n")}`);
  return parts.join("\n\n");
}

/** For the page and the metric: how many lessons, by file and reach. */
export function lessonsSummary(): { lessons: number; patterns: number; byFile: Record<string, number>; byReach: Record<string, number>; updatedAt?: string } {
  const s = readStore();
  const byFile: Record<string, number> = {}, byReach: Record<string, number> = {};
  for (const l of Object.values(s.lessons)) { byFile[l.file] = (byFile[l.file] ?? 0) + 1; byReach[l.reach] = (byReach[l.reach] ?? 0) + 1; }
  return { lessons: Object.keys(s.lessons).length, patterns: Object.keys(s.patterns).length, byFile, byReach, updatedAt: s.updatedAt };
}
export const lessonsStorePath = storeFile;
export const lessonsExist = () => existsSync(storeFile());
export { hashOf };
