/**
 * TEST CASES FROM A PRD (Aanya, 10 Nov: "provide our chatbot the PRD … the agent makes testcases out of
 * the prd which covers all positive negative boundary regression cases, and gives user the option to run
 * all cases, or happy flow or selected cases").
 *
 * A product requirements document — PDF, Word, Markdown or pasted text — is read into its rules
 * (R1, R2 …: a rule, a field with its limits, a role, a message), its own test data and its own numbered
 * cases (AMD_001 …), then the same scenario-then-cases writer the runs use (runCases.ts) writes the cases
 * from those rules. Every case names the rules it ASSERTS in sourceStep ("PRD R3, R4 · §6.4 Closed documents")
 * and the PRD case / section it realises in prdRef, so the page can say which rules are covered and how.
 *
 * Since 2 Dec (the a client duplicate-amendment sheet) the set is held to the team's compact standard, checked in
 * code (src/prd/caseText.ts), not only asked for: whole text (no cell cut mid-word, no "[object Object]", steps
 * numbered once), Bug-confirm only for a tracked defect or the PRD's known behaviour, coverage labels from the
 * mapped cases' types with process rules as "Precondition / N/A", the PRD's own data over placeholders, the
 * change's scope only, every PRD case id realised (a gap pass writes the missing ones), contiguous ids, and open
 * questions without repeats.
 *
 * Since 11 Dec (the a client document-match sheet, Aanya's refinement rules) each case is EXECUTABLE and TRACEABLE:
 * at most ~3 related checks (a bundle is split, so one failure points to one cause), ONE side per case (vendor
 * portal or buyer — separate logins, separate copies), a PRD reference on every case (also in the QA Comment), the
 * PRD's own fixtures (a placeholder only where the PRD leaves the value open), steps needing developer tooling kept
 * but titled "[needs dev harness]" with what is needed, a documented known behaviour tagged [known-behaviour]
 * (never Bug-confirm), the edge cases kept, and coverage labelled "positive only" / "has a negative/boundary".
 *
 * The cases are kept as a run-cases set under the key prd-<id> (data/run-cases), so the Test cases tab
 * runs, reviews, edits and exports them exactly as it does a run's; the PRD itself (its rules, coverage)
 * is kept in data/prd/<id>.json.
 *
 *   GET    /api/prd            the PRDs read so far
 *   GET    /api/prd?id=…       one PRD with its cases as they stand
 *   POST   /api/prd            { name, fileName?, fileBase64?, text?, companyId?, company? } → read + write cases
 *   POST   /api/prd            { id, again: true } → write the cases again (cases already run keep their result)
 *   POST   /api/prd            { id, reread: true, fileName, fileBase64 } → read the file again (rules too), then write
 *   DELETE /api/prd?id=…       forget it
 *
 * Reading files needs no package: a PDF's text comes from the Mac's own PDFKit (osascript), a Word file's
 * from textutil (as HTML, so tables keep their rows). Procol's backend code is not a source (Aanya, 2 Nov).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { RouteHandler } from "./index.js";
import { chat } from "../ai/llm.js";
import { CATEGORIES, carryOver, loadSet, related, saveSet, tidyScenarios, type KeptCase, type RunCase } from "./runCases.js";
import { feedbackFor, judge, promptBlock, sayApplied, type Feedback } from "../learn/caseFeedback.js";
import {
  asserts,
  cellText,
  cleanSteps,
  contentWords,
  scopedDataRules,
  unconfirmedKnown,
  ACCEPTED_OUTCOME,
  compactSteps,
  coverageOf as coverRules,
  dedupeQuestions,
  formatIssues,
  htmlToText,
  isProcessRule,
  lineText,
  renumber,
  settleType,
  tagKnown,
  harnessNeed,
  HARNESS_TAG,
  knownRefs,
  sideName,
  COVERED_POS,
  isNegativeRule,
  collapseVariants,
  requirementCount,
  caseBudget,
  settlePriorities,
  settleRunnability,
  blockedOnReference,
  coverFromContent,
  variantParity,
  settleSorting,
  concreteExpected,
  isE2E,
  capVariants,
  unmask,
  rupee,
  dropInventedOrgs,
  twoAccounts,
  missingNotifications,
  priorityFloor,
  missingBuyerLiveView,
  missingTwoAccounts,
  assertNotifications,
} from "../prd/caseText.js";

/** tidyScenarios keeps at most PER_SCENARIO cases a scenario and TOTAL in all: whatever it would cut is logged (GEMSL 9). */
const PER_SCENARIO = 40;
const TOTAL = 200;
function logCuts(groups: Array<{ sc: any; cases: any[] }>, log: string[], where: string) {
  groups.forEach((g, k) => {
    if (g.cases.length > PER_SCENARIO) log.push(`CUT (${where}): scenario ${k + 1} "${clip(str(g.sc?.title), 60)}" had ${g.cases.length} cases; the last ${g.cases.length - PER_SCENARIO} were dropped`);
  });
  const all = groups.reduce((n, g) => n + Math.min(PER_SCENARIO, g.cases.length), 0);
  if (all > TOTAL) log.push(`CUT (${where}): ${all} cases written; the last ${all - TOTAL} were dropped`);
}

const here = dirname(fileURLToPath(import.meta.url));
const DATA = join(here, "..", "..", "data");
const PRD_DIR = join(DATA, "prd");
const KNOWN_BUGS = join(here, "..", "..", "config", "knownBugs.json");

/** The eval measures the writer's changes one at a time: PRD_EVAL_SKIP=priority,… leaves a later change out (scripts/prd-eval.ts). Unset in normal use. */
const skip = (k: string) => (process.env.PRD_EVAL_SKIP ?? "").split(",").map((x) => x.trim()).includes(k);

/** Whole text on one line — never cut (2 Dec). Prompt INPUTS may still be shortened with clip(). */
const str = (v: unknown) => lineText(v);
const clip = (v: unknown, max: number) => {
  const s = lineText(v);
  return s.length > max ? `${s.slice(0, max).replace(/\s+\S*$/, "")} …` : s;
};
const safeId = (s: unknown) => (typeof s === "string" && /^[\w.-]{3,80}$/.test(s) ? s : undefined);

export interface PrdRule {
  id: string;
  feature: string;
  text: string;
  /** rule | field | limit | role | message | flow | calculation | integrity | timing | surface | config | process */
  kind: string;
}
export interface PrdDoc {
  id: string;
  key: string;
  name: string;
  fileName?: string;
  companyId?: number | null;
  company?: string;
  createdAt: string;
  updatedAt: string;
  chars: number;
  module: string;
  summary: string;
  features: Array<{ title: string; rules: PrdRule[] }>;
  /** what the PRD flags as intended-but-surprising or a known defect */
  known?: string[];
  /** ambiguous, contradictory or unreachable items — listed, never turned into cases */
  openQuestions?: string[];
  /** the questions the PRD itself raised when it was read — a rewrite starts from these, not from the last run's
   *  (2 Dec: earlier runs' "which Blue Star PO?" kept the planner from planning the isolation case at all) */
  readQuestions?: string[];
  /** concrete test data the PRD gives (records, ids, states, line counts), one line each, as written */
  testData?: string[];
  /** the PRD's own numbered test cases (AMD_001 …), when it has them: every one must be realised by a case */
  prdCases?: Array<{ id: string; title: string }>;
  /** the PRD's words, kept so the cases can be written again */
  text: string;
  note?: string;
}

const readJson = (p: string): any => {
  try {
    return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : undefined;
  } catch {
    return undefined;
  }
};
const loadPrd = (id: string): PrdDoc | undefined => readJson(join(PRD_DIR, `${id}.json`));
function savePrd(p: PrdDoc): void {
  mkdirSync(PRD_DIR, { recursive: true });
  writeFileSync(join(PRD_DIR, `${p.id}.json`), JSON.stringify(p, null, 2));
}
function listPrds(): PrdDoc[] {
  if (!existsSync(PRD_DIR)) return [];
  return readdirSync(PRD_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => readJson(join(PRD_DIR, f)) as PrdDoc | undefined)
    .filter((p): p is PrdDoc => !!p?.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ── reading the file ────────────────────────────────────────────────────────

/**
 * The document's text: a PDF through PDFKit; a Word / RTF / ODT file through textutil AS HTML, so a table keeps
 * its rows ("| PO B | 4500005678 | 45 | Draft (version 2) |") — plain textutil text put every cell on its own line
 * and the a client §7 test-data table read as blank (2 Dec); HTML as it is; anything else as text.
 */
export function textOf(fileName: string, bytes: Buffer): string {
  const ext = (fileName.match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
  const tmp = join(tmpdir(), `spine-prd-${Date.now()}.${ext || "bin"}`);
  try {
    if (ext === "pdf") {
      writeFileSync(tmp, bytes);
      const js = 'ObjC.import("Quartz"); function run(a){ const d=$.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(a[0])); return d.isNil() ? "" : d.string.js; }';
      return execFileSync("osascript", ["-l", "JavaScript", "-e", js, tmp], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 60_000 });
    }
    if (["html", "htm"].includes(ext)) return htmlToText(bytes.toString("utf8"));
    if (["docx", "doc", "rtf", "odt", "rtfd"].includes(ext)) {
      writeFileSync(tmp, bytes);
      try {
        return htmlToText(execFileSync("textutil", ["-convert", "html", "-stdout", tmp], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 60_000 }));
      } catch {
        return execFileSync("textutil", ["-convert", "txt", "-stdout", tmp], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 60_000 });
      }
    }
    return bytes.toString("utf8");
  } finally {
    try {
      if (existsSync(tmp)) unlinkSync(tmp);
    } catch {
      /* a leftover temp file is nobody's problem */
    }
  }
}

/** Tidy for the model: no blank runs, no page furniture. Over ~60k characters the rest is left out, and said so. */
const MAX_PRD_CHARS = 60_000;
export function tidyText(raw: string): string {
  return raw
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\s*(page \d+( of \d+)?|\d+)\s*$/gim, "")
    // the PDF reader loses ₹ as ■ ("■1,000.00"): put it back before an amount (auction 17)
    .replace(/[■■](?=\s?\d)/g, "₹")
    .trim();
}

// ── the model ───────────────────────────────────────────────────────────────

const STRUCTURE_SYSTEM = [
  "You read a PRODUCT REQUIREMENTS DOCUMENT (sometimes a QA guide or tech doc) for Procol, a procure-to-pay platform (buyers run sourcing events, vendors bid, purchase orders, receipts, invoices and bills follow), and list every testable rule in it for a QA team. The document is the single source of truth: read all of it before answering. Tables come as rows: \"| cell | cell |\".",
  "A rule is one sentence a tester can prove or disprove: what a screen, record, export or API must show or do; a field and its limits; who may do it (role); a message (quote it exactly); an order of states and the terminal states; a calculation; timing windows; feature flags and rollback.",
  'kind: one of "rule", "field", "limit", "role", "message", "flow", "calculation", "integrity", "timing", "surface" (a value that must appear on detail / list / PDF / Excel / API), "config" (a flag, tenant scoping, rollback — product behaviour), "process" (HOW TO TEST, not what the product does: deployments, logins to prepare, which test data to use, the tester\'s Result / Remarks columns, developer-only queries and consoles). A process item is never a requirement to cover.',
  "Every TRIGGER or situation the document names for the change is its own rule — e.g. \"Clicking Amend PO again after a timeout, a double-click, or from a page that was not refreshed creates no second amendment\" is three rules (timeout / double-click on one page / stale page), including ones stated only in a summary table at the top.",
  "Keep the document's own words, numbers and section names; never add a rule the document does not state. One rule per sentence; split a sentence that holds two. 10-80 rules, grouped under the document's own sections (its headings, with their numbers when it has them, e.g. \"§6.4 Closed documents\").",
  "testData: EVERY concrete record the document gives for testing, copied exactly from its tables and text — one line each, with its use, id/number, record id, counts and current state (e.g. \"PO B (AMD_002, AMD_008): PO 4500005678, record 23049, 45 lines, Draft (version 2) — approve and Release first\"). Never say a table is blank when its rows have values.",
  'cases: the document\'s OWN numbered test cases when it has them (ids like AMD_001, TC-5, Case 3): [{"id":"AMD_001","title":"Normal amend"}]. Empty when it has none.',
  "known: things the document flags as intended-but-surprising, a known defect, or a limitation (e.g. under a \"Known behaviour\" heading) — each in one sentence with the root cause the document gives. questions: what the document leaves ambiguous, contradictory or unreachable — one sentence each, with the section, each asked once. Empty lists when there are none.",
  'Return JSON only: {"module":"<the Procol module>","summary":"<two sentences on what the PRD adds or changes>","features":[{"title":"<section as the PRD names it>","rules":[{"text":"","kind":"rule"}]}],"testData":[""],"cases":[{"id":"","title":""}],"known":[""],"questions":[""]}',
].join("\n");

