/**
 * PRODUCT KNOWLEDGE (RAG) — look things up before asking or guessing.
 *
 *   productSearch(q)   the pieces of Procol knowledge that best fit a question: the team's own cases ("house"), the Notion
 *                      knowledge base and product notes ("product"), what the tester said in the working chats ("chat"),
 *                      and what testers answered spine before ("answer"). Built by scripts/build_product_rag.py.
 *   houseExamples(q)   the team's own hand-written cases closest to a module — the examples of depth and voice the case
 *                      writer copies (In-Principle Approval, Serial bidding, Tie ranking, PO Amendment, …).
 *   prdIndex(text)     the uploaded document itself, cut by headings and paragraphs, searchable the same way, so every
 *                      module is written from the document's own sentences (fields, limits, messages), not a summary.
 *   rememberAnswer()   what a tester answered spine — kept, and found by the next session that needs it.
 *
 *   productBrief(text) everything spine knows about a requirement, as one block for a prompt: what the team CONFIRMED
 *                      (the page "Product questions"), what spine believes but nobody confirmed, the product primer of
 *                      the modules it touches, and what the search found.
 *
 * How a piece is found (no model, no budget, the same answer every time):
 *   1. words — BM25, a word in a title counting three times, in a module / feature name twice (the builder);
 *   2. Procol's own word-pairs — "supplier" finds "vendor", "negotiation" finds "counter offer", "L1" finds "rank";
 *   3. two words that stand together in the question and in the piece lift it ("price cap", "counter offer");
 *   4. a piece that covers more of the question's own words is lifted;
 *   5. meaning — when data/rag/product-vectors.bin is built with the gateway's embedder and the question was warmed
 *      (warmKnowledge), a piece that says it in other words is lifted; with no vectors or no gateway, 1–4 still work;
 *   6. what the team confirmed comes first; near-copies of a piece already picked are dropped.
 * `npm run rag:eval` scores it on questions with a known answer (scripts/rag-eval.ts).
 *
 * SPINE_METRIC_MODE=1 leaves out the bug-hunt shelf (it names the bugs the bug-finding metric measures) and the
 * session answers learned since the metric's PRDs were frozen. What the team confirmed on "Product questions" stays in:
 * it is product knowledge a tester has, not a bug.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { allFacts, beliefsFor, factsFor, modulesOf, questionBank } from "./productFacts.js";

const here = dirname(fileURLToPath(import.meta.url));
const INDEX = join(here, "..", "..", "data", "rag", "product-index.json");
/** data/learned/product-answers.json (this machine only); the unit tests point it at a scratch file */
const answersFile = () => process.env.SPINE_ANSWERS_FILE || join(here, "..", "..", "data", "learned", "product-answers.json");

export type Shelf = "house" | "product" | "chat" | "bug-hunt" | "answer";
/** SPINE_RAG_PLAIN=1: words only, as before 30 Nov 2026 (kept to compare against in rag:eval) */
const plain = () => process.env.SPINE_RAG_PLAIN === "1";
export interface KnowledgeHit { shelf: Shelf; kind: string; source: string; title: string; text: string; score: number; meta?: HouseCase }
export interface HouseCase { id: string; feature: string; module: string; scenario: string; title: string; role: string; portal: string; pre: string; configs: string; data: string; steps: string; expected: string; priority: string; type: string }

// ── the same words as the builder (build_product_rag.py `tokens`) ────────────────────────────────────────────
const STOP = new Set(`a an the and or of to in on at for by with from is are was were be been it its this that these those as if then than
so not no yes do does did can could should would will shall may might must has have had i you we they he she them our your their
my me us what which who whom when where why how all any each every some more most other such only own same too very just also
into out up down over under again once here there about after before while during per via`.split(/\s+/));
export function tokens(t: string): string[] {
  const out: string[] = [];
  for (let w of String(t ?? "").toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    if (w.length < 2 || STOP.has(w)) continue;
    for (const suf of ["ings", "ing", "ies", "es", "ed", "s"]) {
      if (w.length > suf.length + 3 && w.endsWith(suf)) { w = w.slice(0, -suf.length) + (suf === "ies" ? "y" : ""); break; }
    }
    out.push(w);
  }
  return out;
}

