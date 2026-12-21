/**
 * THE TESTER'S REVIEW, KEPT — what a person rejected, added and reworded in a set of written cases, so the next
 * write of the same PRD (or feature) does not bring back what they threw out and does not lose what they added.
 *
 * Two places write cases and both feed this (15 Dec 2026, Aanya: "when the platform makes the test cases again
 * after those changes, are correct cases made?" — until now nothing of the review was kept):
 *   • the PRD screen's Test cases tab — PUT /api/run-cases sends the table; syncFromSet() reads its marks:
 *       rejected {reason}   the tester took it out ("Wrong" / "Not needed" / "Duplicate")
 *       origin "tester"     the tester wrote it (addedId stays the same across writes)
 *       editedFrom          the case's words before the tester first changed them
 *   • a guided session's Review step — dropCases / mergeSheet / editCase (session/review.ts) call record().
 *
 * On the next write of the SAME scope (the PRD's key, or "session:<feature slug>"):
 *   1. the writer is told (promptBlock): don't write the rejected ones again, the added ones are kept as they are,
 *      the reworded ones are kept in the tester's words (the writer is not to write them) — and, as a softer hint, what testers rejected / added on OTHER PRDs
 *      of the same module;
 *   2. then code makes sure of it (judge): a fresh case that says the same as a rejected one is left out, one that
 *      says the same as an edited one takes the tester's words, one that repeats an added one is left out, and
 *      every added case is put back.
 * The model is asked, the code guarantees: a rejected case can never come back through a model that ignored the hint.
 *
 * Kept in data/learned/case-feedback.json (git-ignored, per machine — it holds the tester's case text).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type FeedbackKind = "rejected" | "added" | "edited";
export interface FeedbackEntry {
  /** the PRD's key, or "session:<feature slug>" */
  scope: string;
  /** the module / feature name, to offer it as a hint to other PRDs of the same module */
  module: string;
  kind: FeedbackKind;
  /** rejected / added: the case's title; edited: the title BEFORE the tester changed it */
  title: string;
  expected?: string;
  /** rejected: why (Wrong · Not needed · Duplicate · free text) */
  reason?: string;
  /** edited: the tester's words */
  now?: { title: string; expected: string };
  /** added: the whole case as the tester wrote it, and its id that never changes */
  addedId?: string;
  case?: Record<string, unknown>;
  at: string;
}

const FILE = process.env.CASE_FEEDBACK_FILE || join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "learned", "case-feedback.json");
let cache: FeedbackEntry[] | null = null;
function load(): FeedbackEntry[] {
  if (cache) return cache;
  try {
    const d = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : [];
    cache = Array.isArray(d) ? d.filter((e) => e && typeof e.scope === "string" && typeof e.title === "string") : [];
  } catch {
    cache = [];
  }
  return cache;
}
function save(list: FeedbackEntry[]): void {
  cache = list;
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(`${FILE}.tmp`, JSON.stringify(list, null, 1));
  renameSync(`${FILE}.tmp`, FILE);
}

// ── saying the same thing ──────────────────────────────────────────────────
const STOP = new Set("the a an and or of to in on for with is are be it its this that as at by from then when into can should must will their they them his her who what which".split(" "));
const stems = (t: string) => new Set(String(t ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 5)));
/** Words that turn a case into its opposite: two titles differing by one of these are two cases (accept ≠ decline). */
const CONTRAST = new Set(["accep", "decli", "rejec", "appro", "canno", "not", "witho", "allow", "block", "refus", "enabl", "disab", "befor", "after", "above", "below", "empty", "valid", "inval", "buyer", "vendo", "maxim", "minim", "more", "less", "great", "zero", "negat", "uninv", "invit", "withd", "cance", "close", "open", "publi", "draft", "singl", "multi", "first", "last", "secon", "two", "one"]);
/**
 * Two case titles that are the same case — strict, because a wrong match throws away a good one. Sibling cases
 * differ by ONE word (“Changing quantity …” / “Changing price …”, “version 1” / “version 2”, “PO-100” / “Rent PO”:
 * 107 such pairs in the 7 saved PRD sets, 15 Dec), so any swapped word means another case. Only a rewording that
 * adds or drops at most two words (articles, “still”, “the buyer”) on one side, and never a word that flips the
 * outcome (accept ≠ decline), matches. A looser rewording is the writer's to avoid — it is told the rejected titles.
 */
