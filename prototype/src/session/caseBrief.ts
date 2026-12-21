/**
 * ASK BEFORE EACH CASE — the tester steers every test case before it runs (Aanya, 16 Dec 2026).
 *
 * Before a case runs, three short questions appear on the session screen:
 *   1. "Here is how I will do it: 1… 2… 3…" — yes / skip / stop, or the tester types the steps her way;
 *   2. which record to use (for invoice cases: which invoice) — earlier answers offered first;
 *   3. what to check to call it a pass — the case's own Expected Result offered, or her words.
 * The answers go onto the case (hints the planner reads, the expected result) and into the brain
 * (data/case-briefs.json): the next case's plan, record choices and checks are written from them, and the
 * same case in the sheet it came from carries them too, so a later run of that sheet does not ask again blind.
 */
import { existsSync, readFileSync, renameSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { listSheets, sheetCases, sheetCaseProse, updateSheetCase, type SheetCase } from "../checks/sheetCases.js";
import { chat } from "../ai/llm.js";
import { askAndWait, type QuestionOption } from "./questions.js";
import type { Session } from "./store.js";

const BRAIN = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "case-briefs.json");
/** how long each brief question waits before it goes with the suggestion */
const BRIEF_WAIT_MS = Number(process.env.CASE_BRIEF_WAIT_MIN ?? 20) * 60_000;
const MARK = "TESTER BRIEF";

export interface Brief {
  at: string;
  companyId: number;
  /** the case id in the tester's sheet (DM_001), not the frozen copy's (KDM-001) */
  caseId: string;
  title: string;
  module: string;
  steps: string;
  record: string;
  check: string;
  /** what she changed: steps / record / check (empty when she took every suggestion) */
  changed: string[];
}

const PLACES = join(dirname(BRAIN), "record-places.json");
/** Where a named record opens (invoice number → its page), learned from runs that reached it: opened directly next time. */
function places(): Record<string, string> {
  try { return existsSync(PLACES) ? (JSON.parse(readFileSync(PLACES, "utf8")) as Record<string, string>) : {}; } catch { return {}; }
}
const placeKey = (companyId: number, record: string) => `${companyId}:${record.trim().toLowerCase()}`;
export function rememberPlace(companyId: number, record: string, path: string): void {
  if (!record.trim() || /^any\b/i.test(record) || !/^\/flexi_record\/[^/]+\/[^/?]+/.test(path)) return;
  const all = places(); all[placeKey(companyId, record)] = path;
  const tmp = `${PLACES}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify(all, null, 1)); renameSync(tmp, PLACES);
}
/** After a case ran: the page its record ended up on (the last /flexi_record/ page of the run) is kept for that record. */
export function learnPlaceFromRun(companyId: number, record: string, planRunId: string | undefined): string | null {
  if (!planRunId) return null;
  const f = join(dirname(BRAIN), "..", "..", "procol-ui-tests", ".plans", `${planRunId}-result.json`);
  try {
    const r = JSON.parse(readFileSync(f, "utf8")) as { steps?: Array<{ status?: string; screen?: { url?: string } }> };
    const urls = (r.steps ?? []).filter((s) => s.status === "ok").map((s) => String(s.screen?.url ?? "")).filter((u) => /^\/flexi_record\/[^/]+\/[^/?]+\?recordType=/.test(u));
    const last = urls[urls.length - 1];
    if (last) { rememberPlace(companyId, record, last); return last; }
  } catch { /* no result file: nothing learned */ }
  return null;
}

function brain(): Brief[] {
  try { return existsSync(BRAIN) ? (JSON.parse(readFileSync(BRAIN, "utf8")) as Brief[]) : []; } catch { return []; }
}
function remember(b: Brief): void {
  const all = brain().filter((x) => !(x.companyId === b.companyId && x.caseId === b.caseId && x.title === b.title));
  all.push(b);
  mkdirSync(dirname(BRAIN), { recursive: true });
  const tmp = `${BRAIN}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(all, null, 1));
  renameSync(tmp, BRAIN);
}

/** The id the tester knows the case by: the frozen copy says "(was DM_001)" in its reference. */
export const originalId = (c: SheetCase): string => c.reference?.match(/\(was ([^)]+)\)/)?.[1] ?? c.id;