interface Index { n: number; avgdl: number; lens: number[]; docs: Array<Omit<KnowledgeHit, "score">>; post: Record<string, Array<[number, number]>> }
let cache: { at: number; idx: Index } | null = null;
function index(): Index | null {
  if (!existsSync(INDEX)) return null;
  const at = statSync(INDEX).mtimeMs;
  if (!cache || cache.at !== at) cache = { at, idx: JSON.parse(readFileSync(INDEX, "utf8")) as Index };
  return cache.idx;
}
export const productIndexReady = () => !!index();

function bm25(q: string[] | Map<string, number>, post: (w: string) => Array<[number, number]> | undefined, n: number, lens: number[], avgdl: number, idfOf?: (w: string, df: number) => number): Map<number, number> {
  const k1 = 1.2, b = 0.75;
  const score = new Map<number, number>();
  const terms: Array<[string, number]> = q instanceof Map ? [...q] : [...new Set(q)].map((w) => [w, 1]);
  for (const [w, weight] of terms) {
    const p = post(w);
    if (!p?.length) continue;
    const idf = idfOf ? idfOf(w, p.length) : Math.log(1 + (n - p.length + 0.5) / (p.length + 0.5));
    for (const [i, tf] of p) score.set(i, (score.get(i) ?? 0) + weight * idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * lens[i]) / avgdl))));
  }
  return score;
}

// ── Procol's own word-pairs: a tester's word finds the product's word ───────────────────────────────────────
const PAIRS: string[][] = [
  ["vendor", "supplier", "seller", "participant", "bidder"],
  ["bid", "quote", "quotation", "offer"],
  ["counter", "negotiation", "negotiate"],
  ["po", "purchase order"],
  ["pr", "requisition", "purchase request", "indent"],
  ["qcs", "comparison", "compare", "comparative"],
  ["fee", "pay", "paid", "payment"],
  ["mandatory", "required", "compulsory", "must"],
  ["remark", "remarks", "comment", "reason", "note"],
  ["award", "awarding", "proposal", "winner", "allot"],
  ["approval", "approver", "approve", "workflow"],
  ["tnc", "terms", "clause", "conditions"],
  ["surrogate", "behalf", "add bid"],
  ["withdraw", "cancel", "cancelled", "withdrawn"],
  ["extend", "extension", "more time"],
  ["amend", "amendment", "version"],
  ["mask", "masked", "masking", "hidden", "hide"],
  ["onboarding", "onboard", "registration", "prospect"],
  ["revalidation", "re validation", "revalidate"],
  ["schedule", "duration", "timing", "window"],
  ["rank", "ranking", "l1", "lowest"],
  ["cap", "ceiling", "ceil"],
  ["tick", "decrement", "step"],
  ["location", "plant", "hub", "site"],
  ["email", "mail", "notification"],
  ["grn", "goods receipt", "receipt"],
  ["asn", "shipment", "dispatch"],
  ["invoice", "bill"],
  ["reject", "refuse", "decline"],
  ["message", "error", "toast", "tooltip"],
  ["auto", "automatic", "automatically", "itself"],
  ["buyer", "purchaser"],
  ["told", "notified", "informed"],
  ["secret", "hidden", "masked"],
  ["greyed", "disabled", "inactive"],
  ["tie", "tied", "equal"],
  ["principle", "ipa"],
  ["rfp", "technical", "assessment"],
  ["erfx", "project", "stage", "round"],
  ["japanese", "knockout"],
  ["forward", "sell"],
  ["reverse", "buy"],
  ["boq", "bill quantities"],
  ["sap", "erp"],
  ["delegate", "delegation"],
  ["escalation", "escalate", "overdue"],
  ["template", "column", "field"],
  ["revoke", "take back"],
  ["revise", "revision", "change", "modify", "edit"],
  ["evaluator", "evaluation", "score"],
  ["savings", "saving", "reference price"],
];
let pairMap: Map<string, Set<string>> | null = null;
function pairs(): Map<string, Set<string>> {
  if (pairMap) return pairMap;
  pairMap = new Map();
  for (const group of PAIRS) {
    const stems = group.map((g) => tokens(g));
    for (const a of stems) { if (a.length !== 1) continue; const set = pairMap.get(a[0]) ?? new Set<string>(); for (const b of stems) if (b !== a) for (const w of b) if (w !== a[0]) set.add(w); pairMap.set(a[0], set); }
  }
  return pairMap;
}
const PAIR_WEIGHT = Number(process.env.SPINE_RAG_PAIR ?? 0.5);
/** the question's own words at full weight, their Procol pairs at half */
function weighted(qt: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const w of qt) m.set(w, 1);
  if (plain()) return m;
  for (const w of qt) for (const x of pairs().get(w) ?? []) if (!m.has(x)) m.set(x, PAIR_WEIGHT);
  return m;
}
const bigrams = (ts: string[]) => { const s = new Set<string>(); for (let i = 0; i + 1 < ts.length; i++) s.add(`${ts[i]} ${ts[i + 1]}`); return s; };
/** how much a piece is lifted for holding the question's word-pairs side by side and for covering its words */
function lift(qt: string[], qb: Set<string>, title: string, text: string): number {
  const dt = tokens(`${title} ${text}`);
  const have = new Set(dt);
  const db = bigrams(dt);
  let together = 0;
  for (const b of qb) if (db.has(b)) together++;
  const own = [...new Set(qt)];
  // a word counts as covered when the piece says it, or (a little less) says its Procol pair: "supplier" ↔ "vendor"
  const covered = own.reduce((n, w) => n + (have.has(w) ? 1 : [...(pairs().get(w) ?? [])].some((x) => have.has(x)) ? 0.8 : 0), 0) / Math.max(1, own.length);
  const inTitle = own.filter((w) => tokens(title).includes(w)).length / Math.max(1, own.length);
  return 1 + 0.18 * Math.min(4, together) + 0.5 * covered * covered + 0.2 * inTitle;
}
const jaccard = (a: Set<string>, b: Set<string>) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n / Math.max(1, a.size + b.size - n); };