export function sameCase(a: string, b: string): boolean {
  const norm = (t: string) => String(t ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (norm(a) && norm(a) === norm(b)) return true;
  // the words in order (numbers kept: “version 1” ≠ “version 2”), then what is left over on each side of the
  // longest common run: words left on BOTH sides = a word swapped = another case
  const toks = (t: string) => norm(t).split(" ").filter((w) => /\d/.test(w) || (w.length > 2 && !STOP.has(w))).map((w) => w.slice(0, 5));
  const A = toks(a), B = toks(b);
  if (A.length < 3 || B.length < 3) return false;
  const L = Array.from({ length: A.length + 1 }, () => new Array<number>(B.length + 1).fill(0));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const onlyA: string[] = [], onlyB: string[] = [];
  for (let i = 0, j = 0; i < A.length || j < B.length; ) {
    if (i < A.length && j < B.length && A[i] === B[j]) { i++; j++; }
    else if (j >= B.length || (i < A.length && L[i + 1][j] >= L[i][j + 1])) onlyA.push(A[i++]);
    else onlyB.push(B[j++]);
  }
  if (onlyA.length && onlyB.length) return false;
  const extra = [...onlyA, ...onlyB];
  return extra.length <= 2 && !extra.some((w) => CONTRAST.has(w) || /\d/.test(w));
}
const sameModule = (a: string, b: string) => {
  const A = stems(a), B = stems(b);
  for (const w of A) if (B.has(w)) return true;
  return false;
};
const clean = (v: unknown, max = 400) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// ── keeping it ─────────────────────────────────────────────────────────────
/** Add or replace one entry (same scope, kind and case). */
export function record(e: Omit<FeedbackEntry, "at"> & { at?: string }): void {
  const list = load().slice();
  const entry: FeedbackEntry = { ...e, title: clean(e.title), expected: e.expected ? clean(e.expected, 600) : undefined, reason: e.reason ? clean(e.reason, 120) : undefined, at: e.at ?? new Date().toISOString() };
  if (!entry.title && entry.kind !== "added") return;
  const i = list.findIndex((x) => x.scope === entry.scope && x.kind === entry.kind && (entry.addedId ? x.addedId === entry.addedId : x.title.toLowerCase() === entry.title.toLowerCase()));
  if (i >= 0) list[i] = entry;
  else list.push(entry);
  save(list);
}

/**
 * The Test cases tab sent its table: bring the scope's entries in line with the marks on it. A case un-rejected
 * on the page loses its rejection; an added case taken out loses its "added"; one rejected keeps its record even
 * after a later write left it out (that is the point).
 */
export function syncFromSet(scope: string, module: string, cases: any[]): { rejected: number; added: number; edited: number } {
  let list = load().slice();
  const before = JSON.stringify(list);
  const at = new Date().toISOString();
  const put = (e: FeedbackEntry, same: (x: FeedbackEntry) => boolean) => {
    const i = list.findIndex((x) => x.scope === scope && x.kind === e.kind && same(x));
    // unchanged → keeps its first date (the table is sent on every keystroke)
    if (i >= 0) list[i] = JSON.stringify({ ...list[i], at: "" }) === JSON.stringify({ ...e, at: "" }) ? list[i] : e;
    else list.push(e);
  };
  const addedHere = new Set<string>();
  for (const c of cases) {
    const title = clean(c?.scenario ?? c?.title);
    const was = c?.editedFrom && typeof c.editedFrom === "object" ? { title: clean(c.editedFrom.scenario ?? c.editedFrom.title), expected: clean(c.editedFrom.expected, 600) } : null;
    const tester = c?.origin === "tester" && typeof c?.addedId === "string";
    if (c?.rejected) {
      const t = was?.title || title;
      if (t) put({ scope, module, kind: "rejected", title: t, expected: clean(was?.expected || c.expected, 600), reason: clean(c.rejected.reason, 120) || undefined, at }, (x) => x.title.toLowerCase() === t.toLowerCase());
      continue;
    }
    // not rejected (any more): its own rejection, if it had one, goes
    list = list.filter((x) => !(x.scope === scope && x.kind === "rejected" && [title, was?.title].some((t) => t && x.title.toLowerCase() === t.toLowerCase())));
    const kept: Record<string, unknown> = {};
    for (const k of ["scenario", "expected", "preconditions", "steps", "testData", "priority", "type", "layer", "side", "module", "feature"]) if (c?.[k] !== undefined && c?.[k] !== "") kept[k] = c[k];
    if (tester) {
      if (!title) continue;
      addedHere.add(c.addedId);
      put({ scope, module, kind: "added", title, expected: clean(c.expected, 600), addedId: c.addedId, case: kept, at }, (x) => x.addedId === c.addedId);
    } else if (was?.title && (was.title !== title || was.expected !== clean(c.expected, 600))) {
      put({ scope, module, kind: "edited", title: was.title, expected: was.expected, now: { title, expected: clean(c.expected, 600) }, case: kept, at }, (x) => x.title.toLowerCase() === was.title.toLowerCase());
    }
  }
  // an added case no longer on the table (rejected above, or gone) is no longer "added"
  list = list.filter((x) => !(x.scope === scope && x.kind === "added" && x.addedId && !addedHere.has(x.addedId)));
  if (JSON.stringify(list) !== before) save(list);
  const mine = list.filter((x) => x.scope === scope);
  return { rejected: mine.filter((x) => x.kind === "rejected").length, added: mine.filter((x) => x.kind === "added").length, edited: mine.filter((x) => x.kind === "edited").length };
}

// ── using it ───────────────────────────────────────────────────────────────
export interface Feedback { own: FeedbackEntry[]; others: FeedbackEntry[] }
/** This scope's review, and (as hints) the latest of other scopes in the same module. */
export function feedbackFor(scope: string, module: string): Feedback {
  const all = load();
  const own = all.filter((x) => x.scope === scope);
  const others = module
    ? all.filter((x) => x.scope !== scope && x.kind !== "edited" && sameModule(x.module, module)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12)
    : [];
  return { own, others };
}

/** What the writer is told before it writes. "" when there is nothing. */
export function promptBlock(fb: Feedback): string {
  const rej = fb.own.filter((x) => x.kind === "rejected");
  const add = fb.own.filter((x) => x.kind === "added");
  const ed = fb.own.filter((x) => x.kind === "edited");
  const parts: string[] = [];
  if (rej.length || add.length || ed.length) {
    parts.push(
      [
        "THE TESTER REVIEWED THE LAST WRITE OF THIS DOCUMENT (binding):",
        rej.length ? `They REJECTED these — do not write them, or anything that says the same, again:\n${rej.map((x) => `- "${x.title}"${x.reason ? ` (${x.reason})` : ""}`).join("\n")}` : "",
        add.length ? `They ADDED these themselves — they are kept exactly as written, so do not write a case that repeats one:\n${add.map((x) => `- "${x.title}"${x.expected ? ` → ${clean(x.expected, 160)}` : ""}`).join("\n")}` : "",
        ed.length ? `They REWORDED these — the reworded case is kept exactly in their words, so do not write it (in either wording) or a version of it:\n${ed.map((x) => `- "${x.title}" → "${x.now?.title}"${x.now?.expected ? ` → ${clean(x.now.expected, 160)}` : ""}`).join("\n")}` : "",
      ].filter(Boolean).join("\n"),
    );
  }
  const oRej = fb.others.filter((x) => x.kind === "rejected");
  const oAdd = fb.others.filter((x) => x.kind === "added");
  if (oRej.length || oAdd.length) {
    parts.push(
      [
        "WHAT TESTERS DID TO CASES FOR OTHER DOCUMENTS IN THIS MODULE (a hint about the kind of case they want, not a rule):",
        oRej.length ? `Rejected:\n${oRej.slice(0, 6).map((x) => `- "${x.title}"${x.reason ? ` (${x.reason})` : ""}`).join("\n")}` : "",
        oAdd.length ? `Added as missing:\n${oAdd.slice(0, 6).map((x) => `- "${x.title}"`).join("\n")}` : "",
      ].filter(Boolean).join("\n"),
    );
  }
  return parts.join("\n\n");
}

/** What a fresh case is, against this scope's review. */
export function judge(fb: Feedback, title: string): { rejected?: FeedbackEntry; edited?: FeedbackEntry; repeatsAdded?: FeedbackEntry } {
  const own = fb.own;
  const rejected = own.find((x) => x.kind === "rejected" && sameCase(x.title, title));
  if (rejected) return { rejected };
  const repeatsAdded = own.find((x) => x.kind === "added" && sameCase(x.title, title));
  if (repeatsAdded) return { repeatsAdded };
  const edited = own.find((x) => x.kind === "edited" && (sameCase(x.title, title) || (x.now?.title && sameCase(x.now.title, title))));
  return edited ? { edited } : {};
}

/** One line for the set's note / the stream: what the review changed in this write. */
export function sayApplied(left: string[], reworded: number, putBack: number, dupes: number): string {
  const bits = [
    left.length ? `left out ${left.length} case${left.length === 1 ? "" : "s"} you rejected before (${left.slice(0, 3).map((t) => `“${clean(t, 60)}”`).join(", ")}${left.length > 3 ? ", …" : ""})` : "",
    reworded ? `wrote ${reworded} the way you reworded ${reworded === 1 ? "it" : "them"}` : "",
    putBack ? `kept the ${putBack} case${putBack === 1 ? "" : "s"} you added` : "",
    dupes ? `left out ${dupes} that repeated a case you added` : "",
  ].filter(Boolean);
  return bits.length ? `From your review: ${bits.join("; ")}.` : "";
}
