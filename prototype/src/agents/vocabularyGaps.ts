import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * WHAT THE WRITTEN CASES ASK FOR THAT THE AUTOMATION CANNOT DO YET.
 *
 * The compiler has a fixed vocabulary of steps. When a test case needs
 * something outside it — "open the Create Event menu", "set the auction
 * decrement" — the honest answer is to say so, not to substitute the nearest
 * step and go green. Every such refusal is written here, grouped by what was
 * missing and counted by how many cases needed it.
 *
 * That makes this file the to-do list for growing the automation: the gap
 * asked for by 30 cases is the next step worth building, and the moment it
 * exists those 30 cases compile without anyone touching them. It is how the
 * automation follows the test cases rather than the other way round.
 */
const here = dirname(fileURLToPath(import.meta.url));
/** The ledger. SPINE_VOCAB_GAPS_FILE points it elsewhere (unit tests). */
const ledgerFile = (): string => process.env.SPINE_VOCAB_GAPS_FILE || join(here, "..", "..", "data", "vocabulary-gaps.json");

export interface VocabularyGap {
  /** The missing capability, in the model's words. */
  need: string;
  /** Case ids (or the first words of an ad-hoc case) that needed it. */
  askedBy: string[];
  firstSeen: string;
  lastSeen: string;
}

function load(): VocabularyGap[] {
  return loadForWrite() ?? [];
}

/** The ledger to change, or null when the file is there but cannot be read — then nothing may overwrite it. */
function loadForWrite(): VocabularyGap[] | null {
  const file = ledgerFile();
  if (!existsSync(file)) return [];
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    console.warn(`[vocabulary-gaps] ${file} could not be read; left as it is, nothing recorded`);
    return null;
  }
}

/** Write whole-or-nothing, so a reader in another process never sees half a file. */
function save(gaps: VocabularyGap[]): void {
  const file = ledgerFile();
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(gaps, null, 2));
  renameSync(tmp, file);
}

function key(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Put the case on each need (new needs become new gaps). Returns how many needs were new for this case. */
function addTo(gaps: VocabularyGap[], askedBy: string, needs: string[], now: string): number {
  let added = 0;
  for (const need of needs) {
    const k = key(need);
    if (!k) continue;
    const existing = gaps.find((g) => key(g.need) === k);
    if (existing) {
      if (!existing.askedBy.includes(askedBy)) { existing.askedBy.push(askedBy); added++; }
      existing.lastSeen = now;
    } else {
      gaps.push({ need: need.trim(), askedBy: [askedBy], firstSeen: now, lastSeen: now });
      added++;
    }
  }
  return added;
}

/**
 * Record what a case needed — and forget what it no longer needs.
 *
 * A case is compiled again every time it runs. When a step has since been
 * built, the case stops listing that gap, and the ledger must drop the case
 * from it (and drop the gap entirely once nobody asks for it), or the to-do
 * list would keep showing work that is already done.
 *
 * So `needs` must be the case's WHOLE list. Callers that learn one gap at a
 * time (an agent's spine_record_gap) use addVocabularyGaps instead.
 */
export function recordVocabularyGaps(askedBy: string, needs: string[]): void {
  const gaps = loadForWrite();
  if (!gaps) return;
  const now = new Date().toISOString();
  const current = new Set(needs.map(key).filter(Boolean));
  for (const g of gaps) {
    if (!current.has(key(g.need))) g.askedBy = g.askedBy.filter((a) => a !== askedBy);
  }
  for (let i = gaps.length - 1; i >= 0; i--) if (!gaps[i].askedBy.length) gaps.splice(i, 1);
  addTo(gaps, askedBy, needs, now);
  save(gaps);
}

/**
 * Add what a case needed and keep everything it asked for before.
 *
 * For callers that learn one gap at a time (an agent recording each gap as it
 * meets it): replacing would keep only the last gap and delete the others.
 * Returns how many needs were new for the case and how many gaps it is on now.
 */
export function addVocabularyGaps(askedBy: string, needs: string[]): { added: number; caseGaps: number } {
  const gaps = loadForWrite();
  if (!gaps) return { added: 0, caseGaps: 0 };
  const added = addTo(gaps, askedBy, needs, new Date().toISOString());
  save(gaps);
  return { added, caseGaps: gaps.filter((g) => g.askedBy.includes(askedBy)).length };
}

/** Most-asked-for first: that is the order they are worth building in. */
export function readVocabularyGaps(): VocabularyGap[] {
  return load().sort((a, b) => b.askedBy.length - a.askedBy.length);
}