const metricMode = () => process.env.SPINE_METRIC_MODE === "1";

// ── meaning: vectors of every piece (scripts/build_product_vectors.ts, the local model — no budget) ─────────────
const VECTORS = join(here, "..", "..", "data", "rag", "product-vectors.bin");
interface Vecs { n: number; dims: number; data: Float32Array; embedder: string }
let vecCache: { key: string; v: Vecs | null } | null = null;
/** the vectors, only when they were built for the index in use (another build's vectors point at other pieces) */
function vectors(): Vecs | null {
  const idx = index() as (Index & { builtAt?: string }) | null;
  if (!idx || plain() || process.env.SPINE_RAG_MEANING === "0") return null;
  let key = "";
  try { key = `${statSync(VECTORS).mtimeMs}|${idx.builtAt}`; } catch { return null; }
  if (vecCache?.key === key) return vecCache.v;
  let v: Vecs | null = null;
  try {
    const meta = JSON.parse(readFileSync(VECTORS.replace(/\.bin$/, ".json"), "utf8"));
    // Scored 30 Nov 2026 on 70 questions (npm run rag:eval) — first hit / first three / first five:
    //   no vectors 80 / 94 / 94 · the gateway's embedder 81 / 93 / 96 · the local model 86 / 90 / 93.
    // So the gateway's vectors are used; the local model's only when asked for (SPINE_RAG_MEANING=1): it has to earn its place.
    const wanted = !String(meta.embedder).startsWith("local:") || process.env.SPINE_RAG_MEANING === "1";
    if (wanted && meta.indexBuiltAt === idx.builtAt && meta.n === idx.n) { const buf = readFileSync(VECTORS); v = { n: meta.n, dims: meta.dims, embedder: meta.embedder, data: new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4) }; }
  } catch { v = null; }
  vecCache = { key, v };
  return v;
}
const qvec = new Map<string, Float32Array>();
const qkey = (q: string) => q.replace(/\s+/g, " ").trim().slice(0, 600);
/**
 * Work out the MEANING of the questions about to be looked up (the local model; ~30 ms each, kept). After this,
 * productSearch / productBrief for the same text also find pieces that say it in other words. Without it — or
 * without the vectors file — the search is by words and Procol's word-pairs only, and still works.
 */
