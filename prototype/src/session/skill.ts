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
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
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
