/**
 * ASK AS YOU GO — a test case that gets stuck is set aside with ONE question, the run goes on, and the case is
 * run again with the tester's answer.
 *
 * Until 26 Nov 2026 a case that could not start or could not finish was written down as "Not run" or "Couldn't
 * tell" and the run moved on; the tester read the reasons afterwards. Of the 160 cases written from requirements
 * and run from the Home screen, 84 ended that way, almost all for something a tester could have told the
 * platform in one line:
 *   · "it needs five vendors with these quotes"            → is there an event like that I can use?
 *   · "I don't know how to remove all invited vendors"     → how is it done?
 *   · "a setting must be switched on this company"         → may I switch it and put it back?
 *   · "only a Procol employee can switch this setting"     → leave it out, or is it on now?
 * A senior tester asks at that moment and carries on. This file decides WHAT to ask for a stuck result
 * (askFor) and what an answer changes (applyAnswer). The run loop (sheetRunner.ts) parks, asks, and runs again.
 *
 * What is learned stays: how to do something ("how-to") is kept in data/learned/how-to.json and given to the
 * planner the next time a case needs the same thing.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { causeOf } from "./runBlocks.js";
import type { SheetCase } from "./sheetCases.js";

export type AskKind = "settings" | "hidden" | "start" | "how";
export interface RunAsk {
  /** one question per topic: cases stuck on the same thing share it */
  id: string;
  kind: AskKind;
  text: string;
  why: string;
  options: Array<{ value: string; label: string; means?: string }>;
  suggested: string;
  /** the tester may type instead of picking: what the box says */
  free?: string;
  /** what the platform did not know (for a "how" question) */
  need?: string;
  caseIds: string[];
}