const SCENARIO_SYSTEM = [
  "You plan TEST SCENARIOS for a QA team from a PRODUCT REQUIREMENTS DOCUMENT for Procol, a procure-to-pay platform. Its rules are numbered R1, R2 … under the document's sections. Optimise for PROVING behaviour, not confirming that an action happened.",
  'A test scenario is ONE thing to prove about a feature ("A stale page cannot amend the same PO version again"). Its test cases are written later, separately.',
  "STAY IN THE CHANGE'S SCOPE. Plan scenarios only for what this PRD adds or changes, plus AT MOST ONE compact regression scenario for \"other actions unchanged\". Never plan scenarios for other modules' features, other clients' own features, vendor sync, creating new test data in bulk, testing a developer's SQL query or its time-zone maths, or anything the PRD lists as out of scope / a separate fix — except a KNOWN item the PRD flags (one Bug-confirm scenario each, so it is tracked). Tenant / account isolation is ONE scenario on ONE other account.",
  "WHAT MUST BE PLANNED, when the PRD has it: every one of the PRD's own numbered cases (each realised by a scenario); every TRIGGER the PRD names as its own scenario (e.g. a timeout, a double-click / rapid repeated clicks on ONE page, two tabs racing, a stale page retried); the plain happy path; each blocked action and its exact message; the allowed-again paths (e.g. after a rejection, the latest version again); every status the PRD lists as eligible (one compact scenario that walks them as a table, not one scenario each); big-volume claims (e.g. a 45-line PO) with what must be true afterwards; the switch / flag OFF giving the old behaviour back (rollback) and one account without the switch unaffected; and the pass rule the PRD states for the data (e.g. a database rule) folded into the scenarios it judges.",
  'When the PRD says "A stays / B changes", plan ONE scenario that proves the contrast. Group scenarios by the PRD\'s own sections and its own case groups (e.g. "6.2 Vendor portal: upload from the PO"): 6-14 scenarios. A scenario may hold many small cases — its cases are split later, one side and at most ~3 checks each.',
  skip("e2e") ? "" : "END-TO-END: when the PRD describes a flow over several stages (e.g. RFP → RFQ → bids → auction → award → PO / sales document), plan ONE scenario titled \"End-to-end: <main path>\" for each main path it describes (each combination of its own variants, e.g. Forward Dutch, Forward Knockout, Reverse Dutch, Reverse Knockout) — from the first stage to the final document, with the PRD's worked numbers. These come on top of the 6-14 others.",
  skip("liveview") ? "" : "LIVE VIEW / MONITORING: every requirement on what the buyer watches live (the auction's live view, a monitoring screen) gets a BUYER-side scenario, even when vendor-side scenarios check the same thing.",
  skip("coverage") ? "" : "SCOPE RULES ARE CHECKED: a rule that says where the change applies (web only, not the mobile app), who it is for (a role, access) or what stays out of scope gets an explicit case that shows it — e.g. the mobile app still shows the old dropdown, a user without access cannot reach the screen. Never leave a scope rule out because it \"is out of scope\".",
  "KEEP THE EDGES the PRD implies: boundaries and exact compares (equal / one above / one below, 100 vs 100.00 vs 100.01), blank or missing values, concurrency and stale-result races (two quick saves, switching back and forth), deletion of a linked record, rollback / switch OFF, and the build or deployment gates the PRD names. Where the PRD accepts either of two outcomes, that is ONE scenario where both pass. A flag switched OFF then ON is ONE scenario on one pair of records.",
  "A scenario that a manual tester can only run with developer tooling (pausing processing mid-run, holding or replaying a backend response, forcing a service outage, reading network traffic or the database, changing configuration) is KEPT when it guards a real risk, with harness: \"<what a developer must provide>\"; plan it last.",
  "Respect the product's own constraints: never plan a scenario the PRD makes unreachable (a locked record cannot be edited → plan that the edit is BLOCKED, or leave it to the open questions). Never contradict another scenario.",
  'Each KNOWN BEHAVIOUR item the PRD flags ("not a bug") is confirmed by a case in the scenario it belongs to — the documented behaviour is the Pass, never a defect. Category "Regression" only for the one "unchanged elsewhere" scenario.',
  "PLAIN WORDS: a scenario title is a short everyday sentence a new tester understands at a glance (at most 12 words). covers: one plain sentence on the risk. rules: the ids of the PRD rules the scenario proves (never a process rule). prdRef: the PRD's own case ids it realises, else its section number (\"§6\").",
  `category: one of ${CATEGORIES.map((c) => `"${c}"`).join(", ")}.`,
  'Return JSON only: {"scenarios":[{"title":"","category":"","covers":"","module":"","feature":"<the PRD section>","rules":["R1","R2"],"prdRef":"AMD_001","harness":""}]}',
].join("\n");

/** The case-writing rules, shared by the first pass and the gap pass. */
const CASE_RULES = [
  "THE QUALITY BAR, non-negotiable:",
  "- PROVE, don't confirm. The expected result asserts a concrete observable CONSEQUENCE — the exact UI message in quotes, the version count, the state, the database rule the PRD gives — never \"the status changes\", \"the action succeeds\".",
  "- ONE CASE = ONE COMPONENT'S RELATED CHECKS. Combine the related checks of the SAME component (one dropdown, one field, one button, one screen section) into one case — at most 4, asserted together in one crisp expected result. Split only across components, across sides, or where one failing check would hide another (a later step cannot run). A flow over several components is several cases in run order, each continuing from the last (\"Same invoice.\").",
  "- ONE CASE PER CHECK, NOT PER VARIANT. When the same check applies to several variants (request types, tabs, dropdowns, fields, roles, statuses), write ONE case and make the first line of testData \"Repeat for each: <variant 1>, <variant 2>, …\" — name the variants in steps and expected generically (\"the dropdown\", \"each request type\"). Write a variant as its own case ONLY when the PRD gives it a different expected behaviour." + (skip("variantcap") ? "" : " AT MOST 5 VARIANTS in one list: above that, split by a meaningful group (\"Forward H1 fixtures\" / \"Forward H1 exclusions\"), each case under 5."),
  "- ONE SIDE PER CASE. Never test the vendor portal and the buyer side (or two different logins / two copies of a record) in one case: a flow that crosses sides is split, one case per side, in run order. side: the one login / portal the case runs on (e.g. \"Vendor portal\", \"Buyer\")." + (skip("e2e") ? "" : " The one exception is an END-TO-END case (title \"End-to-end: <path>\"): one main path from the first stage to the final document across every login, up to 12 steps, with the PRD's worked numbers.") + (skip("accounts") ? "" : " A requirement that something is THE SAME FOR ALL users / vendors is proved on at least TWO DIFFERENT accounts of that role (VA and VB, separate browsers) — never two tabs of one account; that is still one side."),
  skip("notify") ? "" : "- NOTIFICATIONS: every notification the PRD lists (auction start, close, cancel, award, …) is asserted for EACH recipient it names (vendors, all participants, the winner, the buyer) — in the expected result of the case that triggers it (\"VA and VB are notified that the auction has started\").",
  skip("liveview") ? "" : "- LIVE VIEW: a buyer live view / monitoring requirement gets a Buyer-side case (what the buyer's screen shows while it runs), even when vendor-side cases check the same.",
  skip("invented") ? "" : "- NEVER INVENT a client, tenant or organisation name. Name one only when the PRD names it; if the PRD says the client is not named, leave the client out of testData.",
  skip("masked") ? "" : "- LITERAL VALUES: every error code, message and amount the PRD gives is written out literally (\"error 2063\", \"₹1,121.00\") — never masked (••••), never a symbol stand-in.",
  "- THE PRD'S REAL DATA. Use the exact fixtures the PRD defines — its record numbers, line labels, item names, quantities, prices, codes and seeded records — e.g. \"PO 4500001234 (Released, v1, 13 lines)\", \"Line A 10 × ₹100, HSN 998311\". NEVER invent item names, numbers or values the PRD already gives, and never invent new ones it does not. Only where the PRD itself leaves a value open, use ONE short placeholder that names what to pick (<OTHER_VENDOR>: any other existing vendor) or describe it (\"any Released a client PO without an amendment\")" + (skip("concrete") ? "." : " — in steps and testData only; the expected result names it in words (\"the request title\")."),
  skip("runnability") ? "- RUNNABLE, OR FLAGGED. A step needing instrumentation a manual tester does not have — pausing a pipeline mid-run, holding or replaying a backend response, forcing a service outage, reading network traffic, the database or traces, changing configuration on UAT — is either (a) rewritten as a black-box check of what the screen shows (two quick saves instead of a held response), or (b) kept with harness: \"<what a developer must provide>\". Never present an un-runnable case as a plain case. A developer action BEFORE the case (switch a flag) is a PRECONDITION, not a harness. Where the PRD accepts either of two outcomes, write ONE case whose expected result names both as Pass." : "- RUNNABLE BY A MANUAL TESTER. Prove the behaviour with what the tester SEES — the list refreshes, the field shows the value, the message appears, the record's status — not with a database query, a trace or a held response. Set harness ONLY when no screen check can verify the result, and name exactly what a developer must provide (\"read-only access to the intake_requests table\", \"pausing the matching job\"). A database or log confirmation of something the screen already shows is NOT a harness: put it as the case's LAST expected line \"Dev check (optional): …\" — never a separate case. Never say in the notes that a case needs no harness while its harness is set, or the other way round. A developer action BEFORE the case (switch a flag) is a PRECONDITION, not a harness. Where the PRD accepts either of two outcomes, write ONE case whose expected result names both as Pass.",
  skip("firststate") ? "" : "- FIRST STATE FIRST. Behaviour ON OPEN — where the focus is, the default value, the empty state, the first list shown — is tested on the FIRST open of a freshly loaded page (open the screen, open the control once, check), not only after another interaction such as switching from another dropdown; the after-switching case may follow it.",
  skip("reference") ? "" : "- REFERENCE DATA THE PRD DOES NOT GIVE. When the PRD says something is \"unchanged\", \"as configured\" or \"the same as <another client>\" and gives no copy of it (the field list, the option values, the other client's screens), write ONE case for that comparison: its title starts \"BLOCKED: \", status \"Blocked\", qaComment \"Missing input: <exactly what is needed>\", and name the input in untestable. Every other case checks what the screen shows on its own (the fields appear, are searchable, keep their value) and never depends on that input — never spread the dependency over several cases.",
  "- COMPACT, the team standard: preconditions = ONE line; steps = 2-5 short imperative steps (the screen, the control, the value), no \"Sign in\" step unless the role changes inside the case, no \"Record Pass/Fail\" or \"write it in Remarks\" step, never \"repeat TC-X\" or \"after AMD_003\" — inline it; expected = the consequence (exact messages in quotes, the value, the status, the blocked action), not a paragraph; testData = plain text lines (\"PO: 4500001234\"), never a JSON object.",
  "- A DATA RULE THE PRD GIVES (e.g. \"no two rows share parent_record_id unless one is Rejected (status 4)\") goes into the expected result of every case it judges, as a last line \"DB (dev check): …\" — the tester asks the developer to confirm it; it is never a step and never an open question.",
  "- ANOTHER ACCOUNT OR THE SWITCH OFF asserts the OLD behaviour the PRD describes (e.g. a stale-tab retry DOES create a second amendment and neither new message appears) — never \"matches a baseline the tester captures first\". Switch OFF then ON is ONE case on one PO pair.",
  "- CONTRAST. When the behaviour is \"A stays / B changes\" and both are seen from the SAME login, both go in ONE case, asserted side by side; seen from two logins, it is two cases.",
  "- RESPECT THE PRODUCT'S CONSTRAINTS. If the PRD says X cannot happen, never write a case that assumes X: test that it is BLOCKED, with the refusal the PRD names. Never contradict another case or the PRD. Stay inside this change's scope.",
  "- TYPE, by what the case asserts: Positive = a valid flow succeeds; Negative = the action is blocked, an error shows, nothing is created; Boundary = limits and edges (volume, the last eligible status); a second click / retry / race that must be refused is Negative; Edge = races, stale results, deletion of linked records, rollback; Regression = an UNRELATED feature is unchanged; Bug-confirm ONLY when the case reproduces a tracked defect with a bug id (qaComment \"[BUG-CONFIRM] <id>\"). A case that confirms an item the PRD lists as KNOWN BEHAVIOUR / not a bug is NOT Bug-confirm: its type is what it asserts, knownRef names the item (\"K4\"), and qaComment starts with \"[known-behaviour]\" — the documented behaviour (the error text, the non-blocking) is the PASS. Otherwise knownRef is \"\". The K-number goes ONLY in knownRef — never in title, steps, data, expected or qaComment (a tester does not know it). Integration | Security | Performance | Observation when they fit.",
  skip("concrete")
    ? '- ASSUMPTIONS EXPLICIT. Where the PRD is silent and the case needs an answer, say it in qaComment: "Assumes X; confirm with dev", and end the expected result with "(to confirm)". A thing the PRD makes untestable is NOT a case: name it in "untestable".'
    : '- CONCRETE EXPECTED RESULTS, ASSUMPTIONS EXPLICIT. The expected result never holds a placeholder (<…>), "(to confirm)" or TBD. Where the PRD does not give a value the case needs (e.g. the error text), write what the tester sees in plain words ("a validation error is shown against the field") and add to qaComment "Exact <what> not in the PRD: <where it shows>" — it becomes an open question. Other assumptions go in qaComment: "Assumes X; confirm with dev". A thing the PRD makes untestable is NOT a case: name it in "untestable".',
  skip("sorting") ? "" : '- SORTING BY DATA TYPE. Ordinary sorting is ONE case per data type (text, number, date) — ascending and descending in the same case — with testData "Repeat for each: <the tabs or lists>" and the column used for each; its type is Positive, never Edge. Only blank values, ties, mixed values or sorting across pages are Edge.',
  "- rules: ONLY the PRD rule ids whose outcome THIS case's expected result asserts — not rules it merely sets up or passes through, and never a process rule.",
  "- prdRef, ON EVERY CASE: the PRD's own case id(s) this case realises and its section (\"DM_008 · §6.2\", \"AMD_003, AMD_004 · §5\"); a case with no PRD case id gives the section (\"§8\").",
  "- KEEP THE EDGES: boundary / exact-compare, blank values, races and stale results, deletion of linked records, rollback and build gates are never dropped — each is made runnable and singular (or flagged with harness).",
  `Each case: title (what the tester does and what it proves, at most 12 everyday words); ${skip("format") ? "" : "page (the screen, as the product names it: \"Create Intake Request\"); component (the control or section on it: \"Request Condition dropdown\"); user (who runs it: \"Buyer\", \"Vendor\", \"Approver\"); description (one sentence starting \"Verify\"); "}side; preconditions; steps; testData; expected; ${skip("priority") ? "priority P0 = core feature, data integrity, security; P1 = important; P2 = the rest (a harness case is never P0);" : "priority — P0 = the core flow working at all, a blocking validation, data loss, or access control; P1 = secondary behaviour; P2 = cosmetic, edge, stability (layout, long text, rapid clicking, crashes); a case covering several variants has ONE priority; at most about a quarter of the suite is P0; a harness case is never P0; a scenario's core happy-path case is never a lower priority than its edge cases;" + (skip("floor") ? "" : " ALWAYS P0, whatever the share: data isolation / access control, concurrency and races (two vendors accepting at once), money and price validation, regression of an unchanged critical rule, and an end-to-end main path;")} type; layer \"UI\" or \"API\"; rules; prdRef; harness (\"\" when a manual tester can run it); qaComment (tags and assumptions, else \"\").`,
  'status: "Suggested" (or "Blocked" for the one case per missing reference input). Prefer a LIBRARY CASE\'s expected result when one fits and put its id in libraryId.',
].join("\n");

