/**
 * THE HOME SCREEN'S GUIDE — the testing session, asked one step at a time, in a person's words.
 *
 * The home screen walks the same six steps as the guided session (environment → requirement → sanity →
 * cases → review → run) but as a conversation with almost no text on it:
 *
 *   Where should I test?  →  What should I test?  →  Here's what I'll test  →  (it tries each flow once,
 *   then writes the test cases, saying what it is doing)  →  the cases, grouped by module  →  the run.
 *
 * This module is the layer between the session's own steps and that screen:
 *   • guideView(s)      everything the screen shows, already in plain words (no setting keys, no ids,
 *                       no runner talk) — the screen only paints it;
 *   • runWhere / runRead / runAuto / runGo / runRecheck   the steps chained the way the screen needs them
 *                       (one press of "Start" tries the flows and then writes the cases), each saying what
 *                       it is doing as short plain lines;
 *   • plainWhy          a run's reason, said the way a person would say it.
 *
 * The steps themselves are untouched (environment.ts, intake.ts, understanding.ts, sanity.ts,
 * generation.ts, review.ts, execution.ts): this file only orders them and translates what they say.
 */
import { addSheetCases, removeSheetCases, sheetCases, type SheetCase } from "../checks/sheetCases.js";
import { diagnosisFor } from "../argus/diagnoses.js";
import { activeSheetRun, loadSheetRun, stopSheetRun } from "../checks/sheetRunner.js";
import { sameTitle } from "../agents/deriveCases.js";
import { plainText } from "../regression/suite.js";
import { listProfiles, runEnvironmentStep, useProfile, type EnvInput } from "./environment.js";
import { figmaLabelsOf, prdTextOf, runIntake, type IntakeInput } from "./intake.js";
import { runUnderstanding, type Understanding } from "./understanding.js";
import { acceptSanity, forAPerson, leadIn, runSanity, type SanityResult } from "./sanity.js";
import { runGeneration, type Depth, type Kind } from "./generation.js";
import { approve } from "./review.js";
import { report, rerunCase, runExecution, stopBriefs } from "./execution.js";
import { answerQuestion as answerOnScreen, askAndWait, questionsOf, isOpen, type SessionQuestion } from "./questions.js";
import { followUp, runInterview, settleInterview } from "./interview.js";
import { knowledgeFor, knowledgeText, touchedBy } from "./skill.js";
import { chat } from "../ai/llm.js";
import { existingFor } from "../agents/deriveCases.js";
import { FOR_A_PERSON, resumableCount, resumeWaiting } from "./execution.js";
import { loadSession, updateSession, SESSIONS_DIR, type Session } from "./store.js";
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeExploreAnswer } from "../ui/uiFlowRunner.js";
import { restorePendingSettings } from "../checks/companySettings.js";
import { waitMs } from "../checks/unattended.js";
import { agentEngine } from "../claude/claudeCase.js";

const GUIDE_SHEET_PY = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "test-cases", "guide_sheet.py");

export type GuideStep = "where" | "what" | "plan" | "check" | "cases" | "run";
export type Say = (e: { type: string; [k: string]: unknown }) => void;

// ── plain words ────────────────────────────────────────────────────────────────────────────────

/** Each kind of test case, as a person would name it, and how it is made (shown while the cases are written). */
export const KIND_PLAIN: Record<string, { label: string; how: string }> = {
  happy: { label: "Normal use", how: "each flow, start to finish, the way it should work" },
  negative: { label: "What must be refused", how: "one for every rule that says must, cannot or only" },
  edge: { label: "Limits", how: "right at each limit, just below it and just above it" },
  permission: { label: "Who is allowed", how: "each kind of user tries each action" },
  state: { label: "At each stage", how: "the same action before and after the event moves on" },
  settings: { label: "Settings on and off", how: "the flow with each company setting switched both ways" },
  data: { label: "Unusual values", how: "empty, very long, special characters, other units" },
  timing: { label: "Timing", how: "before the start, in the last minute, after closing" },
  visibility: { label: "Who sees what", how: "what the buyer, the vendor and an uninvited vendor each see" },
  api: { label: "Behind the screen", how: "the same flow checked directly in the system" },
  design: { label: "Matches the design", how: "every button and label the design shows" },
  "error-guessing": { label: "What broke before", how: "from earlier bug reports on the same screens" },
  uploaded: { label: "From your sheet", how: "the test cases you gave" },
};

/** How deep: which kinds are written. Quick is for a first look; deep is everything. */
export const DEPTH_KINDS: Record<Depth, Kind[]> = {
  quick: ["happy", "negative"],
  standard: ["happy", "negative", "edge", "permission", "state", "settings"],
  deep: ["happy", "negative", "edge", "permission", "state", "settings", "data", "timing", "visibility", "api", "design", "error-guessing"],
};

const PRIORITY: Record<string, string> = { P0: "Critical", P1: "High", P2: "Medium", P3: "Low" };
const STATUS: Record<string, string> = { Pass: "Passed", Fail: "Failed", "Couldn't tell": "Could not check", "Partly checked": "Partly checked", "Not run": "Not run" };