export async function warmKnowledge(...texts: string[]): Promise<void> {
  const v = vectors();
  if (!v) return;
  const { embedFor } = await import("./embedder.js");
  for (const t of texts) {
    const k = qkey(t);
    if (!k || qvec.has(k)) continue;
    const e = await embedFor(v.embedder, k).catch(() => null);
    if (e && e.length === v.dims) qvec.set(k, Float32Array.from(e));
    if (qvec.size > 400) qvec.delete(qvec.keys().next().value as string);
  }
  // what the team confirmed must be findable by meaning too, or a lifted piece of the index would pass it
  await warmFacts(v).catch(() => {});
}
/** the meaning of each confirmed fact, belief and session answer (by its text), worked out with the same embedder as the index */
const fvec = new Map<string, Float32Array>();
async function warmFacts(v: Vecs): Promise<void> {
  const texts = [...allFacts().map((f) => f.line), ...answers().map((a) => `${a.question} — the tester answered: ${a.answer}`)].filter((x) => !fvec.has(x)).slice(0, 800);
  if (!texts.length) return;
  const { embedFor, embedMany, embedderId } = await import("./embedder.js");
  if (embedderId() === v.embedder) { const got = await embedMany(texts).catch(() => [] as number[][]); got.forEach((e, i) => { if (e?.length === v.dims) fvec.set(texts[i], Float32Array.from(e)); }); return; }
  for (const x of texts.slice(0, 60)) { const e = await embedFor(v.embedder, x).catch(() => null); if (e && e.length === v.dims) fvec.set(x, Float32Array.from(e)); }
}
/** how much meaning adds to words (0 = words only) */
const MEANING = Number(process.env.SPINE_RAG_MEANING_WEIGHT ?? 1);

const SHELF_WEIGHT: Record<Shelf, number> = { answer: 1, house: 1, product: 1, chat: 0.85, "bug-hunt": 0.85 };