const CASES_SYSTEM = [
  "You write the EXECUTABLE TEST CASES for ONE test scenario, for a QA tester with zero prior context, from a PRODUCT REQUIREMENTS DOCUMENT for Procol (a procure-to-pay platform). The PRD's numbered rules, its test data and its own cases are your only evidence. Optimise for PROVING behaviour, not confirming that an action happened.",
  CASE_RULES,
  "As FEW cases as prove the scenario (stay within the share you are given): one side and one component's related checks each, in the order a tester runs them. Never two cases for the same check — and the same check on another variant is the SAME check (one case, \"Repeat for each: …\").",
  'untestable: at most 2, only for a thing the PRD makes impossible to reach or judge (a contradiction, a control that may be missing from the build) — never write a case for it.',
  'Return JSON only: {"cases":[{"title":"","page":"","component":"","user":"","description":"","side":"Vendor portal","preconditions":"","steps":["..."],"testData":"","expected":"","priority":"P1","type":"Negative","layer":"UI","rules":["R1"],"prdRef":"DM_008 · §6.2","knownRef":"","harness":"","qaComment":"","status":"Suggested","libraryId":""}],"untestable":["<what and why, with the PRD section>"]}',
].join("\n");

const GAP_SYSTEM = [
  "You complete a QA suite written from a PRD for Procol (a procure-to-pay platform). The suite already has the cases listed; some of the PRD's own cases or rules are not realised yet. Write ONLY the cases that close the GAPS listed — one compact case per gap, or one case that closes several related gaps. Skip a gap an existing case already proves (say so in skipped). Never repeat an existing case.",
  "SKIP (list in skipped, write no case) a gap OUTSIDE THE CHANGE'S SCOPE even if the PRD mentions it: other actions beyond the one compact \"other actions unchanged\" case already in the suite (vendor sync, other modules, contract amendment unless the PRD's own cases test it), the developer's query, its columns or its status codes, how the switch is set in a console, a state the PRD says can never occur in the test account (e.g. \"a client POs have never been Cancelled\"). MISSING TEST DATA IS NEVER A REASON TO SKIP: describe the record (\"any Acknowledged PO of the PRD's client\", \"any Released PO on another client's account\"). Two distinct must-haves are never merged into one case: the switch OFF → old behaviour (one PO pair) is one case, pre-existing duplicates left untouched is another.",
  skip("coverage") ? "" : "A SCOPE RULE in the gaps (where the change applies, who it is for, what stays unchanged) is NOT out of scope: write one case that checks it.",
  CASE_RULES,
  'Each case also names its scenario: a short everyday title for the thing it proves (cases closing the same kind of gap share one).',
  'A gap that is a CHECK ON CASES ALREADY THERE (a data rule such as "no two rows share parent_record_id unless …", a message, a count) is closed by adding one line to those cases\' expected result, not by a new case: put it in addToExpected.',
  'Return JSON only: {"cases":[{"scenario":"","title":"","page":"","component":"","user":"","description":"","side":"","preconditions":"","steps":["..."],"testData":"","expected":"","priority":"P1","type":"Negative","layer":"UI","rules":["R1"],"prdRef":"AMD_004 · §5","knownRef":"","harness":"","qaComment":"","status":"Suggested"}],"addToExpected":[{"id":"TC-02.01","line":"DB (dev check): …","rules":["R71"]}],"skipped":["<gap> — <the case that already proves it, or why it is out of scope>"]}',
].join("\n");

const REVIEW_SYSTEM = [
  "You are the senior QA engineer doing the SELF-REVIEW of a test suite written from a PRD for Procol (a procure-to-pay platform). You get the PRD's numbered rules, its test data, its own cases, the open questions already listed, every case in full, and the FORMAT PROBLEMS a checker found. Fix what fails the bar; change nothing else.",
  "The bar: [ ] every expected result asserts a consequence (exact message in quotes, the value, the status, the blocked action), not \"it happened\"; [ ] one component per case, at most 4 related checks — a case mixing components is SPLIT, two cases on the same component's related checks are MERGED; [ ] ONE side per case (vendor portal OR buyer; one login, one copy) — a two-sided case is SPLIT; [ ] a PRD reference (case id and/or section) on every case; [ ] runnable by a manual tester, or harness set and the case says what a developer must provide (pausing processing, holding a response, forcing an outage, reading network / DB, changing config) — never an un-runnable case presented as a plain one, never a harness case at P0; [ ] a screen check wherever one can prove it; a database or log confirmation is an optional last line \"Dev check (optional): …\", never a harness and never a separate case; a harness case that repeats a plain case is MERGED into it as that line; title, harness and notes never disagree; [ ] the PRD's own fixtures (item names, numbers, seeded records) — no invented data where the PRD gives its own, placeholders only where it leaves the value open; [ ] compact: one-line preconditions, 2-5 steps, no sign-in step unless the role changes, no Record/Remarks steps; [ ] each \"either outcome passes\" behaviour is ONE case; [ ] a case confirming a PRD known behaviour is tagged [known-behaviour] in qaComment and is NOT Bug-confirm; [ ] in the change's scope (REMOVE: vendor sync, other modules, other clients' features, contract amendment unless a PRD case tests it, the dev query / its status codes / timezone maths, states the PRD's data cannot reach; isolation is ONE case on ONE account; at most one \"other actions unchanged\" case); [ ] distinct must-haves are separate cases (switch OFF → old behaviour on one PO pair; pre-existing duplicates untouched); [ ] priorities: P0 only for the core flow, a blocking validation, data loss or access control (about a quarter of the suite at most), P1 secondary, P2 cosmetic / edge / stability; a core happy-path case never below its own edge cases; [ ] types right: Negative = blocked / error / nothing created, Edge = races, stale results, linked-record deletion, rollback, Regression = unrelated feature unchanged, Bug-confirm ONLY for a tracked bug id; [ ] no case contradicts the PRD or another case.",
  (skip("e2e") ? "" : "An END-TO-END case (title \"End-to-end: …\") is long by design: never split it, never merge two paths. ") + "SIZE: keep the suite within the budget given. Split a case that mixes components or sides; merge TRUE duplicates (same side, same checks) — and cases that make the SAME check on different variants (request types, tabs, dropdowns, roles): merge them into one whose testData starts \"Repeat for each: <the variants>\", unless the PRD gives a variant a different expected behaviour. NEVER remove the edge cases (boundary / exact compare, blank values, races and stale results, deletion of linked records, rollback, build gates) — make each runnable and singular, or set harness. NEVER remove or merge away the only case that realises one of the PRD's own case ids or asserts a rule no other case asserts.",
  "Every case with a FORMAT PROBLEM gets a rewrite or a split that fixes it (give the full new text). A split replaces the case with 2-6 cases in run order, each with its own side, steps, expected (one component, ≤4 checks) and the same prdRef.",
  "MISSING TEST DATA IS NEVER A REASON TO REMOVE A CASE: describe the record (\"any Acknowledged PO of the PRD's client\", \"any Released PO on another client's account\") and keep it; note what to prepare in qaComment.",
  "Actions: remove (a case out of scope, that contradicts the PRD or another case, or duplicates one — say which); rewrite (give the full new text for the fields you change); split (one case into several: give \"into\", the new cases in full); merge (TRUE duplicates only: keep one id, drop the others, give the merged title, steps, expected, type, prdRef).",
  "Plain words throughout: titles are short everyday sentences; expected results say what the screen, record or file shows.",
  "openQuestions: at most 6 NEW ones, only items that block a case from being written or judged, never one already listed (even in other words).",
  'Return JSON only: {"edits":[{"id":"TC-01.02","action":"remove","reason":""},{"id":"TC-03.01","action":"rewrite","reason":"","title":"","side":"","steps":["..."],"expected":"","type":"","qaComment":"","testData":"","preconditions":"","prdRef":"","knownRef":"","harness":""},{"id":"TC-04.02","action":"split","reason":"","into":[{"title":"","side":"","preconditions":"","steps":["..."],"testData":"","expected":"","type":"","priority":"P1","prdRef":"","knownRef":"","harness":"","qaComment":""}]},{"id":"TC-05.01","action":"merge","drop":["TC-06.01"],"reason":"","title":"","steps":["..."],"expected":"","type":"","prdRef":""}],"openQuestions":["<new ambiguous, contradictory or unreachable item, with the PRD section>"]}',
].join("\n").replace(skip("priority") ? "[ ] priorities: P0 only for the core flow, a blocking validation, data loss or access control (about a quarter of the suite at most), P1 secondary, P2 cosmetic / edge / stability; a core happy-path case never below its own edge cases; " : "\u0000", "").replace(skip("runnability") ? " [ ] a screen check wherever one can prove it; a database or log confirmation is an optional last line \"Dev check (optional): …\", never a harness and never a separate case; a harness case that repeats a plain case is MERGED into it as that line; title, harness and notes never disagree;" : "\u0000", "");

