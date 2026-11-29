/**
 * THE PLATFORM'S OWN TESTING SKILL — loaded from prompts/qa-method.md and prompts/knowledge/*.md.
 *
 * The method (how a senior tester asks, reads, writes and judges) and the feature notes (what the team has
 * learnt about each part of Procol) are plain Markdown, so a tester can change how the platform behaves by
 * editing words, not code. Each step of the session takes the part it needs:
 *
 *   method("ask")     → the interview before testing (session/interview.ts)
 *   method("read")    → reading a requirement into flows (session/understanding.ts)
 *   method("write")   → writing the test cases (session/generation.ts)
 *   knowledgeFor(t)   → the feature notes whose `match:` words appear in the text, plus the ones marked `always`
 *
 * Files are read again when they change (their modified time), so an edit shows on the next step without a restart.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const PROMPTS = join(here, "..", "..", "prompts");
const METHOD = join(PROMPTS, "qa-method.md");
const KNOWLEDGE = join(PROMPTS, "knowledge");

export type MethodPart = "ask" | "read" | "write" | "judge";
export interface Knowledge { name: string; title: string; always: boolean; match: RegExp | null; body: string; /** the company setting that switches the feature on, when there is one */ setting?: string }

let methodCache: { at: number; parts: Record<string, string> } | null = null;
export function method(part: MethodPart): string {
  try {
    const at = statSync(METHOD).mtimeMs;
    if (!methodCache || methodCache.at !== at) {
      const parts: Record<string, string> = {};
      const text = readFileSync(METHOD, "utf8");
      const marks = [...text.matchAll(/<!--\s*part:\s*([a-z]+)\s*-->/g)];
      marks.forEach((m, i) => { parts[m[1]] = text.slice(m.index! + m[0].length, marks[i + 1]?.index ?? text.length).trim(); });
      methodCache = { at, parts };
    }
    return methodCache.parts[part] ?? "";
  } catch {
    return "";
  }
}