/** What she told the platform on earlier cases of this company — same module first, newest first. */
export function briefLessons(companyId: number, module: string, max = 12): string {
  const mine = brain().filter((b) => b.companyId === companyId).reverse();
  const ordered = [...mine.filter((b) => b.module === module), ...mine.filter((b) => b.module !== module)].slice(0, max);
  return ordered.map((b) => `- ${b.caseId} (${b.module}) "${b.title}": steps — ${b.steps.replace(/\s*\n\s*/g, " / ")}; record — ${b.record}; pass if — ${b.check}`).join("\n");
}

async function proposeSteps(c: SheetCase, companyId: number): Promise<string[]> {
  const lessons = briefLessons(companyId, c.module);
  try {
    const raw = await chat([
      { role: "system", content: "You are a QA tester about to run one test case on Procol in the browser. Write the steps you will follow, the way you would click them: 3 to 7 numbered lines, each at most 16 plain words, naming the portal (buyer or vendor), the screen, the record and what you click or type, and the last line saying what you check. Follow what the tester told you on earlier cases whenever it fits this one. No intro, no notes, just the numbered lines." },
      { role: "user", content: `${sheetCaseProse(c, companyId)}${lessons ? `\n\nWHAT THE TESTER TOLD YOU ON EARLIER CASES (follow it):\n${lessons}` : ""}` },
    ], { tier: "fast", temperature: 0.1, maxTokens: 500, timeoutMs: 45_000 });
    const lines = raw.split("\n").map((l) => l.replace(/^\s*(\d+[.)]|[-*•])\s*/, "").trim()).filter((l) => l.length > 3).slice(0, 7);
    if (lines.length >= 2) return lines;
  } catch { /* the case's own steps below */ }
  return c.steps.length ? c.steps : [c.title];
}

const RECORD_WORDS: Array<[RegExp, string]> = [[/\binvoice/i, "invoice"], [/\b(PO|purchase order)\b/i, "PO"], [/\b(GRN|goods receipt)\b/i, "GRN"], [/\b(event|rfq|auction)\b/i, "event"]];
function recordKind(c: SheetCase): string {
  const text = `${c.title} ${c.preconditions} ${c.steps.join(" ")} ${c.expected}`;
  return RECORD_WORDS.find(([re]) => re.test(text))?.[1] ?? "record";
}

/** The records to offer: what she picked before for this kind, newest first, and any number the case names. */
function recordOptions(c: SheetCase, companyId: number, kind: string): QuestionOption[] {
  const seen = new Set<string>();
  const out: QuestionOption[] = [];
  const add = (v: string, means: string) => { const k = v.trim(); if (!k || seen.has(k.toLowerCase()) || out.length >= 3) return; seen.add(k.toLowerCase()); out.push({ value: k.slice(0, 200), label: k.slice(0, 90), means }); };
  for (const b of brain().filter((x) => x.companyId === companyId).reverse()) {
    if (!b.record || /^any\b/i.test(b.record)) continue;
    if (b.module === c.module || recordKind({ ...c, title: b.title, preconditions: b.record, steps: [], expected: "" }) === kind) add(b.record, `You picked it for ${b.caseId}.`);
  }
  for (const m of `${c.preconditions} ${c.testData} ${c.steps.join(" ")}`.matchAll(/\b[A-Z]{2,}[A-Z0-9]*\/[\w/-]*\d[\w/-]*\b/g)) add(m[0], "The case names it.");
  out.push({ value: "any", label: `Any ${kind} that fits`, means: "I find one that is in the state the case needs." });
  return out;
}

export interface BriefResult { go: boolean; stop?: boolean; case: SheetCase; record?: string }