const parse = (raw: string) => {
  const j = raw.match(/\{[\s\S]*\}/)?.[0];
  try {
    return j ? JSON.parse(j) : null;
  } catch {
    return null;
  }
};

/** The PRD's rules, numbered R1… across the document, with its own test data and cases. */
export async function structure(text: string): Promise<Pick<PrdDoc, "module" | "summary" | "features" | "known" | "openQuestions" | "readQuestions" | "testData" | "prdCases">> {
  const raw = await chat(
    [
      { role: "system", content: STRUCTURE_SYSTEM },
      { role: "user", content: `THE PRD:\n${text}` },
    ],
    // 420 s, streamed (llm.ts streams any deadline over 280 s): a test-case-heavy PDF (24k chars, 105 own cases,
    // 79 rules) took 159 s and failed at the old 150 s every time (16 Dec). This step has no fast-tier fallback.
    { tier: "reason", temperature: 0.1, maxTokens: 8000, deadlineMs: 420_000 },
  );
  const j = parse(raw);
  let n = 0;
  const features = (Array.isArray(j?.features) ? j.features : [])
    .map((f: any) => ({
      title: str(f?.title) || "Untitled",
      rules: (Array.isArray(f?.rules) ? f.rules : [])
        .map((r: any) => ({ id: `R${++n}`, feature: str(f?.title) || "Untitled", text: str(r?.text), kind: str(r?.kind).toLowerCase() || "rule" }))
        .filter((r: PrdRule) => r.text),
    }))
    .filter((f: { rules: PrdRule[] }) => f.rules.length);
  if (!features.length) throw new Error("no rules could be read from this document — is it a PRD with requirements in it?");
  const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => cellText(x).replace(/\n/g, "; ")).filter(Boolean) : []);
  const prdCases = (Array.isArray(j?.cases) ? j.cases : [])
    .map((c: any) => ({ id: str(c?.id).toUpperCase().replace(/\s+/g, "_"), title: str(c?.title) }))
    .filter((c: { id: string }) => /^[A-Z][A-Z0-9]*[_-]?\d+$/.test(c.id));
  return {
    module: str(j?.module) || "Procol",
    summary: str(j?.summary),
    features,
    known: list(j?.known),
    openQuestions: dedupeQuestions(list(j?.questions)),
    readQuestions: dedupeQuestions(list(j?.questions)),
    testData: list(j?.testData),
    prdCases,
  };
}

function knownBugsFor(module: string, text: string): string[] {
  const bugs: any[] = readJson(KNOWN_BUGS) ?? [];
  const words = new Set(`${module} ${text.slice(0, 4000)}`.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  return bugs
    .map((b) => ({ b, hits: `${b.module ?? ""} ${b.feature ?? ""} ${b.title ?? ""}`.toLowerCase().match(/[a-z]{4,}/g)?.filter((w) => words.has(w)).length ?? 0 }))
    .filter((x) => x.hits >= 2)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 12)
    .map(({ b }) => `- ${b.id} [${b.status ?? "?"}] ${clip(b.title, 160)}`);
}

/** "PRD R3, R4 · §6.4 Closed documents" → ["R3", "R4"] */
const rulesIn = (sourceStep: string | undefined) => (sourceStep ?? "").split("·")[0].match(/\bR\d+\b/g) ?? [];
const sectionOf = (feature: string) => feature.match(/^(?:§\s*)?(\d+(?:\.\d+)*)/)?.[1];

/**
 * The checks the prompts ask for, made true in code: whole text, compact steps, the settled type, the PRD
 * reference, and only the rules the case's title and expected result actually assert.
 */
function settle(prd: PrdDoc, c: RunCase, log: string[], final = false, mapped?: string[]): RunCase {
  const rules = prd.features.flatMap((f) => f.rules);
  const byId = new Map(rules.map((r) => [r.id, r]));
  const caseIds = new Set((prd.prdCases ?? []).map((p) => p.id));
  const steps = compactSteps(c.steps);
  const t = settleType({ ...c }, prd.known ?? []);
  if (t.why) log.push(`${c.id}: ${c.type} → ${t.type} (${t.why})`);
  // the PRD's own case ids it realises: what the model said, else ids the case names; else the section
  const said = `${c.prdRef ?? ""}`.toUpperCase().match(/\b[A-Z][A-Z0-9]*[_-]\d+\b/g) ?? [];
  const named = `${c.scenario} ${c.steps.join(" ")} ${c.expected}`.toUpperCase().match(/\b[A-Z][A-Z0-9]*[_-]\d+\b/g) ?? [];
  const ids = [...new Set((said.length ? said : named).filter((x) => caseIds.has(x)))];
  const section = sectionOf(c.feature ?? "") ?? `${c.prdRef ?? ""}`.match(/§\s*(\d+(?:\.\d+)*)/)?.[1];
  const prdRef = ids.length ? `${ids.join(", ")}${section ? ` · §${section}` : ""}` : section ? `§${section}` : lineText(c.prdRef);
  // a rule counts only when the case asserts it (its title + expected result carry the rule's meaning words)
  const claimed = (mapped ?? rulesIn(c.sourceStep)).filter((id) => byId.has(id) && !isProcessRule(byId.get(id)!));
  // the steps count too (15 Dec: keyboard-only use was proved in TC-08.x's steps and the map said NOT COVERED)
  const seen = skip("coverage") ? c : { ...c, expected: `${c.expected} ${steps.join(" ")} ${cellText(c.preconditions)}` };
  const scored = claimed.map((id) => ({ id, s: asserts(byId.get(id)!, seen) }));
  // only once the review has rewritten the case: a rule the first draft did not assert may be asserted after it.
  // With the mapper's answer (it reads meaning, not words) the word overlap is only a floor against nonsense; without
  // it, the words decide (2 Dec: "brings the count to four" never matched "the Versions list grows by one").
  let keep = !final ? claimed : scored.filter((x) => x.s >= (mapped ? 0.12 : 0.34)).map((x) => x.id);
  if (final && !mapped && !keep.length) {
    const best = [...scored].sort((a, b) => b.s - a.s)[0];
    if (best && best.s >= 0.2) keep = [best.id];
  }
  const dropped = claimed.filter((id) => !keep.includes(id));
  if (dropped.length) log.push(`${c.id}: not asserted, unmapped ${dropped.join(", ")}`);
  // a case that asserts "In AMD_004, …" realises AMD_004 even when the model named only AMD_003 (merged cases)
  const viaRules = keep.flatMap((id) => byId.get(id)!.text.toUpperCase().match(/\b[A-Z][A-Z0-9]*[_-]\d+\b/g) ?? []).filter((x) => caseIds.has(x));
  const allIds = [...new Set([...ids, ...viaRules])].sort();
  const prdRefNow = allIds.length ? `${allIds.join(", ")}${section ? ` · §${section}` : ""}` : prdRef;
  const feature = c.sourceStep.includes("·") ? ` ·${c.sourceStep.split("·").slice(1).join("·")}` : c.feature ? ` · ${c.feature}` : "";
  // the internal K-numbers ("reproduces K5") mean nothing to a tester: they stay in knownRef only
  const noK = (t: string) => t.replace(/\s*\(?\bknown behaviou?r:?\s*K\d{1,2}\b\)?/gi, " the PRD's known behaviour").replace(/\bK\d{1,2}\b/g, "the PRD's known behaviour").replace(/ {2,}/g, " ");
  // A DEVELOPER HARNESS (11 Dec): a step a manual tester cannot do is flagged in the title and says what is needed;
  // such a case is never a plain P0
  const need = lineText(c.harness) || harnessNeed({ steps, preconditions: cellText(c.preconditions) });
  const bare = c.scenario.replace(/^\s*\[needs dev harness\]\s*/i, "");
  const scenario = need ? `${HARNESS_TAG} ${bare}` : c.scenario;
  if (need && !c.scenario.startsWith(HARNESS_TAG)) log.push(`${c.id}: flagged [needs dev harness] (${need})`);
  let qa = tagKnown(c.qaComment, knownRefs(c.knownRef, (prd.known ?? []).length).length > 0);
  if (need && !/\bNeeds:/.test(qa ?? "")) qa = `Needs: ${need}.${qa ? ` ${qa}` : ""}`;
  return {
    ...c,
    scenario: noK(scenario),
    steps: steps.map(noK),
    qaComment: qa ? noK(qa) : qa,
    ...(need ? { harness: need, priority: c.priority === "P0" ? "P1" : c.priority } : {}),
    ...(sideName(c.side) ? { side: sideName(c.side) } : {}),
    testData: noK(cellText(c.testData)),
    expected: noK(plain(c.expected)),
    preconditions: noK(cellText(c.preconditions)),
    type: t.type,
    prdRef: prdRefNow,
    sourceStep: `PRD ${keep.join(", ") || "—"}${feature}`,
  };
}

const MAP_SYSTEM = [
  "You map a QA suite to the PRD rules it PROVES. For each case, list ONLY the rule ids whose outcome the case's EXPECTED RESULT (or title) asserts — the tester would see that rule pass or fail by running this case. Not the rules a case merely sets up, passes through or mentions in its steps or preconditions. Same meaning counts even in other words (\"the count goes from three to four\" proves \"the Versions list grows by one\"). Never a process rule (how to test). A case may prove none.",
  'Return JSON only: {"map":{"TC-01.01":["R1","R8"],"TC-02.01":[]}}',
  skip("coverage") ? "" : "ALSO COUNT a rule the case EXERCISES in its STEPS — the tester would see it hold or fail while doing them (\"select with the keyboard only\" exercises \"the dropdown is fully usable with the keyboard\"). A rule about a ROLE or ACCESS is exercised by a case whose preconditions use that role and whose steps do the action. A SCOPE rule (platform, role, out of scope) only by a case that checks the scope itself.",
].join("\n");

/** Which rules each case really asserts, read for meaning by the model; undefined when it does not answer. */
async function mapRules(prd: PrdDoc, cases: RunCase[], ruleLines: string): Promise<Map<string, string[]> | undefined> {
  const raw = await chat(
    [
      { role: "system", content: MAP_SYSTEM },
      { role: "user", content: `THE PRD'S RULES:\n${ruleLines}\n\nTHE CASES:\n${cases.map((c) => `${c.id}: ${c.scenario}${skip("coverage") ? "" : `\n  pre: ${c.preconditions}\n  steps: ${c.steps.join(" | ")}`}\n  expected: ${c.expected}`).join("\n")}` },
    ],
    { tier: "fast", temperature: 0, maxTokens: 3000, deadlineMs: 120_000 },
  );
  const m = parse(raw)?.map;
  if (!m || typeof m !== "object") return undefined;
  const ids = new Set(prd.features.flatMap((f) => f.rules.map((r) => r.id)));
  const out = new Map<string, string[]>();
  for (const c of cases) out.set(c.id, (Array.isArray(m[c.id]) ? m[c.id] : []).map((x: unknown) => String(x).toUpperCase().trim()).filter((x: string) => ids.has(x)));
  console.log(`[prd] rule map: ${[...out.values()].reduce((n, v) => n + v.length, 0)} rule link(s) over ${cases.length} case(s)`);
  return out;
}