const one = (s: string) => String(s ?? "").replace(/\s+/g, " ").trim();
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).replace(/[\s,;:]+\S*$/, "")}…` : s);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** runner words → a person's words, for the sentence shown to the tester */
const say = (s: string) =>
  one(s)
    .replace(/\{[^{}]*\}/g, "").replace(/\((?:to|goal|need|vendor|label|key)\s*:\s*/gi, "(")
    .replace(/\bthe (?:fixed )?prepared (event|state|RFQ|auction|draft)\b/gi, "the event I set up").replace(/\bQA test vendors?\b/gi, "test vendors")
    .replace(/\b([a-z][a-z0-9]*(?:_[a-z0-9]+)+)\b/g, (m) => m.replace(/_/g, " "))
    .replace(/\s+([.,;:])/g, "$1").trim();

const START = /^It starts from this:|\b(?:fixed|prepared) (?:event|state|RFQ|auction|draft)\b[^.]{0,160}?\b(?:cannot|lacks?|does not|is fixed|has only|contains only|remains|is already|unavailable|one vendor)|is unavailable in the fixed|starting event (?:was )?not built|could not (?:set up|build) the/i;

/** What the platform did not know how to do, taken from the runner's reason. */
export function needOf(why: string): string | null {
  const w = one(why);
  let m: RegExpMatchArray | null;
  if ((m = w.match(/ask tester \(need:\s*(.+?)\)\.?\s*(?:—|$)/i))) return m[1];
  if ((m = w.match(/do on screen \(goal:\s*(.+?)\)\.?\s*(?:—|$)/i))) return m[1];
  if ((m = w.match(/part of the case has no step yet:\s*(.+?)\.\s*That part was not checked/i))) return m[1].split(/;\s+/)[0];
  if ((m = w.match(/no step (?:yet )?for:\s*(.+?)(?:\s+—\s+|\.\s|$)/i))) return m[1].split(/;\s+/)[0];
  if ((m = w.match(/could not (?:do|reach the control for) step \d+ \((.+?)\):/i))) return m[1];
  if ((m = w.match(/^Blocked:\s*(.+?)(?:;|\.\s|$)/i)) && !/setting/i.test(m[1])) return m[1];
  return null;
}

/**
 * The question for a stuck result, or null when the result stands as it is (a real verdict, a passing cause the
 * run already waits for, a case already asked about twice, or too many "how" questions in one run).
 */
export function askFor(c: SheetCase, r: { status: string; why: string }, st: { asked: number; howAsks: number; company: string; openIds?: Set<string> }): RunAsk | null {
  if (st.asked >= 2 || r.status === "Pass" || r.status === "Fail") return null;
  const why = one(r.why);
  const cause = causeOf(r.status, why);
  if (cause === "model" || cause === "network" || cause === "stopped" || cause === "for-a-person") return null;
  const leave = { value: "out", label: "Leave it out", means: "It stays as it is on the report." };

  if (cause === "setting-here") {
    const keys = [...new Set([...(why.match(/it would need (.+?)$/i)?.[1] ?? why).matchAll(/\b([a-z][a-z0-9]*(?:_[a-z0-9]+)+)\b/g)].map((m) => m[1]))].filter((k) => !/^not_|agent/.test(k)).slice(0, 4);
    return {
      id: "settings", kind: "settings",
      text: `Some test cases need a setting switched on ${st.company}. May I switch it for this run?`,
      why: `${keys.length ? `For example “${keys.map((k) => k.replace(/_/g, " ")).join("”, “")}”. ` : ""}I switch it for the test case and put it back straight after.`,
      options: [{ value: "switch", label: "Yes, switch and put back", means: "Only for this run." }, { value: "out", label: "Leave those out", means: "They stay “Not run”." }],
      suggested: "", caseIds: [c.id],
    };
  }
  if (cause === "setting-hidden") {
    const keys = [...new Set([...why.matchAll(/\b([a-z][a-z0-9]*(?:_[a-z0-9]+)+)\b/g)].map((m) => m[1]))].filter((k) => !/^not_/.test(k)).slice(0, 3);
    return {
      id: `hidden:${keys.join(",") || "setting"}`, kind: "hidden",
      text: `“${cut(c.title, 90)}” needs a setting only a Procol employee can switch${keys.length ? `: “${keys.map((k) => k.replace(/_/g, " ")).join("”, “")}”` : ""}. What should I do?`,
      why: "I can't switch this one myself on any company.",
      options: [leave, { value: "retry", label: "It is switched on now", means: "I look again and run the test case." }],
      suggested: "", caseIds: [c.id],
    };
  }
  if (START.test(why) || cause === "start-state") {
    const need = say((why.match(/no step yet for:\s*(.+?)(?:;|$)/i)?.[1] ?? why.match(/^It starts from this:\s*(.+?)(?:\s+Run its|\.$|$)/i)?.[1] ?? c.preconditions).replace(/\.$/, ""));
    return {
      id: "start", kind: "start",
      text: "I can't set up what some test cases start from. Is there an event I can use?",
      why: `For example “${cut(c.title, 70)}” needs: ${cut(need, 220)}.`,
      options: [leave],
      suggested: "", free: "The event's name or number, for example RFX-2451", caseIds: [c.id],
    };
  }
  // the run stopped itself on purpose (only test vendors may be invited, a real person's record must not be touched):
  // that is a safety stop, not a gap in what the platform knows — no answer should talk it past one
  if (/no real suppl|not a QA vendor|only QA test vendors|real vendor|never invited|stopping here so/i.test(why)) return null;
  let need = needOf(why) ?? (cause === "second-person" ? "sign in as the second person this test case needs" : null);
  if (!need) return null;
  // "could not do step N (X): reason" — the reason is half of the question
  const reason = why.match(/could not (?:do|reach the control for) step \d+ \(.+?\):\s*(.+?)(?:\.\s+The app (?:did not refuse|refused nothing)|\.\s*$|$)/i)?.[1];
  if (reason && !/Timeout \d+ms|locator\./i.test(reason)) need = `${need.replace(/\.$/, "")} (it did not work: ${cut(say(reason), 140)})`;
  const id = `how:${slug(need).slice(0, 56)}`;
  if (st.howAsks >= 6 && !st.openIds?.has(id)) return null;
  return {
    id, kind: "how", need: one(need),
    text: `I got stuck on “${cut(c.title, 80)}”. How do I do this?`,
    why: cut(say(need), 260),
    options: [leave],
    suggested: "", free: "Tell me in your own words: where to click, what to type", caseIds: [c.id],
  };
}

export interface Parked { c: SheetCase; r: { status: string; why: string } }
/**
 * What an answer changes. `requeue`: the cases to run again (changed where the answer says so); `leave`: the
 * cases whose first result stands; `grant`: settings may be switched for the rest of the run.
 */
export function applyAnswer(ask: RunAsk, answer: string, items: Parked[]): { requeue: SheetCase[]; leave: Parked[]; grant?: boolean; did: string } {
  const a = one(answer);
  const n = items.length;
  const them = n === 1 ? "it" : `those ${n}`;
  if (!a || /^(out|skip|leave|no|leave (it|them|those) out)$/i.test(a)) return { requeue: [], leave: items, did: `Left ${them} out.` };
  if (ask.kind === "settings") return /^(switch|yes)/i.test(a) ? { requeue: items.map((x) => x.c), leave: [], grant: true, did: `I switch the settings for this run and put them back. Running ${them} now.` } : { requeue: [], leave: items, did: `Left ${them} out.` };
  if (ask.kind === "hidden") return { requeue: items.map((x) => x.c), leave: [], did: `Looking again and running ${them}.` };
  if (ask.kind === "start") return { requeue: items.map((x) => ({ ...x.c, useEvent: a })), leave: [], did: `Running ${them} on “${cut(a, 60)}”.` };
  // how: the tester's words go to the planner with the case, and are kept for the next case that needs the same
  saveHowTo({ need: ask.need ?? ask.why, how: a });
  return { requeue: items.map((x) => ({ ...x.c, hints: [...(x.c.hints ?? []), `${ask.need ?? ask.why} — the tester says: ${a}`] })), leave: [], did: `Got it. Running ${them} again with that.` };
}

// ── what testers taught: how to do something on Procol's screens ─────────────────────────────────────────────
/** data/learned/how-to.json (this machine only); the unit tests point it at a scratch file */
const howFile = () => process.env.SPINE_HOWTO_FILE || join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "learned", "how-to.json");
export interface HowTo { need: string; how: string; at?: string }
export function howTos(): HowTo[] {
  try { const j = JSON.parse(readFileSync(howFile(), "utf8")); return Array.isArray(j) ? j : []; } catch { return []; }
}
const keyWords = (s: string) => new Set((s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !/^(that|this|with|from|have|then|into|they|them|their|there|which|when|what|should|must|will|after|before|click|open|check|verify|event|buyer|vendor|procol|screen|page)$/.test(w)));
function saveHowTo(h: HowTo): void {
  try {
    const all = howTos().filter((x) => one(x.need).toLowerCase() !== one(h.need).toLowerCase());
    all.push({ need: one(h.need), how: one(h.how), at: new Date().toISOString() });
    if (!existsSync(dirname(howFile()))) mkdirSync(dirname(howFile()), { recursive: true });
    writeFileSync(howFile(), JSON.stringify(all.slice(-300), null, 1));
  } catch { /* learning is extra */ }
}
/** What testers said before about something this text needs (at least three of the need's own words are in it). */
export function howTosFor(text: string, max = 3): HowTo[] {
  const have = keyWords(text);
  return howTos()
    .map((h) => { const w = [...keyWords(h.need)]; return { h, n: w.filter((x) => have.has(x)).length, of: w.length }; })
    .filter((x) => x.n >= 3 && x.n >= x.of * 0.6)
    .sort((a, b) => b.n - a.n)
    .slice(0, max)
    .map((x) => x.h);
}
