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
 * BM25 over words: no model, no budget, the same answer every time. SPINE_METRIC_MODE=1 leaves out the bug-hunt shelf
 * (it names the bugs the bug-finding metric measures) and the answers learned since the metric's PRDs were frozen.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const INDEX = join(here, "..", "..", "data", "rag", "product-index.json");
/** data/learned/product-answers.json (this machine only); the unit tests point it at a scratch file */
const answersFile = () => process.env.SPINE_ANSWERS_FILE || join(here, "..", "..", "data", "learned", "product-answers.json");

export type Shelf = "house" | "product" | "chat" | "bug-hunt" | "answer";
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

function bm25(q: string[], post: (w: string) => Array<[number, number]> | undefined, n: number, lens: number[], avgdl: number): Map<number, number> {
  const k1 = 1.2, b = 0.75;
  const score = new Map<number, number>();
  for (const w of new Set(q)) {
    const p = post(w);
    if (!p?.length) continue;
    const idf = Math.log(1 + (n - p.length + 0.5) / (p.length + 0.5));
    for (const [i, tf] of p) score.set(i, (score.get(i) ?? 0) + idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * lens[i]) / avgdl))));
  }
  return score;
}

const metricMode = () => process.env.SPINE_METRIC_MODE === "1";

/** The best pieces of product knowledge for a question. `shelves` limits where to look (default: all but the bug-hunt shelf in metric mode). */
export function productSearch(q: string, opts: { k?: number; shelves?: Shelf[]; minScore?: number } = {}): KnowledgeHit[] {
  const k = opts.k ?? 6;
  const allowed = new Set<Shelf>(opts.shelves ?? ["house", "product", "chat", "bug-hunt", "answer"]);
  if (metricMode()) allowed.delete("bug-hunt");
  const qt = tokens(q);
  const hits: KnowledgeHit[] = [];
  const idx = index();
  if (idx) {
    const s = bm25(qt, (w) => idx.post[w], idx.n, idx.lens, idx.avgdl);
    // leave-one-out: SPINE_RAG_EXCLUDE="In_Principle_Approval_Test_Cases.xlsx,…" hides those sheets (to compare spine's sheet
    // for a document with the team's own sheet for it, spine must not see that sheet)
    const hide = (process.env.SPINE_RAG_EXCLUDE ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    for (const [i, sc] of s) { const d = idx.docs[i]; if (allowed.has(d.shelf) && !hide.some((h) => d.source.toLowerCase().includes(h))) hits.push({ ...d, score: sc }); }
  }
  if (allowed.has("answer")) {
    const ans = answers().filter((a) => !metricMode() || !a.afterFreeze);
    if (ans.length) {
      const docs = ans.map((a) => tokens(`${a.question} ${a.answer} ${a.topic ?? ""}`));
      const post = new Map<string, Array<[number, number]>>();
      docs.forEach((d, i) => { const tf = new Map<string, number>(); for (const w of d) tf.set(w, (tf.get(w) ?? 0) + 1); for (const [w, c] of tf) post.set(w, [...(post.get(w) ?? []), [i, c]]); });
      const avg = docs.reduce((n, d) => n + d.length, 0) / docs.length;
      // a tester's own answer about the product weighs more than a document: it was given for exactly this kind of gap
      for (const [i, sc] of bm25(qt, (w) => post.get(w), docs.length, docs.map((d) => d.length), avg))
        hits.push({ shelf: "answer", kind: "tester-answer", source: ans[i].session ?? "a tester", title: ans[i].question, text: `${ans[i].question} — the tester answered: ${ans[i].answer}`, score: sc * 1.5 });
    }
  }
  return hits.filter((h) => h.score >= (opts.minScore ?? 0)).sort((a, b) => b.score - a.score).slice(0, k);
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

/** A few lines of product knowledge for a prompt, each with where it comes from. "" when nothing fits. */
export function knowledgeLines(q: string, k = 5, maxChars = 700): string {
  return productSearch(q, { k, shelves: ["product", "chat", "answer", "bug-hunt"] })
    .map((h) => `- [${h.shelf === "answer" ? "a tester answered" : h.shelf === "product" ? "product knowledge" : "the team's notes"}: ${h.title.slice(0, 90)}] ${h.text.replace(/\s+/g, " ").slice(0, maxChars)}`)
    .join("\n");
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