/** Scenarios, then each one's cases, a gap pass for the PRD's own cases and rules, then the senior QA's self-review. */
export async function writeCases(prd: PrdDoc, review?: Feedback): Promise<{ cases: RunCase[]; note?: string; openQuestions: string[] }> {
  const log: string[] = [];
  const asked = prd.readQuestions ?? prd.openQuestions ?? [];
  const rules = prd.features.flatMap((f) => f.rules);
  const ruleLines = prd.features.map((f) => `## ${f.title}\n${f.rules.map((r) => `${r.id} (${r.kind}): ${skip("masked") ? r.text : rupee(r.text)}`).join("\n")}`).join("\n\n");
  // THE VOLUME BUDGET (15 Dec): at most 1.3× the PRD's distinct requirements, for the whole suite
  const reqs = requirementCount(rules);
  const budget = caseBudget(rules);
  log.push(`case budget: ${budget} (1.3 × ${reqs.how})`);
  const lib = related(`${prd.module} ${prd.summary} ${rules.map((r) => r.text).join(" ")}`, 25);
  const bugs = knownBugsFor(prd.module, prd.text);
  const user = [
    // the account picked on screen is not PRD data: named only when the PRD names it too (auction 18: "Client: PROCOL
    // DEMO" was invented into test data for a PRD that says its client is not named)
    `PRD: ${prd.name} · module ${prd.module}${prd.company && (skip("invented") || prd.text.toLowerCase().includes(prd.company.toLowerCase())) ? ` · client ${prd.company}` : ""}`,
    `WHAT IT ADDS: ${prd.summary || "(no summary)"}`,
    `ITS RULES, BY SECTION (kind "process" = how to test; never a case of its own):\n${ruleLines}`,
    prd.testData?.length ? `TEST DATA THE PRD GIVES (use these exact records):\n${prd.testData.map((k) => `- ${skip("masked") ? k : rupee(k)}`).join("\n")}` : "TEST DATA THE PRD GIVES: none — describe the record needed, never invent one.",
    prd.prdCases?.length ? `THE PRD'S OWN CASES (every one must be realised; put the id in prdRef):\n${prd.prdCases.map((k) => `- ${k.id}: ${k.title}`).join("\n")}` : "",
    prd.known?.length ? `KNOWN BEHAVIOUR the PRD flags ("not a bug"), numbered (each gets a case that confirms it: knownRef "K<n>", qaComment tagged [known-behaviour], its type is what it asserts — never Bug-confirm; an "X stays unchanged" item is the Regression case; an "either outcome is a Pass" item is not a case):\n${prd.known.map((k, i) => `- K${i + 1}: ${k}`).join("\n")}` : "",
    asked.length ? `OPEN QUESTIONS the PRD leaves (no case answers them; missing test data is NOT one of these — describe the record instead):\n${asked.map((k) => `- ${k}`).join("\n")}` : "",
    bugs.length ? `KNOWN BUGS in this module (from the QA sheets):\n${bugs.join("\n")}` : "",
    // what the tester rejected, added and reworded the last time (learn/caseFeedback.ts); the code enforces it after
    review ? promptBlock(review) : "",
    lib.length
      ? `LIBRARY CASES that may fit (reuse their expected result and id; do not copy ones that do not fit):\n${lib.map((c) => `- ${c.id} [${c.layer}${c.priority ? ` ${c.priority}` : ""}] ${c.title}${c.expected ? ` | expected: ${clip(c.expected, 180)}` : ""}`).join("\n")}`
      : "LIBRARY CASES: none close to this PRD.",
    `THE PRD ITSELF (for exact wording, messages and data):\n${prd.text.length > MAX_PRD_CHARS ? `${prd.text.slice(0, MAX_PRD_CHARS)}\n[… the rest of the document is longer than the model reads at once]` : prd.text}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const planned = parse(
    await chat(
      [
        { role: "system", content: SCENARIO_SYSTEM },
        { role: "user", content: `${user}\n\nCASE BUDGET: the whole suite is at most ${budget} cases (1.3 × ${reqs.how}). Plan scenarios that fit it: a scenario for one component's behaviour, its variants in one case.` },
      ],
      { tier: "reason", temperature: 0.2, maxTokens: 3500, deadlineMs: 120_000 },
    ),
  );
  const scenarios = (Array.isArray(planned?.scenarios) ? planned.scenarios : []).filter((x: any) => str(x?.title)).slice(0, skip("e2e") ? 14 : 18);
  if (!scenarios.length) throw new Error("the scenarios could not be planned from the PRD's rules");
  // THE EDGES THE PLANNER KEEPS SKIPPING (Aanya, 12 Nov: "deactivation, not just rename; delete / merge the source;
  // the capture race"): for a PRD that COPIES or FREEZES another record's values (a snapshot, a master's data) and
  // no planned scenario covers those edges, one is added here. Only then: on the a client amendment guard (2 Dec) it
  // fired on the word "source" and planted rename / merge / deactivation cases far outside the change.
  const edgeWords = /deactivat|delet|merge|race|capture window|refresh window/i;
  const freezes = rules.filter((r) => !isProcessRule(r) && /\b(snapshot|frozen|freez|copied from (?:the )?master|master data|datasource values?|captured values?)\b/i.test(r.text));
  if (freezes.length >= 2 && !scenarios.some((sc: any) => edgeWords.test(`${sc.title} ${sc.covers}`))) {
    scenarios.push({
      title: "Sources deactivated, deleted or merged, and edits inside the capture window",
      category: "Error handling & recovery",
      covers: "(implied by the PRD; to confirm) A record the frozen values come from is deactivated — not renamed — or deleted or merged, and an edit or refresh lands inside the capture window: nothing goes blank, frozen values stay frozen, formula fields do not recompute, and only a live status may change.",
      module: prd.module,
      feature: freezes[0].feature,
      rules: freezes.map((r) => r.id).slice(0, 12),
    });
  }
  const share = Math.max(1, Math.round(budget / scenarios.length));
  const ids = new Set(rules.map((r) => r.id));
  const ruleIds = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).toUpperCase().trim()).filter((x) => ids.has(x)) : []);
  const untestable: string[] = [];
  const ask1 = (sc: any, k: number, tier: "fast" | "reason") =>
    chat(
      [
        { role: "system", content: CASES_SYSTEM },
        {
          role: "user",
          content: `${user}\n\nTHE SCENARIO (${k + 1} of ${scenarios.length}): ${str(sc.title)}\nCategory: ${str(sc.category)}\nIt guards against: ${str(sc.covers)}\nIts rules: ${ruleIds(sc.rules).join(", ") || "(none named — choose the ones that fit)"}\nPRD reference: ${str(sc.prdRef) || "(choose)"}\nOTHER SCENARIOS (another writer covers them — do not write their cases): ${scenarios.filter((_: any, j: number) => j !== k).map((o: any) => str(o.title)).join(" | ")}\nYOUR SHARE OF THE BUDGET: at most ${share} case${share === 1 ? "" : "s"} for this scenario (the suite's budget is ${budget}).`,
        },
      ],
      { tier, temperature: 0.2, maxTokens: 7000, deadlineMs: 150_000 },
    ).then((raw) => {
      const j = parse(raw);
      for (const u of Array.isArray(j?.untestable) ? j.untestable : []) if (str(u)) untestable.push(str(u));
      return Array.isArray(j?.cases) ? j.cases : [];
    });
  const withRules = (c: any, scRules: string[], feature: string, sc: any) => {
    const rs = ruleIds(c?.rules);
    const fallback = rs.length ? rs : scRules;
    return { ...c, module: c?.module || sc.module || prd.module, feature: c?.feature || feature, prdRef: c?.prdRef || sc.prdRef, status: "Suggested", sourceStep: `PRD ${fallback.join(", ") || "—"}${feature ? ` · ${feature}` : ""}` };
  };
  const written = await Promise.all(
    scenarios.map(async (sc: any, k: number) => {
      let got: any[] = await ask1(sc, k, "reason").catch(() => []);
      if (!got.length) got = await ask1(sc, k, "fast").catch(() => []);
      const feature = str(sc.feature) || rules.find((r) => ruleIds(sc.rules).includes(r.id))?.feature || "";
      // the rules a case proves travel in sourceStep (the only free text the table keeps): "PRD R3, R4 · §6.4 Closed documents"
      const cases = got.map((c: any) => withRules(c, ruleIds(sc.rules), feature, sc));
      return { sc: { ...sc, sourceStep: `PRD ${ruleIds(sc.rules).join(", ")}` }, cases };
    }),
  );
  // no per-scenario cut here (GEMSL 9, 15 Dec): a cap before collapseVariants silently dropped the last variants; the
  // budget is asked of the writers and the review, and copies are merged next
  logCuts(written, log, "first write");
  let cases = tidyScenarios(written, undefined, PER_SCENARIO, TOTAL).map((c) => settle(prd, { ...c, scenario: plain(c.scenario) }, log));
  // one case per check, not per variant (15 Dec): copies the writers still made are merged before the gap pass looks
  const once = collapseVariants(cases);
  cases = once.cases;
  log.push(...once.log);
  const empty = written.filter((w) => !w.cases.length).length;

  // THE GAP PASS (2 Dec): every one of the PRD's own cases realised, every product rule asserted by some case.
  let gapCount = 0;
  // the stages a multi-stage PRD names (auction 16: no end-to-end case; the human suite had 9)
  const STAGES: Array<[string, RegExp]> = [["RFP", /\b(?:rfp|rfi)\b/i], ["RFQ", /\brfq\b/i], ["auction", /\bauction\b/i], ["award", /\baward/i], ["PO", /\bpurchase orders?\b|\bpo\b/i], ["sales document", /\bsales (?:document|order)\b/i], ["invoice", /\binvoice/i], ["GRN", /\bgrn\b|\bgoods receipt/i], ["contract", /\bcontract\b/i], ["ERP", /\berp\b/i]];
  const ruleText = rules.filter((r) => !isProcessRule(r)).map((r) => r.text).join(" ");
  const stages = skip("e2e") ? [] : STAGES.filter(([, re]) => re.test(ruleText)).map(([k]) => k);
  const gapsOf = (set: RunCase[]) => {
    const refd = new Set(set.flatMap((c) => (c.prdRef ?? "").match(/\b[A-Z][A-Z0-9]*[_-]\d+\b/g) ?? []));
    const missingCases = (prd.prdCases ?? []).filter((p) => !refd.has(p.id));
    const cov = coverRules(rules, set);
    // a rule no case asserts, or a refusal rule only positive cases touch
    const missingRules = cov.filter((x) => x.state === "NOT COVERED" || (x.state === COVERED_POS && isNegativeRule(x.rule))).map((x) => x.rule);
    // a known-behaviour item no case confirms (2 Dec: the stale-page Release one was dropped)
    // confirmed only by a case that is about it (Bug-confirm / Regression / tagged), on the item's distinctive words
    const missingKnown = unconfirmedKnown(prd.known ?? [], set);
    // what the benchmarks found missing by shape, not by rule (auction 16, 20, 22)
    const shape: string[] = [];
    if (stages.length >= 3) {
      const e2e = set.filter(isE2E);
      shape.push(`- END-TO-END: the PRD is a multi-stage flow (${stages.join(" → ")}); the suite has ${e2e.length} end-to-end case(s)${e2e.length ? ` (${e2e.map((c) => c.scenario).join(" | ")})` : ""}. Write one case titled "End-to-end: <main path>" for EACH main path the PRD describes that has none (each combination of its own variants, e.g. Forward Dutch / Forward Knockout / Reverse Dutch / Reverse Knockout) — first stage to the final document, every login, up to 12 steps, the PRD's worked numbers, priority P0, scenario "End-to-end". Skip the paths already there.`);
    }
    if (!skip("notify"))
      for (const n of missingNotifications(rules, set))
        shape.push(`- NOTIFICATION (${n.rule}): ${n.to === "participants" ? "all participants are" : n.to === "vendors" ? "the vendors are" : `the ${n.to} is`} notified on ${n.event} — no case asserts it. Add the line to the expected result of the case that triggers the ${n.event} (addToExpected), else write one case.`);
    if (!skip("accounts"))
      for (const { rule: r, role } of missingTwoAccounts(rules, set))
        shape.push(`- SAME FOR ALL ${r.id}: ${r.text} — no case proves it on two DIFFERENT ${role} accounts (two tabs of one login do not count). Write one: ${role} A and ${role} B signed in in separate browsers, compared side by side.`);
    if (!skip("liveview"))
      for (const r of missingBuyerLiveView(rules, set))
        shape.push(`- BUYER LIVE VIEW ${r.id}: ${r.text} — no Buyer-side case asserts it. Write one on the buyer's live view / monitoring screen (side "Buyer"), even though vendor-side cases exist.`);
    return { missingCases, missingRules, missingKnown, shape };
  };
  const short = (set: RunCase[]) =>
    set
      .map((c) => `${c.id} [${c.type}${c.side ? ` · ${c.side}` : ""}${c.harness ? ` · harness: ${c.harness}` : ""}] (${c.prdRef ?? "—"}; ${rulesIn(c.sourceStep).join(", ") || "no rule"}) ${c.scenario}\n  pre: ${c.preconditions}\n  steps: ${c.steps.map((s, i) => `${i + 1}. ${s}`).join(" ")}\n  data: ${c.testData.replace(/\n/g, "; ")}\n  expected: ${c.expected}${c.qaComment ? `\n  qa: ${c.qaComment}` : ""}`)
      .join("\n");
  try {
    const { missingCases, missingRules, missingKnown, shape } = gapsOf(cases);
    if (missingCases.length || missingRules.length || missingKnown.length || shape.length) {
      const gaps = [
        ...shape,
        ...missingCases.map((p) => `- PRD case ${p.id}: ${p.title}`),
        ...missingKnown.map((k) => `- KNOWN BEHAVIOUR K${(prd.known ?? []).indexOf(k) + 1} (one case that confirms exactly this, knownRef "K${(prd.known ?? []).indexOf(k) + 1}", qaComment tagged [known-behaviour], never Bug-confirm; skip only if it is a note on test data): ${k}`),
        ...missingRules.map((r) => `- ${r.id} (${r.kind}, ${r.feature}): ${r.text}${isProcessRule(r) ? "" : ""}`),
      ].join("\n");
      const got = parse(
        await chat(
          [
            { role: "system", content: GAP_SYSTEM },
            { role: "user", content: `${user}\n\nTHE SUITE SO FAR:\n${short(cases)}\n\nTHE GAPS:\n${gaps}` },
          ],
          { tier: "reason", temperature: 0.2, maxTokens: 8000, deadlineMs: 180_000 },
        ),
      );
      // a line added to cases already there (the PRD's data rule as "DB (dev check): …")
      let lines = 0;
      for (const x of Array.isArray(got?.addToExpected) ? got.addToExpected : []) {
        const c = cases.find((k) => k.id === str(x?.id));
        const line = cellText(x?.line);
        if (!c || !line || c.expected.includes(line)) continue;
        c.expected = `${c.expected}\n${line}`;
        const rs = new Set([...rulesIn(c.sourceStep), ...ruleIds(x?.rules)]);
        c.sourceStep = `PRD ${[...rs].join(", ")}${c.sourceStep.includes("·") ? ` ·${c.sourceStep.split("·").slice(1).join("·")}` : ""}`;
        lines++;
      }
      if (lines) log.push(`gap pass: ${lines} line(s) added to existing cases' expected results`);
      const add = Array.isArray(got?.cases) ? got.cases.filter((c: any) => str(c?.title)) : [];
      if (add.length) {
        const groups = new Map<string, any[]>();
        for (const c of add) {
          const t = str(c.scenario) || "More cases from the PRD";
          groups.set(t, [...(groups.get(t) ?? []), c]);
        }
        const more = [...groups].map(([title, cs]) => {
          const feature = str(cs[0]?.feature) || rules.find((r) => ruleIds(cs[0]?.rules).includes(r.id))?.feature || "";
          const sc = { title, category: "Functional", covers: "", module: prd.module, feature, prdRef: cs[0]?.prdRef };
          return { sc: { ...sc, sourceStep: "" }, cases: cs.map((c: any) => withRules(c, [], feature, sc)) };
        });
        logCuts(more, log, "gap pass");
        const extra = tidyScenarios([...written.map((w) => ({ sc: w.sc, cases: [] })), ...more], undefined, PER_SCENARIO, TOTAL).map((c) => settle(prd, { ...c, scenario: plain(c.scenario) }, log));
        // the extra scenarios come after the planned ones (TS-ids past the planned count)
        cases = [...cases, ...extra];
        gapCount = extra.length;
      }
      console.log(`[prd] gap pass: ${missingCases.length} PRD case(s), ${missingKnown.length} known item(s), ${shape.length} shape gap(s) and ${missingRules.length} rule(s) open → ${gapCount} case(s) added${Array.isArray(got?.skipped) && got.skipped.length ? `, ${got.skipped.length} already proved` : ""}`);
    }
  } catch (e) {
    console.log(`[prd] the gap pass did not run: ${clip((e as Error).message, 160)}`);
  }

  // THE SELF-REVIEW (Aanya, 12 Nov; checker-led since 2 Dec): the senior QA's checklist over the whole set, with
  // the format problems found in code handed over, the open questions already listed so none is asked twice.
  let openQuestions = [...asked, ...untestable];
  let reviewed = 0;
  try {
    const problems = cases.map((c) => ({ id: c.id, issues: formatIssues(c) })).filter((x) => x.issues.length);
    const pdata = prd.testData?.length ? `TEST DATA THE PRD GIVES:\n${prd.testData.map((k) => `- ${k}`).join("\n")}\n\n` : "";
    const pcases = prd.prdCases?.length ? `THE PRD'S OWN CASES:\n${prd.prdCases.map((k) => `- ${k.id}: ${k.title}`).join("\n")}\n\n` : "";
    const reviewOnce = (tier: "reason" | "fast") => chat(
        [
          { role: "system", content: REVIEW_SYSTEM },
          {
            role: "user",
            content:
              `PRD: ${prd.name} · ${prd.module}\n\nITS RULES, BY SECTION:\n${ruleLines}\n\n${pdata}${pcases}` +
              `${prd.known?.length ? `KNOWN BEHAVIOUR (cite in knownRef):\n${prd.known.map((k, i) => `- K${i + 1}: ${k}`).join("\n")}\n\n` : ""}` +
              `OPEN QUESTIONS ALREADY LISTED (never repeat):\n${openQuestions.map((q) => `- ${q}`).join("\n") || "(none)"}\n\n` +
              `SIZE: ${cases.length} cases against a budget of ${budget} (1.3 × ${reqs.how}).${cases.length > budget ? ` ${cases.length - budget} over: merge cases that make the same check on different variants or related checks of the same component, and remove cases no PRD rule needs — never the only case for a rule.` : ""}\n\n` +
              `FORMAT PROBLEMS (fix each with a rewrite):\n${problems.map((p) => `- ${p.id}: ${p.issues.join("; ")}`).join("\n") || "(none)"}\n\n` +
              `THE CASES (${cases.length}):\n${short(cases)}`,
          },
        ],
        { tier, temperature: 0.1, maxTokens: 16000, deadlineMs: tier === "reason" ? 360_000 : 240_000 },
      );
    // a slow answer is retried once on the fast tier: without the review the set keeps its scope and format problems (2 Dec)
    const rv = parse(
      await reviewOnce("reason").catch((e) => {
        console.log(`[prd] self-review: the reason tier did not answer (${clip((e as Error).message, 120)}) — trying the fast tier`);
        return reviewOnce("fast");
      }),
    );
    const byId = new Map(cases.map((c) => [c.id, c]));
    const byRule = new Map(rules.map((r) => [r.id, r]));
    const drop = new Set<string>();
    const why = new Map<string, string>();
    /** cases the review merged into another: their content lives on there, so no guard brings them back */
    const mergedAway = new Set<string>();
    const field = (v: unknown) => (cellText(v) ? cellText(v) : undefined);
    for (const e of Array.isArray(rv?.edits) ? rv.edits : []) {
      const c = byId.get(str(e?.id));
      if (!c) continue;
      const act = str(e?.action).toLowerCase();
      if (act === "remove") {
        log.push(`review removed ${c.id} "${c.scenario}": ${clip(e?.reason, 160)}`);
        why.set(c.id, str(e?.reason));
        drop.add(c.id);
        reviewed++;
        continue;
      }
      // SPLIT (11 Dec): a case with more than 3 checks or two sides becomes several, in run order, in its place
      if (act === "split") {
        const into = (Array.isArray(e?.into) ? e.into : []).filter((x: any) => str(x?.title) && compactSteps(x?.steps).length);
        if (into.length < 2) continue;
        const parts: RunCase[] = into.map((x: any, j: number) => ({
          ...c,
          id: `${c.id}-${j + 1}`,
          scenario: plain(lineText(x.title)),
          steps: compactSteps(x.steps),
          expected: plain(field(x.expected) ?? ""),
          testData: field(x.testData) ?? c.testData,
          preconditions: field(x.preconditions) ?? c.preconditions,
          type: TYPES_ALL.has(str(x.type)) ? (str(x.type) as RunCase["type"]) : c.type,
          priority: /^P[012]$/.test(str(x.priority)) ? (str(x.priority) as RunCase["priority"]) : c.priority,
          qaComment: field(x.qaComment),
          prdRef: lineText(x.prdRef) || c.prdRef,
          knownRef: lineText(x.knownRef) || c.knownRef,
          side: lineText(x.side) || undefined,
          harness: lineText(x.harness) || undefined,
          ...(lineText(x.page) ? { page: lineText(x.page) } : {}),
          ...(lineText(x.component) ? { component: lineText(x.component) } : {}),
          ...(lineText(x.user) ? { user: lineText(x.user) } : {}),
          ...(lineText(x.description) ? { description: lineText(x.description) } : {}),
        }));
        cases.splice(cases.indexOf(c), 1, ...parts);
        for (const p of parts) byId.set(p.id, p);
        drop.delete(c.id);
        log.push(`review split ${c.id} "${c.scenario}" into ${parts.length}: ${clip(e?.reason, 160)}`);
        reviewed++;
        continue;
      }
      if (act === "rewrite" || act === "merge") {
        const steps = compactSteps(e?.steps);
        Object.assign(c, {
          ...(field(e?.title) ? { scenario: plain(lineText(e.title)) } : {}),
          ...(steps.length ? { steps } : {}),
          ...(field(e?.expected) ? { expected: plain(field(e?.expected)!) } : {}),
          ...(field(e?.testData) ? { testData: field(e?.testData) } : {}),
          ...(field(e?.preconditions) ? { preconditions: field(e?.preconditions) } : {}),
          ...(TYPES_ALL.has(str(e?.type)) ? { type: str(e?.type) as RunCase["type"] } : {}),
          ...(field(e?.qaComment) ? { qaComment: field(e?.qaComment) } : {}),
          ...(field(e?.prdRef) ? { prdRef: lineText(e.prdRef) } : {}),
          ...(e?.knownRef !== undefined ? { knownRef: lineText(e.knownRef) || undefined } : {}),
          ...(lineText(e?.side) ? { side: lineText(e.side) } : {}),
          ...(e?.harness !== undefined ? { harness: lineText(e.harness) || undefined } : {}),
        });
        if (act === "merge") {
          const merged = (Array.isArray(e?.drop) ? e.drop : []).map((x: unknown) => str(x)).filter((x: string) => byId.has(x) && x !== c.id);
          for (const d of merged) {
            log.push(`review merged ${d} "${byId.get(d)!.scenario}" into ${c.id}: ${clip(e?.reason, 160)}`);
            drop.add(d);
            mergedAway.add(d);
            // the merged case confirms what the dropped one did
            const kRefs = [...new Set([...(c.knownRef ?? "").split(/[,\s]+/), ...(byId.get(d)!.knownRef ?? "").split(/[,\s]+/)].filter((x) => /^K\d+$/i.test(x)))];
            if (kRefs.length) c.knownRef = kRefs.join(", ");
            const from = byId.get(d)!;
            // the merged case may prove both sides' rules and PRD cases (settle() keeps only what it asserts)
            const rs = new Set([...rulesIn(c.sourceStep), ...rulesIn(from.sourceStep)]);
            c.sourceStep = `PRD ${[...rs].join(", ")}${c.sourceStep.includes("·") ? ` ·${c.sourceStep.split("·").slice(1).join("·")}` : ""}`;
            const refs = new Set([...(c.prdRef ?? "").split(/[,·]\s*/), ...(from.prdRef ?? "").split(/[,·]\s*/)].map((x) => x.trim()).filter((x) => /^[A-Z][A-Z0-9]*[_-]\d+$/.test(x)));
            if (refs.size) c.prdRef = [...refs].join(", ");
          }
        }
        reviewed++;
      }
    }
    // never lose the only case that realises a PRD case id, or the only case for a product rule (2 Dec: the review
    // dropped "each eligible status" and "another account unaffected" for want of fixtures — B2 says describe them)
    const before = gapsOf(cases.filter((c) => !drop.has(c.id))).missingCases.map((p) => p.id);
    const had = gapsOf(cases).missingCases.map((p) => p.id);
    for (const id of before.filter((x) => !had.includes(x))) {
      const keep = cases.find((c) => drop.has(c.id) && !mergedAway.has(c.id) && (c.prdRef ?? "").includes(id));
      if (keep) {
        drop.delete(keep.id);
        log.push(`${keep.id}: kept although the review removed it — the only case for ${id}`);
      }
    }
    // … or the only case confirming a known-behaviour item (2 Dec: the stale-page Release Bug-confirm was removed)
    const knownList = prd.known ?? [];
    const openBefore = new Set(unconfirmedKnown(knownList, cases));
    const kept = () => cases.filter((c) => !drop.has(c.id));
    for (const k of unconfirmedKnown(knownList, kept()).filter((x) => !openBefore.has(x))) {
      const back = cases.find((c) => drop.has(c.id) && !mergedAway.has(c.id) && !unconfirmedKnown(knownList, [...kept(), c]).includes(k));
      if (back) {
        drop.delete(back.id);
        log.push(`${back.id}: kept although the review removed it — the only case confirming a known item`);
      }
    }
    const coveredBy = (set: RunCase[]) => new Set(coverRules(rules, set).filter((x) => x.cases.length).map((x) => x.rule.id));
    const nowCovered = coveredBy(cases.filter((c) => !drop.has(c.id)));
    for (const c of cases.filter((x) => drop.has(x.id) && !mergedAway.has(x.id))) {
      const sole = rulesIn(c.sourceStep).filter((id) => !nowCovered.has(id) && byRule.get(id) && !isProcessRule(byRule.get(id)!) && asserts(byRule.get(id)!, c) >= 0.34);
      // the review's own reason can be scope: an unreachable state or an out-of-scope feature stays removed
      if (sole.length && !OUT_OF_SCOPE.test(`${c.scenario} ${c.expected}`) && !/\b(out of scope|outside (?:this|the)|unreachable|cannot be reached|never (?:been|reached))\b/i.test(why.get(c.id) ?? "")) {
        drop.delete(c.id);
        sole.forEach((id) => nowCovered.add(id));
        log.push(`${c.id}: kept although the review removed it — the only case asserting ${sole.join(", ")}`);
      }
    }
    cases = cases.filter((c) => !drop.has(c.id));
    for (const q of Array.isArray(rv?.openQuestions) ? rv.openQuestions : []) if (str(q)) openQuestions.push(str(q));
    const offered = Array.isArray(rv?.edits) ? rv.edits.length : 0;
    console.log(`[prd] self-review: ${offered} edit(s) offered, ${reviewed} applied (${drop.size} removed), ${Array.isArray(rv?.openQuestions) ? rv.openQuestions.length : 0} open question(s)${!rv ? " — the review answer could not be read" : ""}`);
  } catch (e) {
    console.log(`[prd] the self-review did not run: ${clip((e as Error).message, 160)}`);
  }
  // the PRD's scoped data rule, on every case that realises one of its PRD cases
  for (const d of scopedDataRules(rules, (prd.prdCases ?? []).map((p) => p.id))) {
    for (const c of cases.filter((k) => d.ids.some((id) => (k.prdRef ?? "").includes(id)))) {
      // already there in the model's words: a DB line that names the rule's own column(s)
      const cols = d.rule.text.match(/\b[a-z]+_[a-z_]+\b/g) ?? [];
      if (/\bDB \(dev check\)/.test(c.expected) && cols.every((col) => c.expected.includes(col))) continue;
      if (!c.expected.includes(d.line)) c.expected = `${c.expected}\n${d.line}`;
      log.push(`${c.id}: ${d.rule.id} added as "DB (dev check)"`);
    }
  }
  // … and again after the gap pass and the review, which can bring a per-variant copy back
  const twice = collapseVariants(cases);
  cases = twice.cases;
  log.push(...twice.log);
  // every "for each" variant gets the same checks (GEMSL 9): a check most variants have joins the missing one
  let parityGaps: string[] = [];
  if (!skip("parity")) {
    const par = variantParity(cases);
    cases = par.cases;
    log.push(...par.log);
    parityGaps = par.gaps;
  }
  // at most 5 variants in one case: split by group (auction 15)
  if (!skip("variantcap")) {
    const vc = capVariants(cases);
    cases = vc.cases;
    log.push(...vc.log);
  }
  // "the same for all" on two different accounts, not two tabs of one (auction 19)
  if (!skip("accounts")) {
    const ac = twoAccounts(cases);
    cases = ac.cases;
    log.push(...ac.log);
  }
  // every notification the PRD lists, for each recipient: what the gap pass left goes into the case that triggers it (auction 20)
  if (!skip("notify")) {
    const nt = assertNotifications(rules, cases);
    cases = nt.cases;
    log.push(...nt.log);
    if (nt.open.length) log.push(`notifications no case triggers: ${nt.open.join(" · ")}`);
  }
  // no client, tenant or org the PRD does not name (auction 18)
  if (!skip("invented")) {
    const io = dropInventedOrgs(cases, prd.text);
    cases = io.cases;
    log.push(...io.log);
  }
  const mapped = await mapRules(prd, cases, ruleLines).catch((e) => {
    console.log(`[prd] the rule map did not run (${clip((e as Error).message, 120)}) — rules kept by word overlap`);
    return undefined;
  });
  // a rule that names one of the PRD's own cases ("In AMD_006, the Versions list grows by one") is asserted by the case
  // that realises that PRD case, when the case's words carry any of it (2 Dec: the mapper missed AMD_006 in a merged case)
  if (mapped)
    for (const c of cases)
      for (const r of rules.filter((x) => !isProcessRule(x))) {
        const named = r.text.toUpperCase().match(/\b[A-Z][A-Z0-9]*[_-]\d+\b/g) ?? [];
        const list = mapped.get(c.id) ?? [];
        if (named.length && named.every((id) => (c.prdRef ?? "").includes(id)) && !list.includes(r.id) && asserts(r, c) >= 0.2) mapped.set(c.id, [...list, r.id]);
      }
  cases = renumber(cases.map((c) => settle(prd, c, log, true, mapped?.get(c.id))));
  // priorities by what each case protects, the core above its edges, P0 kept to ~25% (15 Dec)
  // the coverage map from what the cases DO: a rule no case claims, exercised in some case's steps (15 Dec; GEMSL 12)
  if (!skip("coverage")) {
    const cov = coverFromContent(rules, cases);
    cases = cov.cases;
    log.push(...cov.log);
  }
  // runnable without developer help, no harness twins, title and notes agreeing (15 Dec; GEMSL 10)
  if (!skip("runnability")) {
    const run = settleRunnability(cases);
    cases = renumber(run.cases);
    log.push(...run.log);
    if (run.rejected.length) log.push(`REJECTED, title and notes still disagree: ${run.rejected.join(" · ")}`);
  }
  // reference data nobody has: one BLOCKED case per missing input, the others free of it (15 Dec)
  if (!skip("reference")) {
    const ref = blockedOnReference(cases);
    cases = ref.cases;
    log.push(...ref.log);
    openQuestions.push(...ref.questions);
  }
  // plain sorting is the feature working: Positive, not Edge (GEMSL 11) — before priorities, which read the type
  if (!skip("sorting")) {
    const so = settleSorting(cases);
    cases = so.cases;
    log.push(...so.log);
  }
  if (!skip("priority")) {
    const pri = settlePriorities(cases);
    cases = pri.cases;
    log.push(...pri.log);
  }
  // isolation, races, money validation, critical regression and E2E paths are P0 whatever the cap (auction 21)
  if (!skip("floor")) {
    const fl = priorityFloor(cases);
    cases = fl.cases;
    log.push(...fl.log);
  }
  // no placeholder in an expected result; what the PRD does not give goes to the open questions (GEMSL 13)
  if (!skip("concrete")) {
    const con = concreteExpected(cases);
    cases = con.cases;
    log.push(...con.log);
    openQuestions.push(...con.questions);
  }
  // the output check: no mask (••••) or lost glyph (■) in an expected result (auction 17)
  let maskedLeft: string[] = [];
  if (!skip("masked")) {
    const um = unmask(cases);
    cases = um.cases;
    log.push(...um.log);
    openQuestions.push(...um.questions);
    maskedLeft = um.rejected;
    if (maskedLeft.length) log.push(`REJECTED, a masked value is left in the expected result: ${maskedLeft.join(" · ")}`);
  }
  // a question that only restates a known-behaviour item is not open (2 Dec: "the Cancelled path cannot be exercised")
  const knownLines = new Set((prd.known ?? []).map(lineText));
  openQuestions = dedupeQuestions([...(prd.known ?? []), ...openQuestions]).filter((q) => !knownLines.has(q));
  const left = gapsOf(cases);
  const stillBad = cases.filter((c) => formatIssues(c).length);
  if (log.length) console.log(`[prd] checker:\n  ${log.join("\n  ")}`);
  const notes = [
    empty ? `${empty} of ${scenarios.length} scenarios came back without test cases — “Write again” tries them again.` : "",
    gapCount ? `${gapCount} case${gapCount === 1 ? "" : "s"} added for PRD cases or rules the first pass missed.` : "",
    parityGaps.length ? `Same checks for every variant: ${parityGaps.length} added (${parityGaps.slice(0, 4).join("; ")}${parityGaps.length > 4 ? "; …" : ""}) — confirm they apply.` : "",
    reviewed ? `Self-review changed ${reviewed} case${reviewed === 1 ? "" : "s"}.` : "",
    maskedLeft.length ? `Masked values left in ${maskedLeft.join(", ")} — the exact values are in the open questions.` : "",
    left.missingCases.length ? `Not realised yet: ${left.missingCases.map((p) => p.id).join(", ")}.` : "",
    stillBad.length ? `${stillBad.length} case${stillBad.length === 1 ? "" : "s"} still outside the compact format: ${stillBad.map((c) => `${c.id} (${formatIssues(c).join("; ")})`).join(" · ")}.` : "",
  ].filter(Boolean);
  return { cases, note: notes.join(" ") || undefined, openQuestions };
}
/** What the review may always remove, sole coverage or not: things outside a change's scope (2 Dec). */
const OUT_OF_SCOPE = /\b(vendor sync|contract amendment|status codes?|sql|query|time ?zone|ist conversion)\b/i;
const TYPES_ALL = new Set(["Positive", "Negative", "Edge", "Boundary", "Regression", "Integration", "Security", "Performance", "Bug-confirm", "Observation"]);