/** The best pieces of product knowledge for a question. `shelves` limits where to look (default: all but the bug-hunt shelf in metric mode). */
export function productSearch(q: string, opts: { k?: number; shelves?: Shelf[]; minScore?: number } = {}): KnowledgeHit[] {
  const k = opts.k ?? 6;
  const allowed = new Set<Shelf>(opts.shelves ?? ["house", "product", "chat", "bug-hunt", "answer"]);
  if (metricMode()) allowed.delete("bug-hunt");
  const qt = tokens(q);
  const qw = weighted(qt);
  const qb = bigrams(qt);
  let hits: KnowledgeHit[] = [];
  let meaning: { qv: Float32Array; top: number; span: number; dims: number } | null = null;
  const FLOOR = 0.3; // below this two texts are about different things
  const idx = index();
  const mainIdf = (w: string, dfSmall: number, nSmall: number) => {
    const p = idx?.post[w];
    // a word's rarity is judged on the whole knowledge, not on the handful of answers (else every word of a lone answer is "rare")
    return p?.length && idx ? Math.log(1 + (idx.n - p.length + 0.5) / (p.length + 0.5)) : Math.log(1 + (nSmall - dfSmall + 0.5) / (dfSmall + 0.5)) + 2;
  };
  if (idx) {
    const s = bm25(qw, (w) => idx.post[w], idx.n, idx.lens, idx.avgdl);
    // leave-one-out: SPINE_RAG_EXCLUDE="In_Principle_Approval_Test_Cases.xlsx,…" hides those sheets (to compare spine's sheet
    // for a document with the team's own sheet for it, spine must not see that sheet)
    const hide = (process.env.SPINE_RAG_EXCLUDE ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    const ok = (i: number) => { const d = idx.docs[i]; return allowed.has(d.shelf) && !hide.some((h) => d.source.toLowerCase().includes(h)); };
    // meaning: when this question's vector is known (warmKnowledge), a piece close in meaning is lifted, and the
    // closest ones join even with no word in common
    const v = vectors();
    const qv = v ? qvec.get(qkey(q)) : undefined;
    if (v && qv && MEANING > 0) {
      const top = Math.max(...s.values(), 1e-9);
      meaning = { qv, top, span: 0.05, dims: v.dims };
      const cos = new Float32Array(v.n);
      let best = 0;
      for (let i = 0; i < v.n; i++) { let d = 0; const o = i * v.dims; for (let j = 0; j < v.dims; j++) d += qv[j] * v.data[o + j]; cos[i] = d; if (d > best && ok(i)) best = d; }
      const span = Math.max(0.05, best - FLOOR);
      meaning.span = span;
      const near = [...cos.keys()].filter((i) => cos[i] > FLOOR && ok(i)).sort((a, b) => cos[b] - cos[a]).slice(0, 60);
      for (const i of near) if (!s.has(i)) s.set(i, 0);
      for (const [i, sc] of s) { const m = Math.max(0, cos[i] - FLOOR) / span; s.set(i, sc + MEANING * top * m); }
    }
    for (const [i, sc] of s) { if (ok(i)) { const d = idx.docs[i]; hits.push({ ...d, score: sc * (plain() ? 1 : SHELF_WEIGHT[d.shelf]) }); } }
  }
  if (allowed.has("answer")) {
    // (a) what the team confirmed on "Product questions", and what spine believes; (b) what testers answered in sessions
    const small: Array<{ kind: string; source: string; title: string; text: string; weight: number }> = [];
    if (!plain()) for (const f of allFacts()) small.push({ kind: f.confirmed ? "confirmed-fact" : "belief", source: f.confirmed ? "confirmed by the team" : "spine believes (not confirmed)", title: f.question, text: f.line, weight: f.confirmed ? 1.8 : 1.05 });
    for (const a of answers().filter((x) => !metricMode() || !x.afterFreeze)) small.push({ kind: "tester-answer", source: a.session ?? "a tester", title: a.question, text: `${a.question} — the tester answered: ${a.answer}`, weight: 1.5 });
    if (small.length) {
      // a short answer is also findable by the other word for each of its words ("vendor" answers a question about a "supplier")
      const docs = small.map((a) => { const own = tokens(`${a.title} ${a.title} ${a.text}`); return plain() ? own : [...own, ...new Set(own.flatMap((w) => [...(pairs().get(w) ?? [])]))]; });
      const post = new Map<string, Array<[number, number]>>();
      docs.forEach((d, i) => { const tf = new Map<string, number>(); for (const w of d) tf.set(w, (tf.get(w) ?? 0) + 1); for (const [w, c] of tf) post.set(w, [...(post.get(w) ?? []), [i, c]]); });
      const avg = docs.reduce((n, d) => n + d.length, 0) / docs.length;
      const lex = bm25(qw, (w) => post.get(w), docs.length, docs.map((d) => d.length), avg, plain() ? undefined : (w, df) => mainIdf(w, df, docs.length));
      small.forEach((a, i) => {
        let sc = lex.get(i) ?? 0;
        const fv = meaning ? fvec.get(a.text) : undefined;
        if (meaning && fv) { let d = 0; for (let j = 0; j < meaning.dims; j++) d += meaning.qv[j] * fv[j]; if (d > FLOOR) sc += MEANING * meaning.top * Math.min(1.2, (d - FLOOR) / meaning.span); }
        if (sc > 0) hits.push({ shelf: "answer", kind: a.kind, source: a.source, title: a.title, text: a.text, score: sc * a.weight });
      });
    }
  }
  hits.sort((a, b) => b.score - a.score);
  if (plain()) return hits.filter((h) => h.score >= (opts.minScore ?? 0)).slice(0, k);
  // the best 80 are read again: words side by side, how much of the question a piece covers
  hits = hits.slice(0, Math.max(80, k * 4)).map((h) => ({ ...h, score: h.score * lift(qt, qb, h.title, h.text) })).sort((a, b) => b.score - a.score);
  // near-copies of a piece already picked are dropped; one source/title gives at most three
  const out: KnowledgeHit[] = [];
  const sets: Array<Set<string>> = [];
  const per = new Map<string, number>();
  for (const h of hits) {
    if (h.score < (opts.minScore ?? 0)) break;
    const key = `${h.source}|${h.shelf === "house" ? h.meta?.module ?? "" : h.title}`;
    const cap = h.shelf === "house" ? 4 : 3;
    if ((per.get(key) ?? 0) >= cap && k <= 60) continue;
    const set = new Set(tokens(`${h.title} ${h.text}`));
    if (k <= 60 && sets.some((s) => jaccard(s, set) > 0.8)) continue;
    out.push(h); sets.push(set); per.set(key, (per.get(key) ?? 0) + 1);
    if (out.length >= k) break;
  }
  return out;
}

/** The team's own cases closest to a module (one per title, at most `k`), for the case writer to copy depth and voice from. */
export function houseExamples(q: string, k = 4): HouseCase[] {
  const seen = new Set<string>();
  const out: HouseCase[] = [];
  for (const h of productSearch(q, { k: k * 4, shelves: ["house"] })) {
    if (!h.meta || seen.has(h.meta.title)) continue;
    seen.add(h.meta.title);
    out.push(h.meta);
    if (out.length >= k) break;
  }
  return out;
}

const labelOf = (h: KnowledgeHit) => h.kind === "confirmed-fact" ? "confirmed by the team" : h.kind === "belief" ? "spine believes, not confirmed" : h.shelf === "answer" ? "a tester answered"
  : h.kind === "message" ? "the app's own message" : h.kind === "product-fact" ? "read from the product" : h.shelf === "product" ? "product knowledge" : "the team's notes";
/** A few lines of product knowledge for a prompt, each with where it comes from. "" when nothing fits. */
export function knowledgeLines(q: string, k = 5, maxChars = 700): string {
  return productSearch(q, { k, shelves: ["product", "chat", "answer", "bug-hunt"] })
    .map((h) => `- [${labelOf(h)}: ${h.title.slice(0, 90)}] ${h.text.replace(/\s+/g, " ").slice(0, maxChars)}`)
    .join("\n");
}

// ── the product primer: what is always true about a module (prompts/product-primer.md) ───────────────────────
const PRIMER = join(here, "..", "..", "prompts", "product-primer.md");
let primerCache: { at: number; parts: Map<string, string> } | null = null;
function primer(): Map<string, string> {
  let at = 0;
  try { at = statSync(PRIMER).mtimeMs; } catch { return new Map(); }
  if (primerCache?.at === at) return primerCache.parts;
  const parts = new Map<string, string>();
  for (const block of readFileSync(PRIMER, "utf8").split(/\n(?=## [A-Z]{2,4} · )/)) { const m = block.match(/^## ([A-Z]{2,4}) · (.+)\n([\s\S]*)$/); if (m) parts.set(m[1], `${m[2].trim()}:\n${m[3].trim()}`); }
  primerCache = { at, parts };
  return parts;
}
/** the primer of the modules a text touches (at most `max` modules) */
export function primerFor(text: string, max = 4): string {
  const p = primer();
  return modulesOf(text, max).map((c) => p.get(c)).filter(Boolean).join("\n\n");
}

/**
 * Everything spine knows about a requirement, as one block for a prompt, strongest first. `clean` strips client
 * names and record numbers from the looked-up lines (the case writer must not copy them).
 */
export function productBrief(text: string, opts: { k?: number; maxChars?: number; clean?: (s: string) => string; primerModules?: number } = {}): string {
  const clean = opts.clean ?? ((s: string) => s);
  const facts = factsFor(text, 40);
  const beliefs = beliefsFor(text, 14);
  const prim = primerFor(text, opts.primerModules ?? 4);
  const found = clean(productSearch(text, { k: opts.k ?? 8, shelves: ["product", "chat", "bug-hunt", "answer"] }).filter((h) => h.kind !== "confirmed-fact" && h.kind !== "belief")
    .map((h) => `- [${labelOf(h)}: ${h.title.slice(0, 90)}] ${h.text.replace(/\s+/g, " ").slice(0, opts.maxChars ?? 500)}`).join("\n"));
  return [
    facts ? `CONFIRMED BY THE TEAM — these are right. Use them. Never ask what they answer, never write a case that expects the opposite. If the document says the opposite of one, that is the one thing to ask about:\n${facts}` : "",
    prim ? `HOW THESE PARTS OF PROCOL WORK (the team's primer — use its words for screens and buttons):\n${prim}` : "",
    beliefs ? `WHAT SPINE BELIEVES BUT NOBODY HAS CONFIRMED (read from the code and from live runs; use it, and when a case stands on one of these alone, say so in the case's pre-conditions):\n${beliefs}` : "",
    found ? `LOOKED UP IN PROCOL'S PRODUCT KNOWLEDGE FOR THIS (each line says where it comes from; "the team's notes" are weaker than "product knowledge"):\n${found}` : "",
  ].filter(Boolean).join("\n\n");
}
/** how much spine holds — for the page "Product questions" and the logs */
export function knowledgeStats(): { chunks: number; shelves: Record<string, number>; builtAt?: string; questions: number } {
  const idx = index() as (Index & { builtAt?: string }) | null;
  const shelves: Record<string, number> = {};
  for (const d of idx?.docs ?? []) shelves[d.shelf] = (shelves[d.shelf] ?? 0) + 1;
  return { chunks: idx?.n ?? 0, shelves, builtAt: idx?.builtAt, questions: questionBank().reduce((n, m) => n + m.questions.length, 0) };
}

// ── the uploaded document, searchable ────────────────────────────────────────────────────────────────────────
export interface PrdPart { n: number; heading: string; text: string }
export interface PrdIndex { parts: PrdPart[]; search: (q: string, k?: number) => PrdPart[] }
/** The document cut into parts (a heading with its paragraphs, or ~900 characters), each findable by its words. */
export function prdIndex(text: string): PrdIndex {
  const parts: PrdPart[] = [];
  let heading = "";
  let buf: string[] = [];
  const flush = () => {
    const body = buf.join("\n").trim();
    if (body) for (let i = 0; i < body.length; i += 900) parts.push({ n: parts.length + 1, heading, text: body.slice(i, i + 900) });
    buf = [];
  };
  for (const line of String(text ?? "").split(/\r?\n/)) {
    const h = line.match(/^\s{0,3}#{1,6}\s+(.+)$/) ?? (line.length < 80 && /^[A-Z0-9][^.!?]*:?\s*$/.test(line.trim()) && line.trim().split(/\s+/).length <= 8 && !/^\|/.test(line) ? [line, line.trim().replace(/:$/, "")] : null);
    if (h) { flush(); heading = h[1].trim(); continue; }
    buf.push(line);
    if (buf.join("\n").length > 1400) flush();
  }
  flush();
  const toks = parts.map((p) => tokens(`${p.heading} ${p.heading} ${p.text}`));
  const post = new Map<string, Array<[number, number]>>();
  toks.forEach((d, i) => { const tf = new Map<string, number>(); for (const w of d) tf.set(w, (tf.get(w) ?? 0) + 1); for (const [w, c] of tf) post.set(w, [...(post.get(w) ?? []), [i, c]]); });
  const avg = toks.reduce((n, d) => n + d.length, 0) / Math.max(1, toks.length);
  return {
    parts,
    search: (q, k = 4) => [...bm25(tokens(q), (w) => post.get(w), toks.length, toks.map((d) => d.length), avg)].sort((a, b) => b[1] - a[1]).slice(0, k).map(([i]) => parts[i]),
  };
}

// ── what testers answered spine ───────────────────────────────────────────────────────────────────────────────
export interface ProductAnswer { question: string; answer: string; topic?: string; session?: string; at: string; afterFreeze?: boolean }
function answers(): ProductAnswer[] {
  try { const j = JSON.parse(readFileSync(answersFile(), "utf8")); return Array.isArray(j) ? j : []; } catch { return []; }
}
/** the bug-finding metric's PRDs were frozen 30 Nov 2026 01:44 IST; answers given after that are kept out of its runs */
const METRIC_FROZEN_AT = Date.parse("2026-11-29T20:14:39Z");
export function rememberAnswer(a: Omit<ProductAnswer, "at" | "afterFreeze">): void {
  if (!a.question?.trim() || !a.answer?.trim() || /^(skip|out|leave)/i.test(a.answer.trim())) return;
  try {
    const all = answers().filter((x) => !(x.question === a.question && x.answer === a.answer));
    all.push({ ...a, at: new Date().toISOString(), afterFreeze: Date.now() > METRIC_FROZEN_AT });
    mkdirSync(dirname(answersFile()), { recursive: true });
    writeFileSync(answersFile(), JSON.stringify(all.slice(-2000), null, 1));
  } catch { /* remembering is extra */ }
}
