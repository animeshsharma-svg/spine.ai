/**
 * THE TEXT OF A WRITTEN TEST CASE, KEPT WHOLE (Aanya, 2 Dec: the a client duplicate-amendment sheet ended cells
 * mid-word — "version statuse", "exactly “An" — showed "[object Object]" as test data, and numbered steps twice).
 *
 * Pure functions, no I/O, shared by the PRD writer (routes/prd.ts) and the run-cases store (routes/runCases.ts):
 *
 *  - cellText     any value as readable text, never sliced; an object is "key: value" lines, not "[object Object]"
 *  - stepText     one step without the number the model already put in front ("1. 1. Sign in" came from that)
 *  - compactSteps the team's compact steps: no bookkeeping step ("record Pass/Fail", "note it in Remarks"),
 *                 no "Sign in" step unless the role changes inside the case
 *  - settleType   Bug-confirm only for a tracked defect or a PRD "known behaviour"; a block / error / nothing-created
 *                 case is Negative; "unchanged elsewhere" is Regression
 *  - coverageOf   the coverage label from the types of the cases that really assert the rule; process rules are N/A
 *  - dedupeQuestions, renumber, formatIssues, htmlToText (Word tables kept as rows, merged cells carried down)
 *
 * A length limit, where one is wanted, is asked of the model when it writes (see the prompts in prd.ts). Nothing
 * here cuts text: a cell that differs from its source is a bug (scripts/prd-unit-tests.ts checks it).
 */

// ── whole text ──────────────────────────────────────────────────────────────

const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** "poNumber" / "po_number" → "PO number"-ish label for a key: spaces, first letter up, the rest as written. */
function keyLabel(k: string): string {
  const s = k.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : k;
}

/** One line of text: inner whitespace collapsed, nothing cut. */
export function lineText(v: unknown): string {
  return cellText(v).replace(/\s+/g, " ").trim();
}

/**
 * Any value as the text a tester reads, whole:
 *  - a string: spaces and tabs collapsed per line, blank lines dropped, line breaks kept
 *  - an array: one item per line (each item as its own text)
 *  - an object: "Key: value" per line; a nested object or array goes inline as "a; b"
 * Never "[object Object]", never sliced.
 */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string")
    return v
      .replace(/\r/g, "")
      .split("\n")
      .map((l) => l.replace(/[ \t\f\v ]+/g, " ").trim())
      .filter(Boolean)
      .join("\n");
  if (typeof v === "number" || typeof v === "boolean" || typeof v === "bigint") return String(v);
  if (Array.isArray(v)) return v.map((x) => (isPlainObject(x) ? inlineObject(x) : cellText(x))).filter(Boolean).join("\n");
  if (isPlainObject(v))
    return Object.entries(v)
      .map(([k, x]) => {
        const val = isPlainObject(x) ? inlineObject(x) : Array.isArray(x) ? x.map((y) => (isPlainObject(y) ? inlineObject(y) : lineText(y))).filter(Boolean).join("; ") : lineText(x);
        return val ? `${keyLabel(k)}: ${val}` : "";
      })
      .filter(Boolean)
      .join("\n");
  return String(v);
}
function inlineObject(o: Record<string, unknown>): string {
  return Object.entries(o)
    .map(([k, x]) => {
      const val = isPlainObject(x) ? inlineObject(x) : Array.isArray(x) ? x.map(lineText).filter(Boolean).join(", ") : lineText(x);
      return val ? `${keyLabel(k)}: ${val}` : "";
    })
    .filter(Boolean)
    .join("; ");
}

// ── steps ───────────────────────────────────────────────────────────────────

/** Leading "1. ", "2) ", "Step 3: ", "1. 1. " — however many — but never "1.5 kg" or "45-line". */
const LEADING_NUMBER = /^\s*(?:(?:step\s*)?\d{1,3}\s*[.):](?!\d)\s*)+/i;

/** One step as one line, without any number in front: the exporter numbers it once. */
export function stepText(v: unknown): string {
  return lineText(v).replace(LEADING_NUMBER, "").trim();
}

/** "1. a\n2. b" — numbered once, whatever the steps already carried. */
export function numberSteps(steps: unknown): string {
  const list = Array.isArray(steps) ? steps : steps == null ? [] : [steps];
  return list.map(stepText).filter(Boolean).map((s, i) => `${i + 1}. ${s}`).join("\n");
}