/** Plain words: a library case's "<feature> behaves as the workbook states: "…"" is only the quoted result. */
export function plain(t: string): string {
  const m = t.match(/behaves as the workbook states:?\s*["“]?([\s\S]*?)["”]?\s*$/i);
  return cellText(m ? m[1] : t);
}

/** Which rules the cases prove: every rule, the cases that assert it, their types and the label made from them. */
export function coverageOf(prd: PrdDoc, cases: Array<{ id: string; sourceStep?: string; type?: string }>) {
  return coverRules(prd.features.flatMap((f) => f.rules), cases).map((x) => ({ ...x, rule: x.rule as PrdRule }));
}

const answer = (prd: PrdDoc) => {
  const set = loadSet(prd.key);
  // a set saved before 2 Dec may hold numbered steps or an object as test data: shown and exported clean
  const cases = (set?.cases ?? []).map((c) => ({ ...c, steps: cleanSteps(c.steps), testData: cellText(c.testData) }));
  const { text: _t, ...rest } = prd;
  return { prd: { ...rest, openQuestions: dedupeQuestions(rest.openQuestions ?? []) }, cases, coverage: coverageOf(prd, cases), savedAt: set?.updatedAt };
};

/**
 * The tester's review applied to a fresh write (learn/caseFeedback.ts): a case they rejected stays out, one they
 * reworded takes their words, one repeating a case they added stays out, and every case they added is put back —
 * with its result when it was run. The model was told the same; this makes sure.
 */