const one = (t: string) => t.replace(/\s+/g, " ").trim();
/** how a tried flow ended, for the reader: it works · it works as far as it could be tried · the app did the wrong thing · it could not be finished */
export type FlowResult = "works" | "partly" | "broken" | "unreached";
const PARTLY = /^(Every step the automation could do worked|Every request answered as the case expects)/i;
/** why a tried flow did not simply work: a broken flow's bug in the runner's plain words, else the reason said plainly */
const flowWhy = (f: { verdict: string; why: string; bug?: { title: string } }): string => (f.verdict === "works" ? "" : f.verdict === "broken" && f.bug?.title ? sentence(plain(f.bug.title)) : plainWhy(f.verdict === "broken" ? "Fail" : "Couldn't tell", f.why));
export const flowResult = (verdict: string, why: string): FlowResult => (verdict === "works" ? "works" : verdict === "broken" ? "broken" : PARTLY.test(String(why ?? "").trim()) ? "partly" : "unreached");
const cut = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, "")}…`);
const sentence = (t: string) => { const x = one(t).replace(/[;,:—-]+$/, ""); return x ? (/[.!?…”"]$/.test(x) ? x : `${x}.`) : x; };
/**
 * What the document and the written cases say. The model already writes these in the screens' words, so only the
 * few code marks that slip in are taken out — a setting's key, back-ticks, "the PRD". (The suite's heavier rewrite is
 * for engineer-written cases: here it turned the "Responses" tab into "answer".)
 */
export function plain(raw: string): string {
  let t = String(raw ?? "").replace(/`([^`]*)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1");
  // a company setting's key (three words or more joined by underscores) is named the way a person would read it
  t = t.replace(/(?:the (?:company )?setting )?["“]?\b([a-z][a-z0-9]*(?:_[a-z0-9]+){2,})\b["”]?/g, (_m, k: string) => `the setting “${k[0].toUpperCase()}${k.slice(1).replace(/_/g, " ")}”`);
  t = t.replace(/\b[a-z][a-z0-9]*_[a-z0-9]+\b/g, (m) => m.replace(/_/g, " "));
  t = t.replace(/\bthe PRD's\b/g, "the document's").replace(/\bThe PRD's\b/g, "The document's").replace(/\b(the |a )PRD\b/g, "the document").replace(/\b(The |A )PRD\b/g, "The document").replace(/\bPRD\b/g, "the document");
  return t.replace(/[ \t]+/g, " ").replace(/\s+([,.;:])/g, "$1").trim();
}
/** what the session itself says to its tester (questions, reasons): also its own shop talk in the tester's vocabulary */
export function soften(raw: string): string {
  return plain(plainText(String(raw ?? "").replace(/\s+through the platform\b/gi, ""))).replace(/\bsanity (run|step|check)\b/gi, "quick check").replace(/\bthe automation\b/gi, "I")
    .replace(/\bQA test vendors?\b/g, (m) => (m.endsWith("s") ? "test vendors" : "test vendor")).replace(/\bthe platform\b/gi, "I")
    .replace(/\b(?:the |a )?(?:fixed )?(?:published |live |closed |draft )?prepared (state|event)\b/gi, "the event I set up").replace(/\busing the event I set up\b/gi, "on the event I set up")
    .replace(/\breopen(ing)? the requirement step\b/gi, "going back to the plan").replace(/\bthe card\b/gi, "the plan").replace(/\bthe the\b/g, "the");
}

/**
 * WHY A FLOW OR A CASE ENDED THE WAY IT DID — as one or two short sentences anyone can read.
 * The runner's own reason names steps, locators, checks as data; here the same fact is said plainly.
 */
export function plainWhy(status: string, raw: string): string {
  return plainWhy0(status, raw).replace(/…\.$/, "…");
}
function plainWhy0(status: string, raw: string): string {
  let w = one(String(raw ?? ""));
  if (!w) return status === "Pass" ? "Everything worked." : "";
  // what the run adds for the engineer
  w = w.replace(/\s*Ran with .*?switched back afterwards\./i, "").replace(/\s*\(captured for a look\)/gi, "")
    .replace(/\s*(?:The app (?:did not refuse anything|refused nothing), so )?this is an automation gap, not a product bug\./gi, "")
    .replace(/\s*This is not a product failure\./gi, "").replace(/\s*\(not evidence about the product\)/gi, "").trim();
  const quoted = (x: string) => cut(one(x).replace(/^["“](.*)["”]$/, "$1").replace(/\.+$/, ""), 160);
  // a step as the runner names it → as a person would: no data in braces, no "key: value" in brackets
  const stepWords = (x: string) => quoted(soften(x.replace(/\{.*$/, "").replace(/^Check:\s*/i, "").replace(/switch portal \(to: (\w+)(?:, vendor: ([^)]+))?\)?/i, (_m, to: string, v?: string) => `switch to the ${to} side${v ? ` as ${v}` : ""}`).replace(/act as \(who: ([^)]+)\)?/i, "sign in as $1").replace(/\s*\((?:[a-z]+: [^)]*)\)?/gi, "")));
  let m: RegExpMatchArray | null;

  if (/model that turns steps into actions was not answering/i.test(w)) return "I could not think this one through just now — my model was not answering. Nothing is wrong with the case. Run it again.";
  if (/^The test site could not be reached/i.test(w)) return "The test site could not be reached, so I stopped before this one. Check the VPN and run it again.";
  if (/is not one the agent may reconfigure/i.test(w)) return "This needs a company setting switched, and I don't switch settings on this company unless you say so.";
  if (/ENETUNREACH|ENOTFOUND|ECONNRE|getaddrinfo|ETIMEDOUT|socket hang up/i.test(w)) return "The connection to the test site dropped while this was running. Check the VPN and try again.";
  if (status === "Pass") {
    if ((m = w.match(/^All (\d+) steps? worked/i))) return `All ${m[1]} steps worked.`;
    return "Everything worked.";
  }
  if ((m = w.match(/^Blocked: it needs (.+?)(?:, and that setting cannot be switched|\.\s|\.$)/i))) {
    const names = [...m[1].matchAll(/\b([a-z][a-z0-9]*(?:_[a-z0-9]+)+)\b/g)].map((x) => `“${x[1][0].toUpperCase()}${x[1].slice(1).replace(/_/g, " ")}”`);
    const which = names.length ? ` (${[...new Set(names)].slice(0, 3).join(", ")})` : "";
    return /hidden setting|Procol-employee/i.test(w) ? `This needs a company setting only a Procol employee can switch${which}.` : `This needs a company setting I can't switch on this company${which}.`;
  }
  if (/^The API test could not be written/i.test(w)) return "I can't check this one directly in the system yet.";
  if ((m = w.match(/^Blocked:\s*(.+)$/i))) return sentence(soften(m[1].split(/;\s+/)[0]));
  if ((m = w.match(/^It starts from this:\s*(.+?)\s+is not built by the API set-up yet/i))) return `I can't set up what this starts from yet: ${quoted(soften(m[1]))}.`;
  if (/could not be turned into browser actions/i.test(w)) return "I could not work out the clicks for this one.";
  if (/^The run was stopped/i.test(w)) return /finished/.test(w) ? "Stopped before this one finished." : "Stopped before this one.";
  if (/no QA test vendor/i.test(w)) return "This company has no test vendor to invite, so I could not go on.";
  if ((m = w.match(/this company has no QA test user who plays "([^"]+)"/i))) return `This company has no test user for “${m[1]}”.`;
  if (/starting event could not be built|start state could not be built|could not build the/i.test(w)) return "I could not set up the event this starts from.";
  if ((m = w.match(/At step (\d+)(?: \(([^)]*)\))? the app refused: [“"]([^”"]+)[”"]/i))) return `At step ${m[1]}${m[2] ? ` (${quoted(m[2])})` : ""} the app did not go ahead, and it should have.`;
  if ((m = w.match(/At step (\d+) the screen did not show what the case expects\. Expected:\s*(.+?)\s*What it showed instead:/i))) {
    // a check written as data ('value {"label":…} holds') says nothing to a reader: only a check in words is repeated
    const exp = /[{}]|\bholds\b|status ""|^The text is NOT/i.test(m[2]) ? "" : sentence(soften(m[2]));
    return `At step ${m[1]} the screen did not show what the test case expects.${exp ? ` Expected: ${exp}` : ""}`;
  }
  if ((m = w.match(/^(\d+) checks? did not hold/i))) return `${m[1] === "1" ? "One check" : `${m[1]} checks`} did not match what the test case expects.${/second fresh record/i.test(w) ? " It failed the same way a second time." : ""}`;
  if ((m = w.match(/found no control with that name on the screen: no control reading "([^"]+)"/i))) return `I could not find “${m[1]}” on the screen.`;
  if ((m = w.match(/(?:goal|need):\s*(.+?)\)\.?(?:\s*—|\s*$)/i)) || (m = w.match(/no step (?:yet )?for:\s*([^;—]+)/i))) return `I don't know how to do this part yet: ${quoted(soften(m[1]))}.`;
  if ((m = w.match(/part of the case has no step yet/i))) return "The steps I could do all worked. One part I can't do yet, so it was not checked.";
  if ((m = w.match(/Not covered:\s*([^;]+)/i))) return /\b(API|request|path|method|operation|vocabulary|recipe|expressible|expressed|body)\b/i.test(m[1]) ? "What I could check was right. One part I can't check yet." : `What I could check was right. Not checked: ${quoted(soften(m[1]))}.`;
  if ((m = w.match(/could not (?:do|reach the control for) step (\d+) \((.+?)\.?\):/i))) return `I got stuck at step ${m[1]}: ${stepWords(m[2])}.`;
  if ((m = w.match(/^Step (\d+) \((.+?)\.?\) (?:could not be checked|found nothing it could judge)/i))) return `I could not check step ${m[1]}: ${stepWords(m[2])}.`;
  if (/Publish did not go through and the app showed no message/i.test(w)) return "Publish did not go through and the app said nothing, so I could not tell why.";
  if ((m = w.match(/^Step (\d+) \((.+?)\.?\):/i))) return `I got stuck at step ${m[1]}: ${stepWords(m[2])}.`;
  if (/The run broke before it could finish/i.test(w)) return "The run stopped unexpectedly. Try this one again.";
  // anything else: the runner's sentence with the data and the code marks taken out
  const rest = soften(w.replace(/\{[^{}]*\}/g, "").replace(/\[[^\]]{40,}\]/g, "").replace(/\b(locator|selector)\.[A-Za-z]+:?/g, "").replace(/\b\d{4,}ms\b/g, "a while"));
  return cut(sentence(rest.split(/(?<=\.)\s+/).slice(0, 2).join(" ")), 260);
}

/** What the runner says while a flow or a case runs, as the few plain things worth showing. Null: keep the last one. */
export function plainLine(raw: string): string | null {
  const l = String(raw ?? "").trim();
  // the agent's own plain-English sentences (claude/claudeCase.ts) are shown as written
  if (l.startsWith("» ")) return l.slice(2).trim() || null;
  let m: RegExpMatchArray | null;
  if ((m = l.match(/^(\d+)\s*\/\s*(\d+)\b/)) || (m = l.match(/\bstep (\d+)\s*(?:\/|of)\s*(\d+)/i))) return `Step ${m[1]} of ${m[2]} on the screen`;
  if ((m = l.match(/waiting for the bidding window to close\s*—\s*(?:(\d+)m )?(\d+)s left/i))) return `Waiting for bidding to close on the test event (${m[1] ? `about ${Number(m[1]) + 1} min` : `${m[2]} s`} left)`;
  if (/^waiting\b/i.test(l)) return "Waiting for the test event";
  if (/^[✓✗✕]\s*\[INV-/.test(l)) return "Checking the numbers on the test event";
  if (/^event ready/i.test(l)) return "The test event is ready";
  if (/^Reading the case/i.test(l)) return "Reading it";
  if (/^Switch(ing|ed)\b|needs the (company )?setting|switched back|Restor/i.test(l)) return /back/i.test(l) ? "Putting a setting back" : "Switching a setting for this one (I put it back after)";
  if (/Compiling|Plan reused|^Plan:|turned into browser actions|Writing the API test/i.test(l)) return "Working out the clicks";
  if (/^Starts from scratch/i.test(l)) return "Opening the screen";
  if (/^Starts from|building an? .* event|start state|starting event|built by API|fresh event|Preparing/i.test(l)) return "Setting up an event to test on";
  if (/Second opinion|Repair|running the case again|run again/i.test(l)) return "Trying it again a different way";
  if (/Bug written|plain words/i.test(l)) return "Writing down what went wrong";
  if (/sign(ing|ed) in|log(ging|ged) in|OTP/i.test(l)) return "Signing in";
  return null;
}

function plainEnvError(raw: string, company: string): string {
  const w = String(raw ?? "");
  if (/cannot be reached|does not resolve|no answer within|ENOTFOUND|ETIMEDOUT/i.test(w)) return "I can't reach this address. Check the address and the VPN, then try again.";
  if (/No live console session/i.test(w)) return `I could not sign in to ${company}. Someone has to sign in to it once on the Procol console; then try again.`;
  if (/OTP|sign-in rule/i.test(w)) return `I don't know how to sign in to ${company} yet.`;
  if (/refused the token|is not set|token/i.test(w)) return "I have no working key for this site. Ask whoever set up spine.ai to add one.";
  if (/not an environment|API root/i.test(w)) return "I don't know this site yet. Give its API address and the name of its saved key too.";
  if (/not a URL/i.test(w)) return "That does not look like an address. Try something like https://cpanel.ag-ri.in";
  if (/did not finish within/i.test(w)) return "The site took too long to answer. Try again.";
  if (/cancelled/i.test(w)) return "Stopped before a company was chosen.";
  return cut(sentence(soften(w)), 220);
}

// ── the view ───────────────────────────────────────────────────────────────────────────────────

export interface PlainCase {
  /** only a person can check it (an email's text, another person's screen): the platform does not run it */
  manual?: boolean;
  id: string; title: string; kind: string; from: string; priority: string; important: boolean; pre: string; steps: string[]; expected: string; data: string;
  /** the flows this case continues from: their steps run first, but are not repeated on the case (one small check per case) */
  after?: string;
  toConfirm?: { qid: string; text: string };
}
export interface PlainQuestion { qid: string; step: string; source: string; kind: string; text: string; why: string; options: Array<{ value: string; label: string; means: string }>; suggested: string; blocking: boolean; deadlineAt?: string; ifNoAnswer?: string; /** the tester may answer in their own words: what the box says */ free?: string }

export interface GuideView {
  id: string;
  name: string;
  at: GuideStep;
  busy: { action: string; since: string } | null;
  where: null | { company: string; companyId: number; place: string; /** how many of the company's settings were read */ settings: number; vendors: number; vendorNames: string[]; checkedAt: string; canRun: boolean; /** Start testing goes straight to the test cases (no quick check of the flows) */ straight?: boolean; error?: string };
  what: null | { title: string; summary: string; file: string; extras: string[]; problems: string[]; /** no document was given: the sentence the tester typed, which the platform worked from */ brief?: string };
  plan: null | {
    modules: Array<{ id: string; name: string; what: string; off: boolean; flows: Array<{ id: string; name: string; who: string; steps: string[]; ends: string; on: boolean }> }>;
    rules: string[];
    depth: Depth;
    /** other parts of Procol this can change ("Purchase Order", "Master QCS ranks") — each gets a test case */
    touches: string[];
  };
  check: null | { flows: Array<{ id: string; name: string; result: FlowResult; why: string }>; works: number; total: number };
  cases: null | { total: number; important: number; depth: string; how: Array<{ label: string; how: string; count: number }>; groups: Array<{ module: string; cases: PlainCase[] }>; frozen: boolean };
  run: null | {
    total: number; done: number; tally: Record<string, number>;
    results: Array<{ id: string; title: string; module: string; status: string; why: string; /** the browser run (Watch again) */ run?: string; /** the agent's step-by-step record */ agent?: unknown }>;
    bugs: Array<{ caseId: string; title: string; severity: string; happened: string; expected: string; shots: Array<{ src: string; caption: string }>; repeat: string; repeatWords: string }>;
    flaky: string[];
    report: string | null; workbook: string | null; bugsLink: string | null; waiting: number;
    /** test cases that waited for an answer the tester has given now: "resume" runs them */
    resume: number;
  };
  questions: PlainQuestion[];
  /** what the platform asked before testing and what the tester said, in order (the conversation so far) */
  talk: Array<{ q: string; a: string; did: string }>;
}

const cardOf = (s: Session) => s.understanding as unknown as Understanding | undefined;
const guideOf = (s: Session) => (s.guide ?? {}) as { depth?: Depth; folded?: string[] };
const genSheet = (s: Session) => `gen-${s.id}`;
const shotUrl = (file: string) => `/api/ui-evidence?path=${encodeURIComponent(file)}`;

export function plainQuestion(q: SessionQuestion): PlainQuestion {
  return {
    qid: q.qid, step: q.step, source: q.source, kind: q.kind, text: soften(q.text), why: soften(q.why ?? ""),
    options: (q.options ?? []).map((o) => ({ value: o.value, label: soften(o.label), means: soften(o.means ?? "") })),
    suggested: q.suggested ?? "", blocking: q.blocking, ...(q.ref?.free ? { free: q.ref.free } : {}), ...(q.deadlineAt ? { deadlineAt: q.deadlineAt } : {}), ...(q.ifNoAnswer ? { ifNoAnswer: soften(q.ifNoAnswer) } : {}),
  };
}

/** where a generated case comes from, in words: the flow's name or the rule's sentence */
function fromOf(card: Understanding | undefined, source: string): { from: string; feature: string } {
  const src = String(source ?? "");
  if (/^uploaded\b/i.test(src)) return { from: "Your own sheet", feature: "__own" };
  const mod = src.match(/^module:\s*(.+?)\s*$/i) ?? src.match(/^module:\s*([^]+?)(?:\s{2,}|$)/i);
  if (mod) return { from: "", feature: `__mod:${mod[1].trim()}` };
  const known = src.match(/known behaviou?r:\s*(.+?)(?:\s+error-guessing\b.*)?$/i);
  if (known) return { from: `Seen to go wrong before: ${cut(plain(known[1]), 140)}`, feature: "__known" };
  const side = src.match(/side effect:\s*(.+?)\s*(?:→|->)\s*(.+?)(?:\s+error-guessing\b.*)?$/i);
  if (side) return { from: `Can also change: ${cut(plain(side[2]), 110)}`, feature: "__side" };
  const fl = card?.flows.find((f) => new RegExp(`\\b${f.id}\\b`).test(src));
  if (fl) return { from: `Flow: ${fl.name}`, feature: fl.feature };
  const r = card?.rules.find((x) => new RegExp(`\\b${x.id}\\b`).test(src));
  if (r && /^the tester's answer/i.test(r.source)) return { from: `Your answer: ${cut(plain(r.text), 150)}`, feature: "__answers" };
  if (r) return { from: `Rule: ${cut(plain(r.text), 150)}`, feature: r.feature ?? "" };
  if (/ticket/i.test(src)) return { from: "An earlier bug report", feature: "" };
  return { from: "", feature: "" };
}

/**
 * A case that starts on an unpublished event carries the steps of the flows before it (it has to create the event on
 * screen to run). On the page those steps are not repeated: the case shows its own steps and says which flows it
 * continues from — one small check per case, linked to the one before, as the team writes them.
 */
function ownSteps(c: SheetCase, card: Understanding | undefined): { steps: string[]; after: string } {
  if (!card || !/Runs as the continuation of "/.test(String(c.why ?? ""))) return { steps: c.steps, after: "" };
  const cited = `${c.source ?? ""} ${c.scenario ?? ""}`;
  const rule = card.rules.find((x) => new RegExp(`\\b${x.id}\\b`).test(cited));
  const src = card.flows.find((f) => new RegExp(`\\b${f.id}\\b`).test(cited)) ?? (rule?.feature ? card.flows.find((f) => f.feature === rule.feature) : undefined);
  // the same chain the case was written with (sanity.ts leadIn); shown only when the case really begins with it
  const lead = src ? leadIn(card, src, src.preconditions.join(" ")) ?? leadIn(card, src, `${src.preconditions.join(" ")} ${c.title} not yet published`) : null;
  if (!lead || lead.steps.length >= c.steps.length || !lead.steps.every((s, i) => c.steps[i] === s)) return { steps: c.steps, after: "" };
  return { steps: c.steps.slice(lead.steps.length), after: lead.flows.map((f) => plain(f.name)).join(" → ") };
}

/** a case's title for the reader; the two halves of an invite pair say which way the vendor comes on */
const caseTitle = (raw: string) => plain(raw).replace(/\s*\((?:vendors invited by name|Invite Vendor — all suggested vendors)\)\s*$/i, (m) => (/by name/i.test(m) ? " (vendor added by name)" : " (with “Invite Vendor”)"));

function plainCase(c: SheetCase, card: Understanding | undefined, confirm: Map<string, SessionQuestion>): PlainCase & { feature: string } {
  const kind = String(c.scenario ?? "").split(" — ")[0].trim().toLowerCase();
  // a case written module by module belongs to its module (session/moduleWriter.ts)
  const { from, feature } = /^module:/i.test(c.source ?? "") ? { from: "", feature: `__mod:${c.module}` } : fromOf(card, `${c.source ?? ""} ${c.scenario ?? ""}`);
  const q = confirm.get(c.id.toUpperCase());
  const own = ownSteps(c, card);
  return {
    id: c.id, title: caseTitle(c.title),
    kind: KIND_PLAIN[kind]?.label ?? "", from, priority: PRIORITY[c.priority] ?? c.priority, important: /^(P[01]|Critical|High)$/i.test(c.priority),
    ...(FOR_A_PERSON.test(c.preconditions) ? { manual: true } : {}),
    pre: c.preconditions && c.preconditions !== "-" ? plain(c.preconditions.replace(/^\s*for a person to check\s*[:.—-]?\s*/i, "")).replace(/\s=\s*"([^"]+)"/g, " is “$1”") : "", steps: own.steps.map((x) => plain(x.replace(/^\d+[.)]\s*/, ""))), ...(own.after ? { after: own.after } : {}), expected: plain(c.expected), data: c.testData && c.testData !== "-" ? plain(c.testData) : "",
    ...(q ? { toConfirm: { qid: q.qid, text: soften(q.text) } } : {}), feature,
  };
}

/** Everything the home screen shows for a session, in plain words. */
export function guideView(s0: Session, busy: { action: string; since: string } | null = null): GuideView {
  const s = loadSession(s0.id) ?? s0;
  const card = cardOf(s);
  const g = guideOf(s);
  const env = s.env;
  const envOk = !!env?.profileId;
  const company = env?.companyName ?? (env?.companyId ? `company ${env.companyId}` : "the company");
  const where: GuideView["where"] = env ? {
    company, place: env.kind === "uat" ? "UAT" : (() => { try { return new URL(env.url).hostname; } catch { return env.url; } })(),
    companyId: env.companyId ?? 0, settings: Math.max(env.snapshot?.settings?.flags ?? 0, (env.snapshot?.settings as any)?.catalogue ?? 0),
    vendors: env.snapshot?.vendors?.count ?? 0, vendorNames: env.snapshot?.vendors?.names ?? [], checkedAt: env.snapshot?.at ?? "", canRun: env.kind === "uat", straight: agentEngine().ok && process.env.SPINE_QUICK_CHECK !== "on",
    ...(env.error && !envOk ? { error: plainEnvError(env.error, company) } : {}),
  } : null;

  const intake = (s.intake ?? {}) as any;
  const what: GuideView["what"] = card ? {
    title: plain(card.title), summary: plain(card.summary), file: intake.prd?.kind === "text" ? "" : (String(intake.prd?.file ?? "").split("/").pop()?.replace(/^prd-/, "") ?? "").replace(/_/g, " "),
    extras: [intake.sheet ? `your sheet (${intake.sheet.count} test cases)` : "", intake.frames ? `${intake.frames.count} screen design${intake.frames.count === 1 ? "" : "s"}` : "", intake.figma?.frames ? `${intake.figma.frames} Figma screens` : ""].filter(Boolean),
    problems: [intake.notion ? "I can't open Notion links. Paste the page's text instead." : "", intake.figma?.note ? "I could not open the Figma link." : ""].filter(Boolean),
    ...(intake.brief ? { brief: String(intake.brief) } : {}),
  } : null;

  let plan: GuideView["plan"] = null;
  if (card) {
    const feats = card.features.length ? card.features : [{ id: "F1", name: card.title, what: "" } as any];
    const known = new Set(feats.map((f) => f.id));
    const modules = feats.map((f) => ({
      id: f.id, name: plain(f.name), what: plain(f.what ?? ""), off: !!f.off && !f.testAnyway,
      flows: card.flows.filter((fl) => fl.feature === f.id || (!known.has(fl.feature) && f === feats[0])).map((fl) => ({ id: fl.id, name: plain(fl.name), who: plain(fl.role || "Buyer"), steps: fl.steps.map((x) => plain(x)), ends: plain(fl.endState ?? ""), on: !fl.skip, person: forAPerson(fl) })),
    })).filter((m) => m.flows.length);
    // the other parts of Procol this can change (prompts/side-effects.md), so the plan says it before any case is written
    const touches = touchedBy(`${card.title} ${card.summary} ${card.features.map((f) => f.name).join(" ")} ${card.flows.filter((f) => !(f as any).skip).map((f) => `${f.name} ${f.steps.join(" ")}`).join(" ")}`, 5);
    plan = { modules, rules: card.rules.map((r) => plain(r.text)), depth: g.depth ?? "standard", touches };
  }

  const sanity = s.sanity as unknown as (SanityResult & { accepted?: boolean }) | undefined;
  const tried = (sanity?.flows ?? []).filter((f) => !/^The run was stopped/i.test(f.why ?? ""));
  const check: GuideView["check"] = tried.length ? {
    flows: tried.map((f) => ({ id: f.id, name: plain(card?.flows.find((x) => x.id === f.id)?.name ?? f.name), result: flowResult(f.verdict, f.why), why: flowWhy(f) })),
    works: tried.filter((f) => ["works", "partly"].includes(flowResult(f.verdict, f.why))).length, total: tried.length,
  } : null;

  const all = questionsOf(s);
  const confirm = new Map<string, SessionQuestion>();
  for (const q of all) if (q.source === "cases" && isOpen(q) && q.ref?.caseId) confirm.set(q.ref.caseId.toUpperCase(), q);

  let cases: GuideView["cases"] = null;
  const gen = s.generation as any;
  if (gen?.total) {
    const rows = sheetCases(genSheet(s)).map((c) => plainCase(c, card, confirm));
    const names = new Map<string, string>((card?.features ?? []).map((f) => [f.id, plain(f.name)]));
    const SPECIAL: Record<string, string> = { __own: "From your sheet", __answers: "From your answers", __known: "What has gone wrong before", __side: "What else this can change" };
    const order = [...(card?.features ?? []).map((f) => f.id), "__answers", "__side", "__known", "", "__own"];
    // the team's way (session/moduleWriter.ts): one group per numbered module, in the module order
    const modular = gen.writer === "modules";
    const modOrder = modular ? ((gen.modules ?? []) as Array<{ name: string }>).map((m) => m.name) : [];
    const groups = modular
      ? [...modOrder, ...new Set(rows.map((r) => r.feature.startsWith("__mod:") ? r.feature.slice(6) : "").filter((x) => x && !modOrder.includes(x)))]
          .map((name) => ({ module: name, cases: rows.filter((r) => r.feature === `__mod:${name}`).map(({ feature: _f, ...r }) => r) })).filter((x) => x.cases.length)
      : order.map((fid) => ({ module: SPECIAL[fid] ?? names.get(fid) ?? "Other checks", cases: rows.filter((r) => (names.has(r.feature) || SPECIAL[r.feature] ? r.feature : "") === fid).map(({ feature: _f, ...r }) => r) })).filter((x) => x.cases.length);
    const how = modular ? [{ label: "The team's way", how: `numbered modules in the order a person meets them, one small check per case, negative cases first, the document's own sentences and the team's own sheets as examples${gen.asked ? `; ${gen.asked} question(s) asked on the way` : ""}`, count: rows.length }] : ((gen.sections ?? []) as Array<{ kind: string; count: number }>).reduce<Array<{ label: string; how: string; count: number }>>((acc, sec) => {
      const k = KIND_PLAIN[sec.kind]; if (!k || !sec.count) return acc;
      const have = acc.find((x) => x.label === k.label); if (have) have.count += sec.count; else acc.push({ label: k.label, how: k.how, count: sec.count });
      return acc;
    }, []);
    cases = { total: rows.length, important: rows.filter((r) => r.important).length, depth: String(gen.depth ?? ""), how, groups, frozen: !!(s.review as any)?.sheetId && !(s.review as any)?.dirty };
  }

  // the runs of the cases as they stand: once the cases are written again (or changed), the session is back at
  // "test cases" until they are run — an older run's results are not shown against newer cases
  let run: GuideView["run"] = null;
  const runIds: string[] = (s.review as any)?.dirty ? [] : (s.execution as any)?.runIds ?? [];
  if (runIds.length) {
    const rep = report(s);
    const frozen = rep.sheet ? sheetCases(rep.sheet) : [];
    const genRows = sheetCases(genSheet(s));
    const moduleOf = (title: string) => { const gc = genRows.find((x) => sameTitle(x.title, title)); const f = gc ? fromOf(card, `${gc.source ?? ""} ${gc.scenario ?? ""}`).feature : ""; return plain(card?.features.find((x) => x.id === f)?.name ?? ""); };
    const results = frozen.map((c) => { const v = rep.latest[c.id]; return { id: c.id, title: caseTitle(c.title), module: moduleOf(c.title), status: v ? STATUS[v.status] ?? v.status : "Not run yet", why: v ? plainWhy(v.status, v.why) : "", ...(v?.planRunId ? { run: v.planRunId } : {}), ...(v?.agent ? { agent: v.agent } : {}) }; });
    const tally: Record<string, number> = {};
    for (const r of results) tally[r.status] = (tally[r.status] ?? 0) + 1;
    const bugs = rep.bugs.map((b) => {
      const rc = loadSheetRun(b.runId)?.cases.find((c) => c.id === b.caseId);
      return {
        caseId: b.caseId, title: plain(b.title), severity: String(b.severity ?? ""), happened: plain(String(b.whatHappened ?? "").split(/\s*What actually happens:/i)[0]), expected: plain(String(b.expected ?? "")),
        shots: (rc?.bug?.shots ?? rc?.shots ?? []).slice(-2).map((x) => ({ src: shotUrl(x.file), caption: plain(x.caption ?? "") })),
        repeat: b.repeat.state, repeatWords: b.repeat.state === "confirmed" ? "Failed again on a fresh event" : b.repeat.state === "same event" ? "Failed twice on the same event" : "Failed once — check it again",
      };
    });
    const last = rep.runs.at(-1);
    run = { total: results.length, done: results.filter((r) => r.status !== "Not run yet").length, tally, results, bugs, flaky: rep.flaky.map((f) => f.caseId), report: last?.report ?? null, workbook: last?.workbook ?? null, bugsLink: rep.bugsLink, waiting: rep.queued, resume: resumableCount(s) };
  }

  // the "which flows" question is answered by the plan's own ticks; a case's "to confirm" question sits on its case
  const questions = all.filter((q) => isOpen(q) && q.source !== "flows" && q.source !== "cases").map(plainQuestion);
  const talk = all.filter((q) => q.source === "interview" && !isOpen(q) && q.closed !== "cancelled").map((q) => ({
    q: soften(q.text), a: soften((q.options ?? []).find((o) => o.value === (q.skipped ? q.suggested : q.answer))?.label ?? q.answer ?? ""), did: soften(q.outcome ?? ""),
  }));

  const at: GuideStep = !envOk ? "where" : !card?.flows?.length ? "what" : runIds.length ? "run" : gen?.total ? "cases" : check ? "check" : "plan";
  return { id: s.id, name: s.name, at, busy, where, what, plan, check, cases, run, questions, talk };
}

/**
 * THE SESSION'S TEST CASES AS ONE EXCEL SHEET, the way the team writes them by hand (test-cases/guide_sheet.py):
 * each case in plain words with its own steps, "Continues from …" where it follows other flows, and — once the
 * cases have run — the status and a short actual result. One sheet; nothing of the runner's talk.
 */
export function guideSheet(s0: Session): { body: Buffer; name: string } {
  const s = loadSession(s0.id) ?? s0;
  const card = cardOf(s);
  const v = guideView(s);
  if (!v.cases?.total) throw new Error("There are no test cases yet.");
  const names = new Map<string, string>((card?.features ?? []).map((f) => [f.id, plain(f.name)]));
  const ran = !!v.run;
  // once run, the rows are the frozen sheet's (the ids the results carry); until then, the written ones
  const rows = ran ? sheetCases((s.review as any).sheetId) : sheetCases(genSheet(s));
  const results = new Map((v.run?.results ?? []).map((r) => [r.id, r]));
  const bugs = new Map((v.run?.bugs ?? []).map((b) => [b.caseId, b]));
  // a hand-written sheet does not speak as the tool: "I got stuck at step 4" is "Stopped at step 4"
  const sheetVoice = (x: string) => x
    .replace(/^I don't know how to do this part yet: /, "Not checked. This part could not be done: ")
    .replace(/^The steps I could do all worked\. One part I can't do yet, so it was not checked\.$/, "The steps that were done worked. One part was not checked.")
    .replace(/^I got stuck at step (\d+)/, "Stopped at step $1").replace(/^I could not check step (\d+)/, "Step $1 could not be checked")
    .replace(/^I could not find (“[^”]+”) on the screen\.$/, "$1 was not found on the screen.").replace(/^I could not set up /, "Could not set up ").replace(/^I can't set up what this starts from yet/, "What this starts from could not be set up")
    .replace(/^I could not work out the clicks for this one\.$/, "Not run: the steps could not be turned into actions.").replace(/^I can't check this one directly in the system yet\.$/, "Not checked directly in the system.")
    .replace(/^What I could check was right\./, "What was checked was right.").replace(/ I can't check yet\.$/, " was not checked.").replace(/, so I could not (tell why|go on)\.$/, ".").replace(/\bwhich I can't switch\b/, "which could not be switched");
  const STATUS_CELL: Record<string, string> = { Passed: "Pass", Failed: "Fail", "Could not check": "Couldn't Tell", "Partly checked": "Couldn't Tell", "Not run": "Not Run", "Not run yet": "Not Run" };
  const cases = rows.map((c) => {
    const pc = plainCase(c, card, new Map());
    const r = results.get(c.id); const b = bugs.get(c.id);
    return {
      id: c.id, module: pc.feature.startsWith("__mod:") ? c.module : pc.feature === "__own" ? "From your sheet" : pc.feature === "__answers" ? "From your answers" : names.get(pc.feature) ?? plain(card?.title ?? ""),
      role: c.role ?? "", portal: c.portal ?? "", configs: c.configs && c.configs !== "None" ? c.configs : "None", testType: c.testType ?? "",
      scenario: pc.feature.startsWith("__mod:") ? c.scenario : pc.from.replace(/^(Flow|Rule|Your answer):\s*/, ""), title: pc.title,
      pre: pc.after ? `Continues from: ${pc.after}.` : pc.pre, steps: pc.steps, data: pc.data, expected: pc.expected, priority: pc.priority,
      actual: b ? b.happened || b.title : r && r.status !== "Not run yet" ? sheetVoice(r.why) : "", status: r ? STATUS_CELL[r.status] ?? "Not Run" : "Not Run",
      remarks: b ? b.repeatWords : /^Record what happens/i.test(pc.expected) ? "The document does not say what should happen here." : "",
    };
  });
  const dir = join(SESSIONS_DIR, `${s.id}-files`);
  mkdirSync(dir, { recursive: true });
  const src = join(dir, "cases-sheet.json"); const out = join(dir, "cases-sheet.xlsx");
  writeFileSync(src, JSON.stringify({ feature: v.what?.title ?? s.name, cases }));
  const p = spawnSync("python3", ["-P", GUIDE_SHEET_PY, src, out], { timeout: 120_000, encoding: "utf8" });
  if (p.status !== 0) throw new Error(`The sheet could not be made: ${String(p.stderr).trim().split("\n").pop()}`);
  const title = (v.what?.title ?? s.name).replace(/[^\w .()-]/g, "").trim().slice(0, 60) || "Test Cases";
  return { body: readFileSync(out), name: `${title} - Test Cases.xlsx` };
}

// ── the steps, chained for the home screen ─────────────────────────────────────────────────────

const DAY = 24 * 3600_000;

/** Step 1. A saved place whose check is less than a day old is used as it is; anything else is checked live. */
export async function runWhere(s: Session, b: EnvInput & { profileId?: string; fresh?: boolean }, say: Say): Promise<void> {
  // a company picked from the search box: its number is enough — it is on Procol's UAT, and one used before keeps its saved place
  if (b.companyId && !b.url && !b.profileId) {
    const known = listProfiles().find((x) => x.kind === "uat" && x.companyId === Number(b.companyId));
    if (known) b = { ...b, profileId: known.id };
    else b = { ...b, url: UAT_URL, companyId: Number(b.companyId) };
  }
  const p = b.profileId ? listProfiles().find((x) => x.id === b.profileId) : undefined;
  if (p && !b.fresh && Date.now() - new Date(p.snapshotAt).getTime() < DAY) {
    useProfile(s, p.id);
    say({ type: "note", text: `Using ${p.companyName ?? "the saved place"}.` });
    return;
  }
  const input: EnvInput = p ? { url: p.url, companyId: p.companyId, signIn: p.signIn, apiBaseUrl: p.apiBaseUrl, tokenVar: p.tokenVar } : b;
  if (!p && !/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/i.test(String(b.url ?? "").trim())) throw new Error("That does not look like an address. Try something like https://cpanel.ag-ri.in");
  const company = () => (loadSession(s.id)?.env?.companyName ?? p?.companyName ?? "the company");
  say({ type: "phase", phase: "where", text: "Reaching the site" });
  let failed = "";
  await runEnvironmentStep(s, input, (e: any) => {
    if (e.type === "reach" && e.ok) say({ type: "phase", phase: "where", text: "Signing in" });
    else if (e.type === "signin" && e.ok) say({ type: "phase", phase: "where", text: "Reading the company's settings" });
    else if (e.type === "settings" || e.type === "gates") say({ type: "phase", phase: "where", text: "Finding the test vendors" });
    else if (e.type === "error") failed = String(e.why ?? "");
  });
  if (failed) throw new Error(plainEnvError(failed, company()));
}

const UAT_URL = "https://cpanel.ag-ri.in";

/** Later steps rest on the document: a new reading starts them again. */
function resetAfterReading(s: Session): void {
  const old = sheetCases(genSheet(s)).map((c) => c.id);
  if (old.length) removeSheetCases(genSheet(s), old);
  updateSession(s, (f) => {
    delete f.sanity; delete f.generation; delete f.review; delete f.execution;
    f.stale = [];
    f.guide = { ...(f.guide ?? {}), folded: [] };
    for (const q of (f.questions ?? []) as SessionQuestion[]) if (isOpen(q) && q.step !== "environment") q.closed = "cancelled";
  });
}

/** Step 2. Read what was given, then work out what it says; the session is named after the document. */
/**
 * NO DOCUMENT, ONLY A SENTENCE ("In-Principle Approval on an RFQ"). A tester who knows the product does not need
 * the document to start: they write down what they know and ask about the rest. The platform does the same — from
 * its feature notes (prompts/knowledge/) and the titles of the test cases the team already wrote about it, it writes
 * the working note it will test from, and says so on screen. When it knows too little it says that instead.
 */
const BRIEF_MAX = 500;
export async function workingNote(brief: string): Promise<string> {
  const notes = knowledgeFor(brief);
  const about = notes.filter((k) => !k.always);
  const words = new Set(brief.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w.length > 3));
  const score = (x: string) => { let n = 0; const low = x.toLowerCase(); for (const w of words) if (low.includes(w.slice(0, 6))) n++; return n; };
  const fromSheets = sheetCases().filter((c) => !/^(gen-|session-|merge-)/.test(c.sheet)).map((c) => ({ c, n: score(`${c.sheet} ${c.module} ${c.title}`) })).filter((x) => x.n >= Math.min(2, words.size)).sort((a, b) => b.n - a.n).slice(0, 60).map((x) => `${x.c.module}: ${x.c.title}`);
  const fromCatalog = existingFor(brief, 30).map((x) => x.title);
  const titles = [...new Set([...fromSheets, ...fromCatalog])].slice(0, 80);
  if (!about.length && titles.length < 6) throw new Error(`I don't know enough about “${cut(brief, 60)}” to test it from a sentence. Give me its document, or tell me in a few lines what it should do.`);
  const raw = await chat([
    { role: "system", content: `You are a senior tester at Procol. A colleague asked you to test something in one sentence and gave no document. Write the short working note you would test from, using ONLY what is given below: how Procol works, the team's notes on this feature, and the titles of test cases the team already wrote. Plain words, the words on Procol's screens, no ids or setting keys.
Format (Markdown):
# <the feature's name>
## Goal
two sentences
## Users
- who does what
## Behaviour
numbered statements, each something a person can see on a screen; in the order the work happens; 4 to 12 of them.
The FIRST statements are THE ASK itself, step by step, start to end (e.g. create → fill → submit → release), with the
values the ask gives (names, counts) — that path is what is being tested. After it, add a check ONLY when the ask or
the team's notes state that Procol behaves that way. A rule you only guess from a test-case title ("leaving without
saving leaves nothing behind", "refuses a negative price", "the tax line shows a value") is NOT a behaviour: put it
under Not sure as a question. Never state an expected result the material above does not give.
## Not sure
- what you would have to ask (limits, messages, who is allowed, the guessed rules above) — never invent these` },
    { role: "user", content: `THE ASK: ${brief}\n\nWHAT THE TEAM KNOWS\n${knowledgeText(notes)}${titles.length ? `\n\nTEST CASES THE TEAM ALREADY HAS ABOUT IT (titles)\n${titles.map((x) => `- ${x}`).join("\n")}` : ""}` },
  ], { tier: "reason", temperature: 0.2, maxTokens: 3000 }).catch(() => "");
  if (!/^#\s+\S/m.test(raw) || raw.length < 300) throw new Error("I could not put together what I know about this just now. Try again, or give me the document.");
  return raw.trim();
}

/** Step 2. Read what was given (a document, or a sentence), work out what it says, then ask what a tester would ask. */
export async function runRead(s: Session, body0: IntakeInput, say: Say): Promise<void> {
  let body = body0;
  let brief = "";
  const typed = String(body0.prd?.text ?? "").trim();
  if (!body0.prd?.data && typed && typed.length <= BRIEF_MAX && !/\n\s*\n[\s\S]*\n\s*\n/.test(typed)) {
    brief = typed.replace(/\s+/g, " ");
    say({ type: "phase", phase: "read", text: "Putting together what I know about it" });
    body = { ...body0, prd: { text: await workingNote(brief) } };
  }
  // a typed prompt is one journey: the quick check's one-browser-per-flow try-out is skipped for it (runAuto)
  updateSession(s, (f) => { f.guide = { ...((f.guide as any) ?? {}), fromPrompt: !!brief }; });
  say({ type: "phase", phase: "read", text: brief ? "Finding the flows and the rules" : "Reading the document" });
  const problems: string[] = [];
  const r = await runIntake(s, body, (e: any) => {
    if (e.type === "parsed" && e.ok === false) problems.push(e.what === "notion" ? "I can't open Notion links. Paste the page's text instead." : e.what === "prd" ? cut(sentence(soften(e.line)), 200) : e.what === "figma" ? "I could not open the Figma link." : "I could not read your sheet.");
    else if (e.type === "parsed" && e.what === "sheet") say({ type: "note", text: "Got your own test cases too." });
  });
  const text = r.prdText || prdTextOf(s);
  if (!text.trim()) throw new Error(problems[0] ?? "I found no text to read. Drop a PDF, Word or text file, or paste the text.");
  resetAfterReading(s);
  say({ type: "phase", phase: "read", text: "Finding the flows and the rules" });
  let failed = "";
  // LIVE WORDS WHILE IT READS (16 Dec): the reading takes a minute or two; say what is being looked at, every few seconds
  const words = text.split(/\s+/).filter(Boolean).length;
  const company = s.env?.companyName ?? "the company";
  const settingsRead = (s.env as any)?.snapshot?.settings?.count ?? (s.env as any)?.snapshot?.settings?.total;
  const beats = [
    brief ? `Reading the ${words.toLocaleString("en-IN")}-word brief I wrote from your prompt` : `Reading all ${words.toLocaleString("en-IN")} words of the document`,
    "Picking out each flow: what a person does, step by step",
    "Picking out the rules: limits, refusals, and who may do what",
    `Comparing it with ${company}'s own settings${settingsRead ? ` (${settingsRead} read)` : ""}`,
    "Grouping the flows the way a person meets them",
    "Almost there: a full document takes about two minutes",
  ];
  const t0 = Date.now();
  let beat = 0;
  say({ type: "doing", text: beats[0] });
  const timer = setInterval(() => { beat = Math.min(beat + 1, beats.length - 1); const secs = Math.round((Date.now() - t0) / 1000); say({ type: "doing", text: `${beats[beat]} · ${secs}s` }); }, 12_000);
  const readOnce = () => runUnderstanding(s, text, r.figmaLabels.length ? r.figmaLabels : figmaLabelsOf(s), (e: any) => {
    if (e.type === "error") failed = String(e.why ?? "");
    else if (e.type === "line" && /^Part \d+ of \d+/.test(e.line)) say({ type: "phase", phase: "read", text: `Reading the document (${String(e.line).match(/^Part \d+ of \d+/)![0].toLowerCase()})` });
    else if (e.type === "line" && /^Grounding/.test(e.line)) say({ type: "phase", phase: "read", text: "Checking it against the company's settings" });
  }, { askOpen: false, ...(brief ? { onlyAsk: brief } : {}) });
  try {
    await readOnce();
    // one quiet second try before ever showing a failure (the model can time out once on a long document)
    if (failed || !cardOf(loadSession(s.id) ?? s)?.flows?.length) { failed = ""; say({ type: "doing", text: "The first reading came back thin — reading it once more" }); await readOnce(); }
  } finally { clearInterval(timer); }
  { const c0 = cardOf(loadSession(s.id) ?? s); if (c0?.flows?.length) say({ type: "note", text: `Found ${c0.flows.length} flow${c0.flows.length === 1 ? "" : "s"} and ${c0.rules?.length ?? 0} rule${(c0.rules?.length ?? 0) === 1 ? "" : "s"} in ${Math.round((Date.now() - t0) / 1000)}s.` }); }
  if (failed) throw new Error(/no usable answer|could not be read/i.test(failed) ? "I could not read this document just now. Try again in a minute." : cut(sentence(soften(failed)), 220));
  const card = cardOf(loadSession(s.id) ?? s);
  if (!card?.flows?.length) throw new Error("I read the document but found no flow in it to test. Give a document that says what a person does, step by step.");
  updateSession(s, (f) => { if (/^(Untitled session|Session \d{4}-)/.test(f.name)) f.name = cut(card.title, 80); if (brief) f.intake = { ...(f.intake ?? {}), brief }; });
  for (const p of problems) say({ type: "note", text: p });
  // what a tester would ask before starting (session/interview.ts); the answers shape the plan and the test cases
  say({ type: "phase", phase: "read", text: "Thinking about what to ask you" });
  say({ type: "doing", text: "Looking for what the document leaves open, so I ask only what matters" });
  await runInterview(s).catch(() => 0);
}

/** After an answer in the tester's own words: think once more, and maybe ask a little more. */
export async function runMore(s: Session): Promise<number> {
  return followUp(s).catch(() => 0);
}

/** An answered question becomes a rule the cases are written from — at once, without rewriting the plan. */
function foldAnswers(s: Session): number {
  let n = 0;
  updateSession(s, (f) => {
    const c = cardOf(f); if (!c) return;
    const g = (f.guide ?? {}) as { folded?: string[] };
    const folded = new Set(g.folded ?? []);
    const KIND: Record<string, any> = { permission: "permission", limit: "limit", state: "state", setting: "setting", data: "validation" };
    for (const q of c.questions) {
      if (!q.answer || folded.has(q.id)) continue;
      c.rules.push({ id: `R${c.rules.length + 1}`, text: `${q.text.replace(/\?$/, "")}: ${q.answer}`, kind: KIND[q.kind] ?? "other", source: `the tester's answer to “${cut(q.text, 80)}”` });
      folded.add(q.id); n++;
    }
    f.guide = { ...g, folded: [...folded] };
  });
  return n;
}

/** The tester's own sheet, given with the document, joins the written cases (a twin is not added twice). */
function mergeOwnSheet(s: Session): number {
  const own = (loadSession(s.id)?.intake as any)?.sheet?.id as string | undefined;
  if (!own) return 0;
  const have = sheetCases(genSheet(s));
  let n = have.length; const added: SheetCase[] = [];
  for (const c of sheetCases(own)) {
    if (have.some((h) => sameTitle(h.title, c.title)) || added.some((h) => sameTitle(h.title, c.title))) continue;
    n++;
    added.push({ ...c, id: `GEN-${String(n).padStart(3, "0")}`, sheet: genSheet(s), scenario: `uploaded — ${c.id}`, reference: `uploaded by the user as ${c.id}`, why: c.why || "Written by the tester.", source: `uploaded ${c.id}` });
  }
  if (added.length) addSheetCases(added.map(({ sheet: _sheet, ...r }) => r), genSheet(s));
  return added.length;
}

/** what the runner said, word for word, kept beside the session: the plain lines above are tuned against it */
function trail(s: Session, line: string): void {
  try { const dir = join(SESSIONS_DIR, `${s.id}-files`); mkdirSync(dir, { recursive: true }); appendFileSync(join(dir, "runner-lines.log"), `${new Date().toISOString().slice(11, 19)} ${line.replace(/\s+/g, " ").slice(0, 400)}\n`); } catch { /* a trail only */ }
}

/**
 * A CASE'S RUN ASKS THE TESTER (the sheet has a required cell it could not fill; no event fits; a part it cannot do
 * yet). The run waits two minutes for the answer, then goes on without it. The guide shows it like any other
 * question; the answer goes back to the waiting run (answerRunner). Its id carries the run and the question's number.
 */
const RUN_ASK_MS = 120_000;
function runnerAsk(ask: Record<string, unknown>, step: "sanity" | "run", say: Say): void {
  const qid = `run~${String(ask.runId ?? "")}~${Number(ask.n) || 0}`;
  if (ask.answered) { say({ type: "closed", qid, how: "answered" }); return; }
  // the browser of a guide's run is not on the tester's screen, so "I'll do it myself in the browser" is not offered
  const options = (Array.isArray(ask.options) ? ask.options : []).map((o: any) => ({ value: String(o?.id ?? ""), label: soften(String(o?.label ?? "")), means: "" })).filter((o) => o.value && o.label && o.value !== "self");
  // the run's own notes for the engineer (the row it read, the page's address) are not part of the question
  const tidy = (x: string) => /^Type the steps and any login/i.test(x.trim()) ? "Type the steps for me, or skip it." : soften(x.replace(/\s*\(row [^)]*\)/gi, "").replace(/\s*\(tried [^)]*\)/gi, "").replace(/\b(Step \d+ of \d+) \([a-z_ ]+\)/i, "$1").replace(/\s+within \d+ ?s\b/gi, "").replace(/\s*I'?m keeping this browser on that screen\.?/gi, "").replace(/,? or do it yourself in the browser/gi, "").replace(/\s*I'?m on \/\S+\.?/gi, "").replace(/https?:\/\/\S+/g, "the page").replace(/\s*\(?\/[\w-]+(?:\/[\w-]+)+(?:\?\S*)?\)?/g, ""));
  say({ type: "ask", question: { qid, step, source: "runner", kind: "text", text: tidy(String(ask.question ?? "")), why: tidy(String(ask.detail ?? "")), options, suggested: "", blocking: true, deadlineAt: new Date(Date.now() + waitMs(RUN_ASK_MS)).toISOString(), ifNoAnswer: "" } satisfies PlainQuestion });
}
/** The tester's answer to a run's question: an option's id when one was pressed, else what was typed. */
export function answerRunner(qid: string, answer: string | undefined, isOption: boolean): boolean {
  const m = qid.match(/^run~(.+)~(\d+)$/);
  const text = String(answer ?? "").trim();
  if (!m || !text) return false;
  return writeExploreAnswer(m[1], Number(m[2]), isOption ? { option: text, text: "" } : { option: null, text });
}

const skipping = new Set<string>();
const stopping = new Set<string>();
/** Stop what the browser is doing for this session. `skip` during the quick check means: go on to writing the cases. */
export function stopNow(s: Session, skip: boolean): boolean {
  (skip ? skipping : stopping).add(s.id);
  if (!skip) stopBriefs(s.id);
  const id = activeSheetRun();
  return id ? stopSheetRun(id) : false;
}

/** What went wrong, for the screen: the step's own plain sentence, or the runner's said simply. */
export function plainError(e: unknown): string {
  const m = String((e as Error)?.message ?? e ?? "");
  if (/already going|already busy/i.test(m)) return "Another run is using the browser right now. Try again when it is done.";
  if (/ENETUNREACH|ENOTFOUND|ECONNRE|getaddrinfo|ETIMEDOUT|fetch failed/i.test(m)) return "The connection to the test site dropped. Check the VPN and try again.";
  return cut(sentence(soften(m)), 240) || "Something stopped this step. Try again.";
}

/**
 * Step 3 → 5, one press of "Start": the flows the tester kept are tried once each (the quick check), then the
 * test cases are written from them — saying, in plain lines, which flow is being tried and which kind of
 * case is being written from what.
 */
export async function runAuto(s: Session, b: { flowIds?: string[]; depth?: Depth; skipCheck?: boolean }, say: Say): Promise<void> {
  const depth: Depth = (["quick", "standard", "deep"] as const).includes(b.depth as Depth) ? (b.depth as Depth) : "standard";
  skipping.delete(s.id); stopping.delete(s.id);
  updateSession(s, (f) => { f.guide = { ...(f.guide ?? {}), depth }; });
  // the flows the tester kept
  const card0 = cardOf(loadSession(s.id) ?? s);
  if (!card0?.flows?.length) throw new Error("Give me the document first.");
  const want = new Set((b.flowIds?.length ? b.flowIds : card0.flows.filter((f) => !f.skip).map((f) => f.id)).map(String));
  if (!want.size) throw new Error("Tick at least one flow to test.");
  const flowsQ = questionsOf(s).find((q) => q.source === "flows" && isOpen(q));
  if (flowsQ) answerOnScreen(s, flowsQ.qid, [...want].join(","));
  // a fresh start: the ticks decide what is in, and "could not be proved" is said again only by this run's own check
  updateSession(s, (f) => { const c = cardOf(f); if (c) for (const fl of c.flows) { fl.skip = !want.has(fl.id); delete fl.unproven; } });
  // the questions about the document that were left unanswered are closed here: the work starts, and they are not asked again
  for (const q of questionsOf(s).filter((x) => x.source === "prd" && isOpen(x))) answerOnScreen(s, q.qid, undefined, true);
  const settled = settleInterview(s, (qid) => { answerOnScreen(s, qid, undefined, true); });
  if (settled) say({ type: "note", text: `I went with my own suggestion for ${settled === 1 ? "the question" : `the ${settled} questions`} you left.` });
  const folded = foldAnswers(s);
  if (folded) say({ type: "note", text: `Using your ${folded === 1 ? "answer" : `${folded} answers`} in the test cases.` });
  const card = cardOf(loadSession(s.id) ?? s)!;
  const kept = card.flows.filter((f) => !f.skip);
  const canRun = (loadSession(s.id) ?? s).env?.kind === "uat";

  // a run that was cut short (a restart) may have left a setting switched: put it back before anything runs
  if (canRun) await restorePendingSettings().catch(() => undefined);
  // ── the quick check ──
  // A TYPED PROMPT SKIPS IT (17 Dec 2026, KFIN PO demo: "make a PO … submit … release" became 4 flows, each tried in a
  // browser of its own — sign-in and click-planning four times before a single test case). The Run step does the
  // journey end to end; the try-out stays for documents, where flows are separate.
  // With the agent running the cases it is skipped too: each case is then run step by step, live, in Run
  // (16 Dec — the quick check tried every flow in a browser first and took minutes per flow). SPINE_QUICK_CHECK=on keeps it.
  const fromPrompt = !!((loadSession(s.id) ?? s).guide as any)?.fromPrompt;
  const skipCheck = b.skipCheck ?? (fromPrompt || (agentEngine().ok && process.env.SPINE_QUICK_CHECK !== "on"));
  if (skipCheck && !b.skipCheck && canRun) say({ type: "note", text: fromPrompt ? "Your prompt is one journey, so I skip trying each part on its own and go straight to the test cases. The run does it end to end." : "Going straight to the test cases — each one is run step by step, live, in the Run step." });
  if (!skipCheck && canRun) {
    say({ type: "phase", phase: "check", text: `Trying ${kept.length === 1 ? "the flow" : `each of the ${kept.length} flows`} once` });
    let failed = "";
    await runSanity(s, [...want], (e: any) => {
      if (e.type === "flow-start") say({ type: "flow-start", id: e.id, name: soften(card.flows.find((f) => f.id === e.id)?.name ?? e.name), index: e.index, total: e.total });
      else if (e.type === "flow-done") { const v = e.flow.verdict; say({ type: "flow-done", id: e.flow.id, result: flowResult(v, e.flow.why), why: flowWhy(e.flow) }); }
      else if (e.type === "frame") say(e);
      else if (e.type === "tester") runnerAsk(e.ask, "sanity", say);
      else if (e.type === "block") { trail(s, e.say); say({ type: "note", text: plainBlock(e) }); }
      else if (e.type === "line") { trail(s, e.line); const t = plainLine(e.line); if (t) say({ type: "doing", text: t }); }
      else if (e.type === "error") failed = String(e.why ?? "");
    }, { askPerFlow: false, quick: true });
    const skipped = skipping.delete(s.id);
    if (stopping.delete(s.id)) throw new Error("Stopped. Press Start when you want to go on.");
    const res = (loadSession(s.id)?.sanity ?? null) as unknown as SanityResult | null;
    if (failed && !skipped) throw new Error(/no QA test vendor/i.test(failed) ? "Stopped: this company has no test vendor. Add one, then start again." : cut(sentence(soften(failed)), 220));
    if (skipped) say({ type: "note", text: "Skipped the rest of the quick check." });
    else if (res) {
      const through = (f: { verdict: string; why: string }) => ["works", "partly"].includes(flowResult(f.verdict, f.why));
      const total = res.flows.length; const works = res.flows.filter(through).length;
      if (works < total) {
        const bad = res.flows.filter((f) => !through(f));
        const a = await askAndWait(s, {
          step: "sanity", source: "sanity", kind: "one",
          text: works === 0 ? (total === 1 ? "The flow did not go through from start to end. Should I still write its test cases?" : `None of the ${total} flows went through from start to end. Should I still write the test cases?`) : `${bad.length} of the ${total} flows did not go through. Should I write test cases for ${bad.length === 1 ? "it" : "them"} too?`,
          why: works === 0 ? "The test cases would rest on flows I could not finish myself." : `Not through: ${bad.map((f) => `“${f.name}”`).join(", ")}.`,
          options: works === 0
            ? [{ value: "all", label: "Yes, write them", means: "They are written from the document; some may not run yet." }, { value: "stop", label: "No, stop here", means: "Nothing is written. Fix what stopped the flows and start again." }]
            : [{ value: "all", label: "Yes, for every flow", means: "A flow that is broken is worth test cases too." }, { value: "working", label: "Only for the flows that work", means: `No test cases for the other ${bad.length === 1 ? "one" : bad.length}.` }],
          suggested: "all",
        }, 5 * 60_000);
        const pick = a.answer === null ? "stop" : /^(stop|no)/i.test(a.answer) ? "stop" : /^(working|only)/i.test(a.answer) ? "working" : "all";
        if (pick === "stop") throw new Error("Stopped after the quick check. Nothing was written.");
        updateSession(s, (f) => { const c = cardOf(f); if (!c) return; for (const fl of c.flows) { const r = res.flows.find((x) => x.id === fl.id); if (!r || through(r)) continue; if (pick === "working") fl.skip = true; else fl.unproven = true; } });
      }
    }
    acceptSanity(s);
  } else if (!canRun) {
    say({ type: "note", text: "I can only try flows on Procol's UAT, so I go straight to writing the test cases." });
    acceptSanity(s);
  } else acceptSanity(s);

  // ── the test cases ──
  const cardNow = cardOf(loadSession(s.id) ?? s)!;
  const writeFor = cardNow.flows.filter((f) => !f.skip);
  if (!writeFor.length) throw new Error("No flow is left to write test cases for.");
  const old = sheetCases(genSheet(s)).map((c) => c.id);
  if (old.length) removeSheetCases(genSheet(s), old);
  // the rules of a feature whose every flow was left out are out of scope too (generation.ts leaves them out)
  const liveFeatures = new Set(writeFor.map((f) => f.feature));
  const outFeatures = new Set(cardNow.flows.filter((f) => f.skip && !liveFeatures.has(f.feature)).map((f) => f.feature));
  const rulesInScope = cardNow.rules.filter((r) => !r.feature || !outFeatures.has(r.feature)).length;
  say({ type: "phase", phase: "write", text: `Writing test cases for ${writeFor.length === 1 ? `“${soften(writeFor[0].name)}”` : `${writeFor.length} flows`}`, flows: writeFor.map((f) => soften(f.name)), rules: rulesInScope });
  let failed = "";
  const noConfirm = new Map<string, SessionQuestion>();
  await runGeneration(s, DEPTH_KINDS[depth], depth, (e: any) => {
    if (e.type === "section-start" && e.kind === "module") { if (e.planned) say({ type: "section-start", kind: "module", label: e.label ?? e.basis, how: e.how ?? "", planned: e.planned }); }
    else if (e.type === "section-start") { const k = KIND_PLAIN[e.kind] ?? { label: e.kind, how: "" }; if (e.planned) say({ type: "section-start", kind: e.kind, label: k.label, how: /^Rule coverage/i.test(e.basis ?? "") ? "one for each rule of the document no test case covered yet" : /^Known behaviour/i.test(e.basis ?? "") ? "what the team has seen go wrong in this part of Procol" : /^Side effects/i.test(e.basis ?? "") ? "what this also changes in other parts of Procol, learned from bugs found before" : k.how, planned: e.planned }); }
    else if (e.type === "case") { const { feature, ...c } = plainCase({ ...e.row, sheet: genSheet(s), status: "" } as SheetCase, cardNow, noConfirm); say({ type: "case", case: c, module: feature.startsWith("__mod:") ? feature.slice(6).replace(/^\d+\.\s*/, "") : feature === "__answers" ? "From your answers" : feature === "__known" ? "What has gone wrong before" : feature === "__side" ? "What else this can change" : plain(cardNow.features.find((f) => f.id === feature)?.name ?? "Other checks") }); }
    else if (e.type === "section-done") { if (e.count) say({ type: "section-done", kind: e.kind, count: e.count }); }
    else if (e.type === "error") failed = String(e.why ?? "");
    else if (e.type === "line" && /Waiting for the model/.test(e.line)) say({ type: "doing", text: "Waiting my turn to think" });
    else if (e.type === "line" && String(e.line).startsWith("» ")) say({ type: "doing", text: String(e.line).slice(2) });
  });
  if (failed) throw new Error(cut(sentence(soften(failed)), 220));
  const total = sheetCases(genSheet(s)).length;
  if (!total) throw new Error("No test case came back this time. Press Start again.");
  const mine = mergeOwnSheet(s);
  if (mine) say({ type: "note", text: `Added ${mine} of your own test cases.` });
  updateSession(s, (f) => { const r = (f.review as any) ?? {}; f.review = { ...r, dirty: true }; });
}

/** Step 6. The cases as they stand are frozen (once, or again after an edit) and run. */
export async function runGo(s: Session, b: { scope?: string; brief?: boolean; from?: string }, say: Say): Promise<void> {
  // "ask before each case" (session/caseBrief.ts): on when the run is started with brief, and stays on for the session;
  // from: the case to carry on from (the sheet's own id, DM_005) after a stop
  if (typeof b?.brief === "boolean" || b?.from) updateSession(s, (f) => { f.guide = { ...((f.guide as any) ?? {}), ...(typeof b?.brief === "boolean" ? { briefEachCase: b.brief } : {}), briefFrom: b?.from ? String(b.from) : undefined }; });
  const fresh = loadSession(s.id) ?? s;
  if (!sheetCases(genSheet(fresh)).length) throw new Error("There are no test cases to run yet.");
  if (fresh.env?.kind !== "uat") throw new Error("I can only run test cases on Procol's UAT. Pick a UAT company at the top to run these.");
  if (!(fresh.review as any)?.sheetId || (fresh.review as any)?.dirty) {
    approve(s);
    // a new version of the cases starts its own runs: the earlier version's runs are kept apart, so a case that
    // has not run yet never shows the verdict an older case with the same number got
    updateSession(s, (f) => {
      const r = (f.review as any) ?? {}; f.review = { ...r, dirty: false };
      const e = (f.execution as any) ?? {};
      if (e.runIds?.length) f.execution = { ...e, earlierRunIds: [...(e.earlierRunIds ?? []), ...e.runIds], runIds: [] };
    });
  }
  await restorePendingSettings().catch(() => undefined);
  say({ type: "phase", phase: "run", text: "Starting the run" });
  await drive(s, say, (emit) => runExecution(s, b.scope === "p0p1" ? "p0p1" : "all", undefined, false, emit));
}

/** The tester answered a question after the run ended: the test cases that waited for it run now. */
export async function runResume(s: Session, _b: unknown, say: Say): Promise<void> {
  await restorePendingSettings().catch(() => undefined);
  say({ type: "phase", phase: "run", text: "Running the ones that waited for your answer" });
  await drive(s, say, (emit) => resumeWaiting(loadSession(s.id) ?? s, emit));
}

/** Every test case that failed in the last run is run once more, each on a fresh event. */
export async function runRecheck(s: Session, b: { caseId?: string; notPassed?: boolean; everything?: boolean }, say: Say): Promise<void> {
  const rep = report(loadSession(s.id) ?? s);
  // notPassed (22 Dec, the healing loop): every case whose latest result is not a Pass — failed, could not check, partly
  // checked, not run — so a fix can be proven on the very cases it was made for; else only the failures, as before
  // …but not the ones Argus's triage placed as a Procol bug or a test set-up matter: spine cannot change those, so a
  // rerun only repeats the result (b.everything runs them too)
  const stoppedElsewhere = (v: { id: string; runId: string }) => { const d = diagnosisFor(v.runId, v.id); return !!d && (d.bucket === "procol" || d.bucket === "setup"); };
  const pool = Object.values(rep.latest).filter((v) => (b.notPassed ? v.status !== "Pass" : v.status === "Fail"));
  const left = b.notPassed && !b.everything ? pool.filter(stoppedElsewhere) : [];
  const ids = b.caseId ? [b.caseId] : pool.filter((v) => !left.includes(v)).map((v) => v.id);
  if (!ids.length) throw new Error(b.notPassed ? (left.length ? `The ${left.length} test cases that did not pass are stopped by a Procol bug or by test set-up, so running them again would not change the result.` : "Every test case that ran has passed, so there is nothing to run again.") : "Nothing failed, so there is nothing to check again.");
  say({ type: "phase", phase: "run", text: ids.length === 1 ? "Checking it again on a fresh event" : b.notPassed ? `Running the ${ids.length} test cases that did not pass again${left.length ? ` (${left.length} left out: a Procol bug or test set-up stops them)` : ""}` : `Checking ${ids.length} failures again, each on a fresh event` });
  if (left.length) say({ type: "note", text: `${left.length} test case(s) are not run again: Argus found a Procol bug or a test set-up matter stops them — see Argus for each.` });
  let i = 0;
  for (const id of ids) {
    i++;
    await drive(s, say, (emit) => rerunCase(s, id, emit), { index: i, total: ids.length });
  }
}

/** "The same thing is stopping case after case", in the guide's voice. */
function plainBlock(e: { cause: string; say: string; waiting?: number }): string {
  const t = String(e.say ?? "");
  if (e.cause === "model") {
    if (/answering again/i.test(t)) return /running the (\d+)/.test(t) ? `I can think again — running the ${t.match(/running the (\d+)/)![1]} that waited.` : "I can think again.";
    if (/Trying again in (\d+) minute/i.test(t)) return `${e.waiting ?? "Some"} test cases are waiting for my model. I try again in ${t.match(/Trying again in (\d+) minute/i)![1]} min.`;
    return "My model stopped answering. I keep running the test cases I already know the steps for; the others wait and run when it is back.";
  }
  if (/is back/i.test(t)) return "The test site is back. Carrying on.";
  if (/did not come back/i.test(t)) return "The test site did not come back, so I stopped the run here. Check the VPN and run again.";
  return /Trying again in (\d+) minute/i.test(t) ? `I can't reach the test site (is the VPN on?). I'm waiting — nothing is being marked. I try again in ${t.match(/Trying again in (\d+) minute/i)![1]} min.` : "I can't reach the test site (is the VPN on?). I'm waiting.";
}

/** A run of the sheet runner, said in plain words. */
async function drive(s: Session, say: Say, start: (emit: (e: any) => void) => Promise<unknown>, pos?: { index: number; total: number }): Promise<void> {
  let failed = "";
  await start((e: any) => {
    if (e.type === "case-start") say({ type: "case-start", id: e.id, title: caseTitle(e.title), index: pos?.index ?? e.index, total: pos?.total ?? e.total });
    else if (e.type === "case-done") { const r = e.result; say({ type: "case-done", id: r.id, title: caseTitle(r.title), status: STATUS[r.status] ?? r.status, why: plainWhy(r.status, r.why), bug: r.bug ? soften(r.bug.title) : "", ...(r.planRunId ? { run: r.planRunId } : {}), ...(r.agent ? { agent: r.agent } : {}) }); }
    else if (e.type === "frame") say(e);
    // Watch live: the case's browser steps, each step's end, and the control each action lands on (no file paths)
    else if (e.type === "plan") say({ type: "plan", id: e.id, run: e.run, steps: e.steps });
    else if (e.type === "step") say({ type: "step", id: e.id, n: e.n, total: e.total, outcome: e.outcome, ...(e.read ? { read: e.read } : {}) });
    else if (e.type === "spot" && e.spot) say({ type: "spot", step: Number(e.spot.step) || 0, action: String(e.spot.action ?? ""), target: String(e.spot.target ?? "").slice(0, 120) });
    else if (e.type === "tester") runnerAsk(e.ask, "run", say);
    // the same thing is stopping case after case: said once, as a note that stays
    else if (e.type === "block") { trail(s, e.say); say({ type: "note", text: plainBlock(e) }); }
    // a case set aside with a question: the question itself reaches the page through the session's questions
    else if (e.type === "ask") trail(s, `asked: ${e.ask?.text}`);
    else if (e.type === "answered") say({ type: "note", text: soften(String(e.did ?? "")) });
    else if (e.type === "waiting") say({ type: "phase", phase: "run", text: `Waiting for your answer on ${e.cases === 1 ? "1 test case" : `${e.cases} test cases`}` });
    else if (e.type === "line") { trail(s, e.line); const t = plainLine(e.line); if (t) say({ type: "doing", text: t }); else if (/left out this time|Running all|Settings will be switched/.test(e.line)) say({ type: "note", text: soften(e.line) }); }
    else if (e.type === "queued") say({ type: "note", text: soften(String(e.note ?? "")) });
    else if (e.type === "error") failed = String(e.why ?? "");
  });
  if (failed) throw new Error(/already going/i.test(failed) ? "Another run is using the browser right now. Try again when it is done." : cut(sentence(soften(failed)), 220));
}