/** Steps as a clean list: no numbers, no empties. */
export function cleanSteps(steps: unknown): string[] {
  const list = Array.isArray(steps) ? steps : steps == null ? [] : [steps];
  return list.map(stepText).filter(Boolean);
}

const SIGN_IN = /^(?:sign|log)\s?(?:in|on)\b/i;
/** A step that is only paperwork: the tester's Result / Remarks columns are not product steps. */
const BOOKKEEPING = /^(?:record|note|mark|log|write(?: down)?|fill in|enter|capture)\b[^.]*\b(?:pass\s*(?:\/|or)\s*fail|the result|results?\b|remarks)\b[^.]*\.?$/i;
/** "… and record the text in Remarks" / "Record it in AMD_003 Remarks." inside a step that does something else. */
const BOOKKEEPING_CLAUSE = /(?:[,;]\s*|\.\s+|\s+and\s+)(?:then\s+)?(?:record|note|write(?: down)?|enter|mark)\b[^.;]*\b(?:remarks|pass\s*(?:\/|or)\s*fail|the result)\b[^.;]*[.;]?/gi;

/**
 * The team's compact steps (Aanya, 2 Dec): no "Record Pass/Fail" step, no "note it in AMD_003 Remarks", no
 * "Sign in" step unless the role changes inside the case (then every sign-in stays, so the switch is visible).
 */
export function compactSteps(steps: unknown): string[] {
  let out = cleanSteps(steps)
    .map((s) => s.replace(BOOKKEEPING_CLAUSE, ".").replace(/\.\.+$/, ".").replace(/\s+\./g, ".").trim())
    .filter((s) => s && !BOOKKEEPING.test(s));
  const signIns = out.filter((s) => SIGN_IN.test(s));
  if (signIns.length === 1) {
    out = out
      .map((s) => {
        if (!SIGN_IN.test(s)) return s;
        // "Sign in as the buyer. Open the PO" → "Open the PO"; a step that is only the sign-in goes
        const rest = s.replace(/^[^.]*\.\s*/, "");
        return rest === s ? "" : rest;
      })
      .filter(Boolean)
      .map((s) => s[0].toUpperCase() + s.slice(1));
  }
  return out;
}

// ── words ───────────────────────────────────────────────────────────────────

const STOP = new Set(
  "the and with from into that this then after when their them its for not are was has have can still must should would will shall does each every only also than what which while where there these those been being about over under your they a an of to in on at by is it as or be no any all one two because does doesn since although even though anyway may might".split(" "),
);
/** A light stem, so "created" / "creates" / "create" and "versions" / "version" meet. */
const stem = (w: string) => (w.length > 3 && !/\d/.test(w) ? w.replace(/(?:ing|ed|es|e|s)$/, "") : w);
/** The words that carry meaning: 3+ letters (ids like amd_003 kept), stopwords out, lightly stemmed. */
export function contentWords(t: string): Set<string> {
  return new Set(
    (String(t ?? "").toLowerCase().match(/[a-z][a-z0-9_]{2,}|\d{3,}/g) ?? [])
      .filter((w) => !STOP.has(w))
      .map(stem),
  );
}
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;

// ── type ────────────────────────────────────────────────────────────────────

export type CaseType = "Positive" | "Negative" | "Edge" | "Boundary" | "Regression" | "Integration" | "Security" | "Performance" | "Bug-confirm" | "Observation";