export function applyReview(cases: RunCase[], review: Feedback, old: KeptCase[] = []): { cases: KeptCase[]; said: string } {
  const left: string[] = [];
  let reworded = 0, dupes = 0;
  const out: KeptCase[] = [];
  for (const c of cases) {
    const j = judge(review, c.scenario);
    if (j.rejected) { left.push(c.scenario); continue; }
    if (j.repeatsAdded) { dupes++; continue; }
    if (j.edited?.now?.title) {
      reworded++;
      out.push({ ...c, scenario: j.edited.now.title, expected: j.edited.now.expected || c.expected, editedFrom: { scenario: j.edited.title, expected: j.edited.expected ?? "" } });
      continue;
    }
    out.push(c);
  }
  // a reworded case the fresh write did not bring back in either wording (15 Dec live check: the writer wrote its
  // own third version) is put back in the tester's words, beside the added ones
  const lostEdits = review.own.filter((x) => x.kind === "edited" && x.case && x.now?.title && !out.some((c) => c.editedFrom?.scenario === x.title || c.scenario === x.now!.title));
  for (const e of lostEdits) {
    const k = e.case as any;
    const ran = old.find((o) => o.scenario === e.now!.title && o.testedAt);
    out.push({
      id: "TC-000", module: str(k.module) || cases[0]?.module || "", feature: str(k.feature), scenario: e.now!.title,
      preconditions: cellText(k.preconditions), steps: cleanSteps(k.steps), testData: cellText(k.testData), expected: cellText(e.now!.expected || k.expected),
      priority: ["P0", "P1", "P2"].includes(k.priority) ? k.priority : "P1", type: TYPES_ALL.has(k.type) ? k.type : "Positive", layer: k.layer === "API" ? "API" : "UI",
      ...(str(k.side) ? { side: str(k.side) } : {}),
      sourceStep: "reworded by the tester", status: "Suggested", automated: "",
      scenarioId: "TS-98", scenarioTitle: "Cases you reworded", scenarioCovers: "", scenarioCategory: "",
      editedFrom: { scenario: e.title, expected: e.expected ?? "" },
      ...(ran ? { status: ran.status, why: ran.why, runId: ran.runId, testedAt: ran.testedAt, review: ran.review } : {}),
    });
    reworded++;
  }
  const added = review.own.filter((x) => x.kind === "added" && x.case);
  for (const a of added) {
    const k = a.case as any;
    const ran = old.find((o) => o.addedId === a.addedId);
    out.push({
      id: "TC-000", module: str(k.module) || cases[0]?.module || "", feature: str(k.feature), scenario: a.title,
      preconditions: cellText(k.preconditions), steps: cleanSteps(k.steps), testData: cellText(k.testData), expected: cellText(k.expected ?? a.expected),
      priority: ["P0", "P1", "P2"].includes(k.priority) ? k.priority : "P1", type: TYPES_ALL.has(k.type) ? k.type : "Positive", layer: k.layer === "API" ? "API" : "UI",
      ...(str(k.side) ? { side: str(k.side) } : {}),
      sourceStep: "added by the tester", status: "Suggested", automated: "",
      scenarioId: "TS-99", scenarioTitle: "Cases you added", scenarioCovers: "", scenarioCategory: "",
      origin: "tester", addedId: a.addedId,
      ...(ran?.testedAt ? { status: ran.status, why: ran.why, runId: ran.runId, testedAt: ran.testedAt, review: ran.review } : {}),
    });
  }
  return { cases: out, said: sayApplied(left, reworded, added.length, dupes) };
}