let knowledgeCache: { key: string; list: Knowledge[] } | null = null;
export function allKnowledge(): Knowledge[] {
  if (!existsSync(KNOWLEDGE)) return [];
  const files = readdirSync(KNOWLEDGE).filter((f) => f.endsWith(".md")).sort();
  const key = files.map((f) => `${f}:${statSync(join(KNOWLEDGE, f)).mtimeMs}`).join("|");
  if (knowledgeCache?.key === key) return knowledgeCache.list;
  const list: Knowledge[] = [];
  for (const f of files) {
    const raw = readFileSync(join(KNOWLEDGE, f), "utf8");
    const fm = raw.match(/^---\n([\s\S]*?)\n---\n?/);
    const head = Object.fromEntries((fm?.[1] ?? "").split("\n").map((l) => { const i = l.indexOf(":"); return i < 0 ? ["", ""] : [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
    let match: RegExp | null = null;
    try { match = head.match ? new RegExp(head.match, "i") : null; } catch { match = null; }
    list.push({ name: head.name || f.replace(/\.md$/, ""), title: head.title || head.name || f, always: head.always === "true", match, ...(head.setting ? { setting: head.setting } : {}), body: raw.slice(fm?.[0].length ?? 0).trim() });
  }
  knowledgeCache = { key, list };
  return list;
}

/** The notes that fit a text: every `always` one, then those whose words appear in it (most hits first). */
export function knowledgeFor(text: string, max = 3): Knowledge[] {
  const t = String(text ?? "");
  const all = allKnowledge();
  const hits = all.filter((k) => !k.always && k.match).map((k) => ({ k, n: (t.match(new RegExp(k.match!.source, "gi")) ?? []).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, max).map((x) => x.k);
  return [...all.filter((k) => k.always), ...hits];
}

/** The notes as one block for a prompt; "" when there are none. */
export function knowledgeText(list: Knowledge[]): string {
  return list.map((k) => `### ${k.title}\n${k.body}`).join("\n\n");
}

/** "What tends to go wrong here" of the notes that are about this feature (never the general journey note). */
export function knownTraps(list: Knowledge[]): string[] {
  const out: string[] = [];
  for (const k of list.filter((x) => !x.always)) {
    const m = k.body.match(/\*\*What tends to go wrong here\.\*\*\s*([\s\S]*?)(?:\n\n|$)/);
    if (!m) continue;
    for (const part of m[1].replace(/\s+/g, " ").split(/;\s+/)) { const p = part.replace(/\.$/, "").trim(); if (p.length > 12) out.push(p[0].toUpperCase() + p.slice(1)); }
  }
  return out;
}

// ── what one action also changes elsewhere (prompts/side-effects.md + what the runs taught) ──────────────────
/**
 * A SIDE EFFECT: do this → that other place must still be right. Written after reading the bugs the team found
 * (most were not on the screen where the tester clicked). The seed rows are in prompts/side-effects.md; rows the
 * platform learned from its own runs' bugs are in data/learned/side-effects.json (this machine only).
 */
export interface SideEffect { when: string; check: string; should: string; /** every word that adds weight */ words: RegExp; /** the action's own words (the first two): one must be in the requirement */ own: RegExp; group: string; learned?: boolean }
/** a word starts at a word start ("tat" is not in "status"); it may go on ("reject" fits "rejected") */
const wordsRe = (alts: string[]) => new RegExp(`\\b(?:${alts.join("|")})`, "i");
const rowRe = (words: string) => { const alts = words.split("|").map((x) => x.trim()).filter(Boolean); return { words: wordsRe(alts), own: wordsRe(alts.slice(0, 2)) }; };
const SIDE = join(PROMPTS, "side-effects.md");
const LEARNED = join(here, "..", "..", "data", "learned", "side-effects.json");
let sideCache: { key: string; list: SideEffect[] } | null = null;

const mtime = (f: string) => { try { return statSync(f).mtimeMs; } catch { return 0; } };
export function sideEffects(): SideEffect[] {
  const key = `${mtime(SIDE)}|${mtime(LEARNED)}`;
  if (sideCache?.key === key) return sideCache.list;
  const list: SideEffect[] = [];
  try {
    let group = "";
    for (const block of readFileSync(SIDE, "utf8").split(/\n(?=## |- when:)/)) {
      const g = block.match(/^## (.+)$/m);
      if (g) group = g[1].trim();
      const get = (k: string) => block.match(new RegExp(`^\\s*-?\\s*${k}:\\s*(.+)$`, "m"))?.[1].trim() ?? "";
      const when = get("when"), check = get("check"), should = get("should"), words = get("words");
      if (!when || !check || !should || !words) continue;
      try { list.push({ when, check, should, ...rowRe(words), group }); } catch { /* a row with a broken pattern is skipped */ }
    }
  } catch { /* no file: no rows */ }
  for (const r of readLearned()) { try { list.push({ when: r.when, check: r.check, should: r.should, ...rowRe(r.words), group: "Learned from runs", learned: true }); } catch { /* skipped */ } }
  sideCache = { key, list };
  return list;
}

/**
 * The rows that fit a text, best first. A requirement talks most about its own subject, so a row scores by how
 * OFTEN its words appear (a word in the title and summary — the first lines — counts four times more), plus how
 * many different ones do. A row is considered only when one of its OWN words (the first two in `words`) is there.
 */
export function sideEffectsFor(text: string, max = 8): SideEffect[] {
  if (process.env.SPINE_METRIC_MODE === "1") return []; // written from the bugs the bug-finding metric measures
  const t = String(text ?? "").toLowerCase();
  const lead = t.slice(0, 400);
  const score = (r: SideEffect) => {
    const re = () => new RegExp(r.words.source, "gi");
    // the row's own words come first in `words` (its first two alternatives): one of them must be there — the rest
    // ("bid", "award", "auction") are everywhere and only add weight
    if (!r.own.test(t)) return 0;
    const all = t.match(re()) ?? [];
    if (!all.length) return 0;
    const distinct = new Set(all.map((x) => x.toLowerCase().trim())).size;
    const inLead = (lead.match(re()) ?? []).length;
    if (distinct < 2 && all.length < 3 && !inLead) return 0;
    return Math.min(all.length, 30) + inLead * 4 + distinct * 2;
  };
  return sideEffects().map((r) => ({ r, n: score(r) })).filter((x) => x.n >= 4).sort((a, b) => b.n - a.n || Number(!!a.r.learned) - Number(!!b.r.learned)).slice(0, max).map((x) => x.r);
}

/** The other parts of Procol a requirement can change, as short names for the plan ("Purchase Order", "Master QCS ranks"). */
export function touchedBy(text: string, max = 6): string[] {
  const seen: string[] = [];
  for (const r of sideEffectsFor(text, 12)) { const name = r.check.replace(/\s*\(.*?\)\s*/g, " ").trim(); if (!seen.some((s) => s.toLowerCase() === name.toLowerCase())) seen.push(name); }
  return seen.slice(0, max);
}

interface LearnedRow { when: string; check: string; should: string; words: string; from?: string; at?: string }
function readLearned(): LearnedRow[] {
  try { const j = JSON.parse(readFileSync(LEARNED, "utf8")); return Array.isArray(j) ? j : []; } catch { return []; }
}
/** Keep a row a run taught. False when the same action → place is already known. */
export function learnSideEffect(row: LearnedRow): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  if (!row.when || !row.check || !row.should || !row.words) return false;
  try { new RegExp(row.words, "i"); } catch { return false; }
  if (sideEffects().some((r) => norm(r.check) === norm(row.check) && (norm(r.when) === norm(row.when) || norm(r.should) === norm(row.should)))) return false;
  const all = [...readLearned(), { ...row, at: new Date().toISOString() }];
  mkdirSync(dirname(LEARNED), { recursive: true });
  writeFileSync(LEARNED, JSON.stringify(all, null, 1));
  sideCache = null;
  return true;
}