/** A tracked defect id: JIRA-style KEY-123 or BUG-12 — not a case, scenario, rule or PR number. */
const BUG_ID = /\b(?!(?:TC|TS|PR|AMD|R)-)(?:[A-Z][A-Z0-9]{1,9}-\d{1,6}|BUG[-_ ]?\d{1,6})\b/;
/** A known item that only says another outcome is accepted ("which is still a Pass"). */
export const ACCEPTED_OUTCOME = /\b(?:is|are) (?:also |still )?(?:a )?pass\b|\bacceptable result\b/i;
/** "something else stays as it was": the shape of a regression case and of a known item that is one */
const UNCHANGED = /\b(unchanged|not affected|unaffected|exactly as before|behaves? (?:exactly )?as before|remain unchanged|other actions?|other accounts?)\b/i;
/** Strong enough to turn a Positive into a Regression: "as before" alone is not ("amending again is allowed as before"). */
const REGRESSION_STRONG = /\b(not affected|unaffected|other actions?|other accounts?|outside amend\w*)\b/i;
const REGRESSION_WORDS = /\b(unchanged|as before|exactly as before|still works?|not affected|unaffected|behaves? (?:exactly )?as before|other actions?|outside amend|never appears?)\b/i;
/** A refusal: something blocked, an error shown, nothing created. "No error" is the opposite and is taken out first. */
const BLOCK_WORDS =
  /\b(nothing (?:else |extra |new )?(?:is )?(?:created|added)|(?:adds|creates) nothing|(?:adds|creates) no (?:new |additional |extra |second )?versions?|(?:still )?(?:has|contains) only one (?:new |additional )?version|only one additional version|no (?:new|second|extra|additional|third) version|never (?:creates )?a second|not created|(?:is |are )?blocked|blocks|refused|denied|not allowed|is rejected with|cannot be|can't be)\b|\b(?:error|message|warning|toast)\b[^.]{0,30}["“]/i;
const NOT_AN_ERROR = /\b(?:no|without(?: an?)?|never an?) (?:error|message)s?\b/gi;
/** A sentence that says the new refusal does NOT happen ("Neither … nor … appears / blocks the clicks"). */
// to the end of the line: the quoted messages inside carry their own full stops ("being amended. Please wait")
const NOT_A_REFUSAL = /(?:^|\n|[.;]\s+)\s*(?:neither|nor)\b[^\n]*|\b(?:is|are|was) not blocked\b|\bdoes not block\b/gi;

/**
 * The type the team's rules give (Aanya, 2 Dec):
 *  Positive = a valid flow succeeds · Negative = the action is blocked / an error shows / nothing is created ·
 *  Boundary = limits and edges · Regression = an unrelated feature unchanged ·
 *  Bug-confirm ONLY for a known, tracked defect (a bug id) or an item under the PRD's "Known behaviour".
 * Returns the settled type and, when it changed, why.
 */
/** "K2" / "K2, K4" → [1, 3]: the known items a case says it confirms (the model cites them since 2 Dec). */
export const knownRefs = (ref: unknown, n: number) =>
  [...new Set((String(ref ?? "").toUpperCase().match(/\bK(\d{1,2})\b/g) ?? []).map((k) => Number(k.slice(1)) - 1))].filter((i) => i >= 0 && i < n);

export function settleType(c: { type?: string; scenario?: string; title?: string; expected?: string; qaComment?: string; knownRef?: string }, known: string[] = []): { type: CaseType; why?: string } {
  const type = (c.type ?? "Positive") as CaseType;
  const title = c.scenario ?? c.title ?? "";
  const asserts = `${title} ${c.expected ?? ""}`;
  const all = `${asserts} ${c.qaComment ?? ""}`;
  // Bug-confirm ONLY for a tracked defect with a bug id (Aanya, 11 Dec). A case confirming the PRD's documented
  // "known behaviour / not a bug" keeps the type of what it asserts and is tagged [known-behaviour] instead — the
  // documented behaviour is the Pass, it is never logged as a defect.
  if (type === "Bug-confirm") {
    if (BUG_ID.test(all)) return { type };
    const cited = knownRefs(c.knownRef, known.length).map((i) => known[i]);
    // citing a known item that is itself "X stays unchanged" (Invoice / GRN, 2 Dec) makes the Regression case
    if (cited.length && cited.every((k) => UNCHANGED.test(k) && !ACCEPTED_OUTCOME.test(k))) return { type: "Regression", why: "the known item it cites is \"something else stays unchanged\" → Regression" };
    const now = inferType(asserts);
    const cites = cited.length > 0 || KNOWN_TAG.test(c.qaComment ?? "");
    return { type: now, why: cites ? `a documented known behaviour is not a bug: tagged [known-behaviour] → ${now}` : `Bug-confirm needs a tracked bug id; this case has none → ${now}` };
  }
  if (type === "Positive") {
    const now = inferType(asserts, true);
    if (now !== "Positive") return { type: now, why: `its expected result is a ${now === "Negative" ? "refusal (blocked / error / nothing created)" : "check that something else is unchanged"} → ${now}` };
  }
  return { type };
}
// ── one case, one side, a few checks, runnable or flagged (Aanya, 11 Dec, a client document match) ──────────────

/** The tag a case confirming a PRD "known behaviour / not a bug" item carries (older sets wrote [KNOWN BEHAVIOUR]). */
export const KNOWN_TAG = /\[known[ -]behaviou?r\]/i;
/** "[KNOWN BEHAVIOUR] x" → "[known-behaviour] x"; added when the case cites a known item and has no tag yet. */
export function tagKnown(qa: string | undefined, cites: boolean): string | undefined {
  const t = (qa ?? "").replace(/\[known[ -]behaviou?r\]/gi, "[known-behaviour]").trim();
  if (!cites || KNOWN_TAG.test(t)) return t || undefined;
  return `[known-behaviour] ${t}`.trim();
}

export const HARNESS_TAG = "[needs dev harness]";
/**
 * A step a manual tester cannot do without developer tooling: pausing a pipeline mid-run, holding or replaying a
 * backend response, forcing a service outage, reading network traffic or the database, editing configuration.
 * Returns what is needed, in a few words — or "" for a plain manual case. A developer switching a flag BEFORE the
 * case is a precondition (a client, 2 Dec), not a harness.
 */
const HARNESS: Array<[RegExp, string]> = [
  [/\bpaus(?:e|es|ed|ing)\b[^.;]{0,60}\b(?:pipeline|processing|pairing|matching|linking|job|queue|before|after)\b/i, "pausing processing mid-run"],
  [/\b(?:hold|holds|held|holding|replay|replays|delay|delays)\b[^.;]{0,40}\b(?:response|request|result|message)s?\b/i, "holding or replaying a backend response"],
  [/\b(?:outage|unavailable|take (?:it |the \w+ )?down|stop(?:s|ped)? the [\w -]*service|kill(?:s|ed)? the [\w -]*service|fault injection|inject(?:s|ed)? (?:a |an )?(?:fault|failure|error))\b/i, "forcing a service outage"],
  [/\b(?:network (?:panel|tab|traffic|responses?)|devtools|request traces?|server logs?|trace shows|from the trace)\b/i, "reading network traffic or traces"],
  [/\b(?:rails console|run the (?:sql|query)|database query|select .* from|read-only (?:db|database)|approved (?:inspection|read-only) tool)\b/i, "read-only database access"],
  [/\b(?:remove[sd]? (?:only )?(?:the )?document_match|configuration tooling|edit(?:s|ed)? the (?:datasource )?config(?:uration)?|rename[sd]? (?:the )?datasource|deactivate[sd]? (?:each|the) (?:test )?datasource)\b/i, "changing configuration on UAT"],
];
export function harnessNeed(c: { steps?: string[]; preconditions?: string }): string {
  const text = `${(c.steps ?? []).join(" ")} ${c.preconditions ?? ""}`;
  return [...new Set(HARNESS.filter(([re]) => re.test(text)).map(([, need]) => need))].join("; ");
}

/** The two sides a P2P case can sit on; a case that touches both is two cases (one login, one copy each). */
const VENDOR_SIDE = /\b(vendor portal|supplier portal|vendor side|vendor's (?:copy|side|portal)|as (?:the |a )?vendor|vendor login|vendor workspace)\b/i;
const BUYER_SIDE = /\b(buyer (?:side|portal|copy|login|workspace)|as (?:the |a )?buyer|on (?:the )?buyer|buyer's (?:copy|side))\b/i;
/** The sides a case names: its own `side` field, else the words in its steps and preconditions. */
export function sidesOf(c: { side?: string; steps?: string[]; preconditions?: string; client?: string }): string[] {
  const own = (c.side ?? "").toLowerCase();
  if (own && /\b(both|and|\+|&)\b|\+/.test(own)) return ["vendor", "buyer"];
  const text = `${(c.steps ?? []).join(" ")} ${c.preconditions ?? ""}`;
  const clientSide = c.client ? new RegExp(`\\bon ${c.client.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i") : null;
  const out = new Set<string>();
  // the case's own side decides first: "Other a client vendor portal" is a vendor portal, not a client's buyer side (11 Dec)
  if (own) out.add(/vendor|supplier/.test(own) ? "vendor" : "buyer");
  if (VENDOR_SIDE.test(text) && !out.has("vendor") && !own) out.add("vendor");
  if ((BUYER_SIDE.test(text) || (clientSide && clientSide.test(text))) && !own) out.add("buyer");
  // a case that says it is on one side but whose steps sign in / act on the other
  if (own && out.has("vendor") && BUYER_SIDE.test(text)) out.add("buyer");
  if (own && out.has("buyer") && VENDOR_SIDE.test(text) && !/no (?:vendor|matching)|other vendor/i.test(text)) out.add("vendor");
  return [...out];
}

/** One name per side in the sheet: "Vendor portal", "Other vendor portal" or "Buyer" ("a client buyer" → "Buyer"). */
export function sideName(side: string | undefined): string | undefined {
  const s = lineText(side);
  if (!s) return undefined;
  if (/vendor|supplier/i.test(s)) return /\bother\b/i.test(s) ? "Other vendor portal" : "Vendor portal";
  return "Buyer";
}

/**
 * How many checks an expected result makes: its sentences, ";"-parts and lines (a "DB (dev check)" line is one
 * more). "Line A and the header Matched" is one check; "A Matched; header Matched; icon gone" is three.
 */
export function checksIn(expected: string | undefined): number {
  const t = (expected ?? "").replace(/["“][^"”]*["”]/g, "Q").replace(/\(to confirm\)/gi, "");
  return t
    .split(/\n|;|(?<=[a-z0-9)\]])\.\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2).length;
}

function inferType(asserts: string, strict = false): CaseType {
  const t = asserts.replace(NOT_A_REFUSAL, " ").replace(NOT_AN_ERROR, " ");
  if (strict && REGRESSION_STRONG.test(asserts) && !BLOCK_WORDS.test(t)) return "Regression";
  if (strict) return BLOCK_WORDS.test(t) ? "Negative" : "Positive";
  if (REGRESSION_WORDS.test(t) && !BLOCK_WORDS.test(t)) return "Regression";
  if (BLOCK_WORDS.test(t)) return "Negative";
  return "Positive";
}

// ── coverage ────────────────────────────────────────────────────────────────

export interface CoverRule {
  id: string;
  text: string;
  kind: string;
  feature?: string;
}
/** "has a negative/boundary" vs "positive only" (Aanya, 11 Dec): the thin spots are the positive-only rules. */
export type CoverageState = "Covered (has a negative/boundary)" | "Covered (positive only)" | "NOT COVERED" | "Precondition / N/A";
export const COVERED_NEG: CoverageState = "Covered (has a negative/boundary)";
export const COVERED_POS: CoverageState = "Covered (positive only)";

/** How to test, not what the product does: deploys, logins, test data, the tester's columns, dev-only tooling. */
const PROCESS_RULE =
  /\b(must be deployed|is deployed|deployed on|before testing|before you start|must be recorded|recorded in remarks|in remarks|must have a result|result of pass or fail|mark each|login used for testing|requires? an approver|must be open in two|require the same po to be open|test data|as test data|before use as|developer must confirm|rails console|set_custom_configuration|query (?:returns|calculates|orders)|the .* query\b|created_ist|interval '5 hours|setting fx_\w+|company\.find|status (?:codes?|mapping) (?:are|is)|\b0 draft\b|\bstatus \d+ means\b)/i;

export const isProcessRule = (r: CoverRule) => r.kind === "process" || PROCESS_RULE.test(r.text);
/** A rule whose point is a refusal: something must not happen, a message is shown, nothing is created. */
export const isNegativeRule = (r: CoverRule) =>
  !/\b(?:produces|shows|with|gives) no error\b|\bwithout (?:an )?error\b/i.test(r.text) &&
  /\b(creates nothing|nothing is created|nothing (?:extra )?(?:is )?created|never|must not|cannot|can't|is blocked|is refused|not allowed|no amend po button|has no\b|shows? [“"]|gives the .* message|error)\b/i.test(r.text);

/**
 * Does the case really assert the rule? The rule's meaning words have to show up in what the case checks
 * (its title and expected result) — steps and preconditions do not count: a rule a case only sets up is not proved.
 */
export function asserts(rule: CoverRule, c: { scenario?: string; title?: string; expected?: string }): number {
  // the PRD's own case ids ("For AMD_002 / AMD_003 / AMD_008, …") name where a rule is tested, not what it says
  const rw = contentWords(rule.text.replace(/\b[a-z]+[_-]\d+\b/gi, " "));
  if (!rw.size) return 0;
  const cw = contentWords(`${c.scenario ?? c.title ?? ""} ${c.expected ?? ""}`);
  return shared(rw, cw) / rw.size;
}

/** Every rule with the cases that assert it, the types of those cases, and a label made from them. */
export function coverageOf(
  rules: CoverRule[],
  cases: Array<{ id: string; sourceStep?: string; type?: string }>,
): Array<{ rule: CoverRule; cases: string[]; types: string[]; state: CoverageState; label: string; negative: boolean }> {
  return rules.map((rule) => {
    const hit = cases.filter((c) => new RegExp(`\\b${rule.id}\\b`).test(c.sourceStep ?? ""));
    const types = [...new Set(hit.map((c) => c.type ?? "Positive"))];
    const negative = hit.some((c) => /^(Negative|Boundary|Edge|Security)$/.test(c.type ?? ""));
    let state: CoverageState;
    let label: string;
    if (isProcessRule(rule)) {
      state = "Precondition / N/A";
      label = "Precondition / N/A — how to test, not product behaviour";
    } else if (!hit.length) {
      state = "NOT COVERED";
      label = "NOT COVERED";
    } else if (negative) {
      state = COVERED_NEG;
      label = `${types.join(" + ")}`;
    } else {
      state = COVERED_POS;
      label = isNegativeRule(rule) ? `${types.join(" + ")} — a refusal rule with no negative case` : `${types.join(" + ")}`;
    }
    return { rule, cases: isProcessRule(rule) ? [] : hit.map((c) => c.id), types, state, label, negative };
  });
}

// ── open questions ──────────────────────────────────────────────────────────

/** "Section 2 R9: What maximum time…" and "In §2, what upper bound…" are one question: the first one stays. */
export function dedupeQuestions(qs: string[]): string[] {
  const kept: Array<{ q: string; w: Set<string> }> = [];
  for (const raw of qs) {
    const q = lineText(raw);
    if (!q) continue;
    // section and rule labels are where two phrasings of one question differ most: leave them out of the match
    const w = contentWords(q.replace(/\b(?:sections?|§)\s*[\d.]+|\bR\d+(?:[–-]R?\d+)?\b|\bamd_\d+\b/gi, " "));
    const dup = kept.some((k) => {
      const n = shared(k.w, w);
      return n >= 4 && n / Math.min(k.w.size, w.size || 1) >= 0.4;
    });
    if (!dup) kept.push({ q, w });
  }
  return kept.map((k) => k.q);
}

// ── ids ─────────────────────────────────────────────────────────────────────

/**
 * Contiguous ids after the review removed cases: a scenario left with no case goes, the rest are TS-01, TS-02 …
 * in order, and their cases TC-01.01, TC-01.02 … (no TS-10/TS-11 gap jumping to TC-12.x).
 */
export function renumber<T extends { id: string; scenarioId?: string }>(cases: T[]): T[] {
  const order: string[] = [];
  for (const c of cases) if (c.scenarioId && !order.includes(c.scenarioId)) order.push(c.scenarioId);
  const per = new Map<string, number>();
  const out = cases.map((c, i) => {
    if (!c.scenarioId) return { ...c, id: `TC-${String(i + 1).padStart(3, "0")}` };
    const k = order.indexOf(c.scenarioId) + 1;
    const n = (per.get(c.scenarioId) ?? 0) + 1;
    per.set(c.scenarioId, n);
    const sid = `TS-${String(k).padStart(2, "0")}`;
    return { ...c, scenarioId: sid, id: `TC-${sid.slice(3)}.${String(n).padStart(2, "0")}` };
  });
  // "Run TC-04.01 next" written before the renumbering must still name the same case (2 Dec): one pass, old → new
  const moved = new Map(cases.map((c, i) => [c.id, out[i].id]));
  const fix = (v: unknown): unknown =>
    typeof v === "string" ? v.replace(/\bTC-\d{2,3}(?:\.\d{2})?\b/g, (m) => moved.get(m) ?? m) : Array.isArray(v) ? v.map(fix) : v;
  return out.map((c) => {
    const o: any = { ...c };
    for (const k of ["scenario", "preconditions", "steps", "testData", "expected", "qaComment"]) if (k in o) o[k] = fix(o[k]);
    return o as T;
  });
}

// ── the compact format ──────────────────────────────────────────────────────

/** What breaks the team's compact, runnable format — given to the review so it rewrites those cases. */
export function formatIssues(c: { steps: string[]; preconditions?: string; expected?: string; testData?: string; scenario?: string; side?: string; prdRef?: string; harness?: string; client?: string }): string[] {
  const out: string[] = [];
  const n = c.steps.length;
  if (n < 2 || n > 6) out.push(`${n} steps (keep 2-6)`);
  const pre = c.preconditions ?? "";
  if (pre.length > 220 || (pre.match(/[.;](\s|$)/g) ?? []).length > 2) out.push("preconditions longer than one line");
  if ((c.expected ?? "").length > 420) out.push("expected result longer than ~3 lines");
  const checks = checksIn(c.expected);
  if (checks > 3) out.push(`${checks} checks in the expected result — split into cases of at most 3 related checks, so one failure points to one cause`);
  if (sidesOf(c).length > 1) out.push("tests the vendor portal and the buyer side in one case — split it, one side (one login, one copy) per case");
  if (!lineText(c.prdRef)) out.push("no PRD reference (its own case id and/or section)");
  const all = `${c.steps.join(" ")} ${c.testData ?? ""} ${pre}`;
  const ph = all.match(/<[A-Z][A-Z0-9_]{2,}>/g);
  if (ph && ph.length > 3) out.push(`${ph.length} placeholders (${[...new Set(ph)].slice(0, 3).join(", ")}) — use the PRD's own data wherever it gives it; a placeholder only where the PRD leaves the value open`);
  if (/\bremarks\b/i.test(c.steps.join(" "))) out.push("a step writes into the tester's Remarks column");
  const need = harnessNeed(c);
  if (need && !c.harness && !(c.scenario ?? "").startsWith(HARNESS_TAG)) out.push(`needs dev tooling (${need}) — rewrite as a black-box check, or keep it with harness set`);
  return out;
}

// ── the document's text ─────────────────────────────────────────────────────

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e.toLowerCase()] ?? m,
  );
const inline = (html: string) =>
  decode(html.replace(/<br\s*\/?>/gi, " / ").replace(/<\/(p|div|li|h\d)>/gi, " / ").replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .replace(/(\s*\/\s*)+$/g, "")
    .replace(/^(\s*\/\s*)+/g, "")
    .replace(/(\s\/\s*){2,}/g, " / ")
    .trim();

/**
 * A Word file's HTML (textutil -convert html) as text, TABLES KEPT AS ROWS: "| PO B | 4500005678 | 45 | Draft |".
 * Plain textutil text puts every cell on its own line, so §7's test-data table read as a list of loose numbers and
 * the writer called it blank (2 Dec). A cell merged down (rowspan) is repeated on the rows it spans, a cell merged
 * across (colspan) fills its columns, so every row stands alone.
 */
export function htmlToText(html: string): string {
  const body = html.replace(/^[\s\S]*?<body[^>]*>/i, "").replace(/<\/body>[\s\S]*$/i, "").replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "");
  const tables: string[] = [];
  const withTables = body.replace(/<table[\s\S]*?<\/table>/gi, (t) => {
    const carry: Array<{ text: string; left: number } | undefined> = [];
    const rows: string[] = [];
    for (const tr of t.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
      const cells: string[] = [];
      let col = 0;
      const fill = () => {
        while (carry[col] && carry[col]!.left > 0) {
          cells.push(carry[col]!.text);
          carry[col]!.left--;
          col++;
        }
      };
      for (const td of tr.match(/<t[dh]\b[\s\S]*?<\/t[dh]>/gi) ?? []) {
        fill();
        const attrs = td.match(/^<t[dh]\b([^>]*)>/i)?.[1] ?? "";
        const span = Number(attrs.match(/colspan="?(\d+)/i)?.[1] ?? 1);
        const down = Number(attrs.match(/rowspan="?(\d+)/i)?.[1] ?? 1);
        const text = inline(td.replace(/^<t[dh]\b[^>]*>/i, "").replace(/<\/t[dh]>$/i, ""));
        for (let k = 0; k < span; k++) {
          cells.push(text);
          carry[col] = down > 1 ? { text, left: down - 1 } : undefined;
          col++;
        }
      }
      fill();
      if (cells.some(Boolean)) rows.push(`| ${cells.join(" | ")} |`);
    }
    tables.push(rows.join("\n"));
    return `\n\u0000T${tables.length - 1}\u0000\n`;
  });
  const text = decode(
    withTables
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n• ")
      .replace(/<\/(p|div|li|h\d|ul|ol|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  );
  return text
    .replace(/\u0000T(\d+)\u0000/g, (_, i) => tables[Number(i)])
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ── the PRD's data rule ─────────────────────────────────────────────────────

/**
 * A data rule the PRD scopes to its own cases ("Pass rule for AMD_002 / AMD_003 / AMD_008: no two rows share the
 * same parent_record_id unless one of them is Rejected (status 4)") belongs in the expected result of every case
 * that realises one of those PRD cases, as "DB (dev check): …" (2 Dec: left to the model it came and went between
 * runs). Returns the rules that qualify with the PRD case ids each names.
 */
export function scopedDataRules(rules: CoverRule[], prdCaseIds: string[]): Array<{ rule: CoverRule; ids: string[]; line: string }> {
  const known = new Set(prdCaseIds);
  return rules
    .filter((r) => /\b[a-z]+_[a-z_]+\b/.test(r.text) && !/^\s*(?:setting|select|use the|the read-only)/i.test(r.text))
    .map((r) => ({ rule: r, ids: (r.text.toUpperCase().match(/\b[A-Z][A-Z0-9]*[_-]\d+\b/g) ?? []).filter((x) => known.has(x)) }))
    .filter((x) => x.ids.length)
    .map((x) => ({
      ...x,
      line: `DB (dev check): ${x.rule.text
        .replace(/^(?:the )?(?:stated )?pass rule for [^:]+?(?: is that|:)\s*/i, "")
        .replace(/^for [A-Z0-9_ /,-]+,\s*/i, "")
        .replace(/^./, (ch) => ch.toUpperCase())}`,
    }));
}

// ── known items ─────────────────────────────────────────────────────────────

/**
 * Which known-behaviour items no case confirms. Matching uses each item's DISTINCTIVE words — the ones fewer than
 * 40% of the cases use — so "stale-page Release can make the old version live (follow-up fix)" is not taken as
 * confirmed by a stale-retry case that shares "amend / released / stale / version" (2 Dec).
 */
export function unconfirmedKnown(known: string[], cases: Array<{ scenario: string; expected: string; qaComment?: string; type: string; knownRef?: string }>): string[] {
  const all = cases.map((c) => contentWords(`${c.scenario} ${c.expected} ${c.qaComment ?? ""}`));
  const common = (w: string) => all.filter((x) => x.has(w)).length >= Math.max(2, all.length * 0.4);
  const about = cases
    .map((c, i) => ({ c, w: all[i] }))
    .filter(({ c }) => /^(Bug-confirm|Regression)$/.test(c.type) || KNOWN_TAG.test(c.qaComment ?? "") || /\[BUG-CONFIRM\]/i.test(c.qaComment ?? ""));
  // a citation counts from any case: a Negative "stale retry after a slow big PO" confirms the slowness item too
  const cited = new Set(cases.flatMap((c) => knownRefs(c.knownRef, known.length)));
  return known.filter((k, i) => {
    if (ACCEPTED_OUTCOME.test(k)) return false; // the PRD accepting either outcome: nothing to confirm
    if (cited.has(i)) return false;
    // no citation: the item's distinctive words, in a case that is about it
    const kw = [...contentWords(k)].filter((w) => !common(w));
    if (!kw.length) return false;
    return !about.some(({ c, w }) => {
      if (c.knownRef) return false; // a case that cites other items does not confirm this one by accident
      const hit = kw.filter((x) => w.has(x)).length;
      return hit >= Math.min(2, kw.length) && hit / kw.length >= 0.4;
    });
  });
}