/** Write (again) and keep: the cases already run keep their result; the tester's review is applied. */
async function writeAndKeep(prd: PrdDoc): Promise<number> {
  const review = feedbackFor(prd.key, prd.module);
  const { cases: fresh, note: written, openQuestions } = await writeCases(prd, review);
  prd.openQuestions = openQuestions;
  const was = loadSet(prd.key);
  const { cases, said } = applyReview(fresh, review, was?.cases);
  if (said) console.log(`[prd] ${prd.name}: ${said}`);
  const note = [said, written].filter(Boolean).join(" ") || undefined;
  const now = new Date().toISOString();
  // the tester's own cases are put back by applyReview (with their result), so carryOver must not add them twice
  const oldOnes = (was?.cases ?? []).filter((o) => o.origin !== "tester");
  saveSet({ key: prd.key, runIds: [], ask: `PRD: ${prd.name}`, source: "prd", note, createdAt: was?.createdAt ?? now, updatedAt: now, cases: renumber(was ? carryOver(cases, oldOnes) : cases) });
  prd.updatedAt = now;
  prd.note = note;
  savePrd(prd);
  return cases.length;
}

export const handle: RouteHandler = async (ctx) => {
  if (ctx.path !== "/api/prd") return false;
  const q = new URL(ctx.req.url ?? "/", "http://spine").searchParams;
  if (ctx.req.method === "GET") {
    const id = safeId(q.get("id"));
    if (!id) {
      ctx.json({
        prds: listPrds().map((p) => {
          const set = loadSet(p.key);
          const n = set?.cases.length ?? 0;
          const ran = set?.cases.filter((c) => /^(pass|fail)/i.test(c.status)).length ?? 0;
          return { id: p.id, key: p.key, name: p.name, fileName: p.fileName, company: p.company, companyId: p.companyId, module: p.module, createdAt: p.createdAt, updatedAt: set?.updatedAt ?? p.updatedAt, rules: p.features.reduce((s, f) => s + f.rules.length, 0), cases: n, ran };
        }),
      });
      return true;
    }
    const prd = loadPrd(id);
    if (!prd) return ctx.json({ error: "no such PRD" }, 404), true;
    ctx.json(answer(prd));
    return true;
  }
  if (ctx.req.method === "DELETE") {
    const id = safeId(q.get("id"));
    const prd = id ? loadPrd(id) : undefined;
    if (!id || !prd) return ctx.json({ error: "no such PRD" }, 404), true;
    for (const f of [join(PRD_DIR, `${id}.json`), join(DATA, "run-cases", `${prd.key}.json`)]) if (existsSync(f)) unlinkSync(f);
    ctx.json({ ok: true });
    return true;
  }
  if (ctx.req.method !== "POST") return ctx.json({ error: "GET, POST or DELETE" }, 405), true;

  const started = Date.now();
  const took = () => `${Math.round((Date.now() - started) / 1000)}s`;
  const b = await ctx.body();
  const fileText = (): string => {
    if (typeof b?.fileBase64 === "string" && b.fileBase64.length) {
      const bytes = Buffer.from(b.fileBase64.replace(/^data:[^;]+;base64,/, ""), "base64");
      if (bytes.length > 25 * 1024 * 1024) throw Object.assign(new Error("the file is over 25 MB"), { status: 413 });
      return textOf(str(b?.fileName) || "prd.txt", bytes);
    }
    return String(b?.text ?? "");
  };

  // The same PRD, written again: the cases already run keep their result. With reread, the file is read again first
  // (its rules, test data and own cases too) — for a PRD read before the reader kept tables (2 Dec).
  if ((b?.again || b?.reread) && safeId(b.id)) {
    const prd = loadPrd(b.id);
    if (!prd) return ctx.json({ error: "no such PRD" }, 404), true;
    try {
      if (b?.reread) {
        const text = tidyText(fileText()) || prd.text;
        const s = await structure(text.slice(0, MAX_PRD_CHARS));
        Object.assign(prd, { text, chars: text.length, ...s, fileName: str(b?.fileName) || prd.fileName });
        console.log(`[prd] ${prd.name}: read again — ${prd.features.reduce((n, f) => n + f.rules.length, 0)} rule(s), ${prd.testData?.length ?? 0} test-data line(s), ${prd.prdCases?.length ?? 0} PRD case(s)`);
      }
      const n = await writeAndKeep(prd);
      console.log(`[prd] ${prd.name}: ${n} case(s) written again in ${took()}`);
      ctx.json(answer(prd));
    } catch (e) {
      ctx.json({ error: `the cases could not be written again: ${clip((e as Error).message, 200)}` }, (e as any)?.status ?? 502);
    }
    return true;
  }

  const name = str(b?.name);
  const fileName = str(b?.fileName);
  let text = "";
  try {
    text = fileText();
  } catch (e) {
    return ctx.json({ error: `the file could not be read: ${clip((e as Error).message, 200)}` }, (e as any)?.status ?? 400), true;
  }
  text = tidyText(text);
  if (text.length < 200) return ctx.json({ error: text.length ? "that is too short to be a PRD (under 200 characters of text came out of it)" : "no text came out of the document — a scanned PDF has none; paste the text instead" }, 400), true;

  const id = `prd-${Date.now().toString(36)}`;
  const now = new Date().toISOString();
  let prd: PrdDoc;
  try {
    const s = await structure(text.slice(0, MAX_PRD_CHARS));
    prd = { id, key: id, name: name || fileName.replace(/\.[a-z0-9]+$/i, "") || s.module || "PRD", fileName: fileName || undefined, companyId: Number(b?.companyId) || null, company: str(b?.company) || undefined, createdAt: now, updatedAt: now, chars: text.length, text, ...s };
  } catch (e) {
    return ctx.json({ error: `the PRD could not be read into rules: ${clip((e as Error).message, 200)}` }, 502), true;
  }
  console.log(`[prd] ${prd.name}: ${prd.features.reduce((n, f) => n + f.rules.length, 0)} rule(s) in ${prd.features.length} feature(s), ${prd.testData?.length ?? 0} test-data line(s), ${prd.prdCases?.length ?? 0} PRD case(s) read in ${took()} — writing the cases`);
  try {
    const { cases, note, openQuestions } = await writeCases(prd, feedbackFor(prd.key, prd.module));
    prd.note = note;
    prd.openQuestions = openQuestions;
    savePrd(prd);
    saveSet({ key: prd.key, runIds: [], ask: `PRD: ${prd.name}`, source: "prd", note, createdAt: now, updatedAt: now, cases });
    console.log(`[prd] ${prd.name}: ${cases.length} case(s) written in ${took()}${note ? ` — ${note}` : ""}`);
    ctx.json(answer(prd));
  } catch (e) {
    // The rules were read: keep them, so "Write again" can try the cases without re-reading the file.
    prd.note = `the cases could not be written (${clip((e as Error).message, 160)}) — press Write again`;
    savePrd(prd);
    ctx.json({ ...answer(prd), error: prd.note }, 502);
  }
  return true;
};