/** Ask the three questions for one case, put the answers on it (and in the brain), and say whether to run it. */
export async function briefCase(s: Session, c: SheetCase, pos: { index: number; total: number }, say: (line: string) => void): Promise<BriefResult> {
  const companyId = s.env?.companyId ?? 0;
  const id = originalId(c);
  // "DM_001" reads as "the dm 001" once the screen's wording pass has been over it: shown as DM-001
  const shown = id.replace(/_/g, "-");
  const dash = (x: string) => x.replace(/\b([A-Z]{2,})_(\d+)/g, "$1-$2");
  const head = `Case ${shown} (${pos.index} of ${pos.total}) — ${dash(c.title)}`;
  say(`Getting ${shown} ready: writing the steps I will follow.`);
  const proposed = await proposeSteps(c, companyId);
  const numbered = proposed.map((l, i) => `${i + 1}. ${l}`).join("\n");
  // shown with the email readable (the screen's wording pass reads "a_b@gmail.com" as words); the run keeps the real one
  const shownSteps = numbered.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, (m) => m.replace(/@/, " at ").replace(/_/g, "-"));

  // 1. the steps
  const q1 = await askAndWait(s, {
    step: "run", source: "run", kind: "one",
    text: `${head}\nHere is how I will do it:\n${shownSteps}`,
    why: "Pick “Yes, do it”, or type the steps the way you want them done.",
    options: [{ value: "yes", label: "Yes, do it" }, { value: "skip", label: "Skip this case" }, { value: "stop", label: "Stop the run here" }],
    suggested: "yes", ref: { caseId: id, brief: "steps", free: "Or type the steps your way" },
  }, BRIEF_WAIT_MS);
  const a1 = String(q1.answer ?? "").trim();
  if (q1.how === "cancelled" || a1 === "stop") return { go: false, stop: true, case: c };
  if (a1 === "skip") { say(`${shown} skipped, as you said.`); return { go: false, case: c }; }
  const herSteps = a1 && a1 !== "yes" ? a1 : "";
  const steps = herSteps || numbered;

  // 2. the record
  const kind = recordKind(c);
  const opts = recordOptions(c, companyId, kind);
  const q2 = await askAndWait(s, {
    step: "run", source: "run", kind: "one",
    text: `Case ${shown}: which ${kind} should I use?`,
    why: c.preconditions && c.preconditions !== "-" ? `The case needs: ${c.preconditions.replace(/^Feature live on UAT[^;]*;\s*SEC preview frontend;\s*/i, "")}` : "",
    options: opts, suggested: opts[0].value, ref: { caseId: id, brief: "record", free: `Or name the ${kind} (number, or how to find it)` },
  }, BRIEF_WAIT_MS);
  if (q2.how === "cancelled") return { go: false, stop: true, case: c };
  const record = String(q2.answer ?? "").trim() === "any" ? `any ${kind} that fits` : String(q2.answer ?? "").trim() || `any ${kind} that fits`;

  // 3. the check
  const q3 = await askAndWait(s, {
    step: "run", source: "run", kind: "one",
    text: `Case ${shown}: what should I check to call it a pass?`,
    options: [{ value: "as-written", label: c.expected.slice(0, 160), means: "The case's own expected result." }],
    suggested: "as-written", ref: { caseId: id, brief: "check", free: "Or say what you want checked" },
  }, BRIEF_WAIT_MS);
  if (q3.how === "cancelled") return { go: false, stop: true, case: c };
  const a3 = String(q3.answer ?? "").trim();
  const check = a3 && a3 !== "as-written" ? a3 : c.expected;

  const changed = [herSteps ? "steps" : "", !/^any /.test(record) ? "record" : "", check !== c.expected ? "check" : ""].filter(Boolean);
  const hints = [
    ...(c.hints ?? []).filter((h) => !h.startsWith(MARK)),
    `${MARK} — follow these steps${herSteps ? " (the tester's own words)" : " (the tester said yes to them)"}:\n${steps}`,
    `${MARK} — use this ${kind}: ${record}. Open that one; do not search for another.` + (places()[placeKey(companyId, record)] ? ` It opens straight at go_to{screen:"path", path:"${places()[placeKey(companyId, record)]}"} — start there, no list search.` : ""),
    `${MARK} — PASS only if: ${check}`,
    ...(kind !== "event" ? [`${MARK} — this case has nothing to do with sourcing events: never create, publish or invite on an event or RFQ.`] : []),
  ];
  const updated: SheetCase = { ...c, hints, expected: check };
  updateSheetCase(c.sheet, c.id, { hints, expected: check });
  // the same case in the sheet it came from learns it too (a later run of that sheet starts from her answers)
  for (const sh of listSheets()) {
    if (sh.id === c.sheet) continue;
    const twin = sheetCases(sh.id).find((x) => x.id === id && x.title === c.title);
    if (twin) updateSheetCase(sh.id, twin.id, { hints: [...(twin.hints ?? []).filter((h) => !h.startsWith(MARK)), ...hints.filter((h) => h.startsWith(MARK))] });
  }
  remember({ at: new Date().toISOString(), companyId, caseId: id, title: c.title, module: c.module, steps, record, check, changed });
  say(`${shown}: running it your way — ${record}; pass if ${check.slice(0, 120)}.`);
  return { go: true, case: updated, record };
}
