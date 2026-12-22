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
  // "unavailable" alone is a screen state ("the award action is unavailable"), not an outage (auction: two E2E cases
  // were tagged harness for it)
  [/\b(?:outage|(?:service|server|api|erp|backend|system|network|gateway|endpoint)s? (?:is |are |goes |go |being )?(?:down|unavailable)|take (?:it |the \w+ )?down|stop(?:s|ped)? the [\w -]*service|kill(?:s|ed)? the [\w -]*service|fault injection|inject(?:s|ed)? (?:a |an )?(?:fault|failure|error))\b/i, "forcing a service outage"],
  [/\b(?:network (?:panel|tab|traffic|responses?)|devtools|request traces?|server logs?|trace shows|from the trace)\b/i, "reading network traffic or traces"],
  // "select .* from" read every "Select Purchase from the list" as SQL (15 Dec): only a real query counts
  [/\b(?:rails console|run the (?:sql|query)|database query|select\s+(?:\*|[a-z_][a-z0-9_]*(?:\s*,\s*[a-z_][a-z0-9_]*)*)\s+from\s+[a-z_][a-z0-9_]*(?=\s+where\b|\s*;|\s*$)|read-only (?:db|database)|approved (?:inspection|read-only) tool)\b/i, "read-only database access"],
  [/\b(?:remove[sd]? (?:only )?(?:the )?document_match|configuration tooling|edit(?:s|ed)? the (?:datasource )?config(?:uration)?|rename[sd]? (?:the )?datasource|deactivate[sd]? (?:each|the) (?:test )?datasource)\b/i, "changing configuration on UAT"],
];
export function harnessNeed(c: { steps?: string[]; preconditions?: string }): string {
  const text = `${(c.steps ?? []).join(" ")} ${c.preconditions ?? ""}`;
  return [...new Set(HARNESS.filter(([re]) => re.test(text)).map(([, need]) => need))].join("; ");
}

/**
 * A case whose title, harness field and notes disagree about needing developer help (15 Dec, Crompton: titled
 * "[needs dev harness]", harness "read-only database access", and the note "no developer harness is needed").
 * Returns each disagreement in plain words; [] when the case is consistent.
 */
const SAYS_NO_HARNESS = /\b(?:no (?:developer|dev) (?:harness|help|tooling)(?: is)? (?:needed|required)|(?:harness|developer help|dev tooling) is not (?:needed|required)|without (?:a |any )?(?:developer|dev) (?:harness|help|tooling)|(?:a )?manual tester can run (?:it|this) (?:alone|without))\b/i;
const ASKS_DB = /\b(?:read-only (?:db|database)|database access|run (?:the |a )?(?:sql|query)|db query)\b/i;
/** What a tester cannot make or see for themselves: another client's screens, an approved baseline, a reference list. */
export const REFERENCE = /\b(?:screenshots?|recordings?|baseline|reference (?:data|list|values?|screens?)|approved [\w ]{0,30}(?:list|values?|screens?|recordings?|screenshots?)|same as (?:on |in )?(?:the )?(?:other|another|\w+ client)|as on (?:the )?other client|expected list)\b/i;

/** Test data a tester finds for themselves: an existing, eligible record or option with some property. */
const PICK_ONLY = /\b(?:eligible|fixtures?|giving at least|with at least|at least (?:two|2|three|3) (?:matches|options)|existing [\w-]+ (?:records?|dropdowns?|fields?|options?|requests?))\b/i;
/** Data only a developer can hand over: what the PRD calls unchanged / the same as elsewhere, with no copy of it. */
export const REF_NEED = /\b(?:inventor(?:y|ies)|reference (?:artifacts?|data|lists?|values?|screens?)|baseline|screenshots?|recordings?|approved [\w ]{0,30}(?:artifacts?|lists?|values?|screens?|recordings?)|unchanged [\w ]{0,20}(?:lists?|fields?|sections?|values?)|same as (?:on |in )?(?:the )?(?:other|another|\w+ client))\b/i;

/** A harness that only confirms: the database, a read-only lookup, logs, traces, the browser console. */
const CONFIRM_ONLY = /\b(?:read-only|database|db|lookups?|query|queries|sql|traces?|logs?|console|network (?:tab|panel)|devtools)\b/i;
/** A harness that changes how the system behaves while the case runs: that one is real. */
const TOOLING = /\b(?:hold|holds|held|holding|scheduler|pause[sd]?|pausing|replay\w*|delay\w*|outage|inject\w*|fault|mock\w*|stub\w*|intercept\w*|throttl\w*|feature flag|switch(?:es|ed)? (?:the )?(?:flag|config))\b/i;

/** A last line the tester may skip: the developer confirms the data, the case still passes or fails on the screen. */
export const OPTIONAL_DEV = /^\s*(?:dev check \(optional\)|db \(dev check\))\s*:/i;
export const DEV_LINE = "Dev check (optional):";

/**
 * RUNNABLE WITHOUT DEVELOPER HELP (15 Dec, Crompton: 16 of 81 cases leaned on a harness or a developer's reference
 * data; GEMSL 10: a harness case was the twin of a plain case). In order:
 *  1. a harness the steps don't need (the database or a trace only CONFIRMS what the screen already shows) is
 *     cleared, and the confirmation becomes the case's optional last line "Dev check (optional): …";
 *  2. a harness case that repeats a plain case of its scenario goes, its check kept on the plain case as that line;
 *  3. title, harness field and notes are made to agree; what still disagrees is listed (the writer logs it rejected).
 */
export function settleRunnability<T extends { id: string; scenario: string; steps: string[]; preconditions?: string; expected: string; qaComment?: string; harness?: string; scenarioId?: string }>(cases: T[]): { cases: T[]; log: string[]; rejected: string[] } {
  const log: string[] = [];
  const bare = (t: string) => t.replace(/^\s*\[needs dev harness\]\s*/i, "");
  const plainWords = (t: string) => toks(bare(t)).filter((w) => !/^(?:db|database|dev|developer|harness|query|sql|trace|traces|logs?|read|only|confirm\w*|check\w*|verif\w*)$/.test(w));
  const lineOf = (c: T) => `${DEV_LINE} ${lineText(c.expected.split("\n").filter((l) => !OPTIONAL_DEV.test(l)).join(" ")).replace(/\.$/, "")} (${lineText(c.harness) || "developer"}).`;
  let out = cases.map((c) => ({ ...c }));
  // 1. a harness the steps do not need
  for (const c of out) {
    const need = lineText(c.harness);
    if (!need) continue;
    const stepsNeed = harnessNeed({ steps: c.steps, preconditions: c.preconditions });
    // reference material only a developer has (another client's screenshots, a baseline list) is not a confirmation:
    // that case stays as it is (a missing input — see blockedOnReference)
    // only a CONFIRMATION (the database, a lookup, logs, the console) of what the screen shows is cleared; real tooling
    // (holding a response, a scheduler) stays, and so does data only a developer has (left to blockedOnReference)
    // test data the tester can pick on the screen ("identify an eligible dropdown giving at least two matches") is
    // not a developer's job: cleared, with what to pick in the notes
    if (!stepsNeed && PICK_ONLY.test(need) && !TOOLING.test(need) && !REF_NEED.test(need)) {
      log.push(`${c.id}: the tester can pick this test data on screen (${need.slice(0, 80)}) — harness cleared`);
      c.harness = undefined;
      c.scenario = bare(c.scenario);
      c.qaComment = `Pick: ${need.replace(/^developer must (?:identify|prepare|supply|provide)(?: or \w+)?\s*/i, "").replace(/\.$/, "")}.${(c.qaComment ?? "").replace(/\bNeeds:[^.]*\.\s*/i, "") ? ` ${(c.qaComment ?? "").replace(/\bNeeds:[^.]*\.\s*/i, "").trim()}` : ""}`;
      continue;
    }
    if (!stepsNeed && CONFIRM_ONLY.test(need) && !TOOLING.test(need) && !REFERENCE.test(need)) {
      const line = lineOf(c);
      log.push(`${c.id}: the steps need no developer (${need} only confirms what the screen shows) — harness cleared, kept as "${DEV_LINE}"`);
      c.harness = undefined;
      c.scenario = bare(c.scenario);
      c.qaComment = (c.qaComment ?? "").replace(/\bNeeds:[^.]*\.\s*/i, "").trim() || undefined;
      if (!c.expected.includes(DEV_LINE)) c.expected = `${c.expected}\n${line}`;
    }
  }
  // 2. harness twins of a plain case in the same scenario
  const drop = new Set<string>();
  for (const h of out.filter((c) => c.harness)) {
    const twin = out.find((p) => !p.harness && p.id !== h.id && p.scenarioId === h.scenarioId && !drop.has(p.id) && jaccard(plainWords(p.scenario), plainWords(h.scenario)) >= 0.6);
    if (!twin) continue;
    twin.expected = `${twin.expected}\n${lineOf(h)}`;
    drop.add(h.id);
    log.push(`${h.id}: the harness twin of ${twin.id} — its check kept on ${twin.id} as "${DEV_LINE}"`);
  }
  out = out.filter((c) => !drop.has(c.id));
  // 3. title, harness and notes agree
  const rejected: string[] = [];
  for (const c of out) {
    const need = lineText(c.harness);
    if (need && !c.scenario.startsWith(HARNESS_TAG)) c.scenario = `${HARNESS_TAG} ${c.scenario}`;
    if (!need && c.scenario.startsWith(HARNESS_TAG)) c.scenario = bare(c.scenario);
    if (need && SAYS_NO_HARNESS.test(c.qaComment ?? "")) c.qaComment = (c.qaComment ?? "").split(/(?<=[.;])\s+/).filter((x) => !SAYS_NO_HARNESS.test(x)).join(" ").trim() || undefined;
    const left = contradictions(c);
    if (left.length) rejected.push(`${c.id}: ${left.join("; ")}`);
  }
  return { cases: out, log, rejected };
}

/**
 * REFERENCE DATA NOBODY HAS (15 Dec, Crompton: "unchanged field lists" and "the same as M3M" spread a developer
 * dependency over many cases). Cases whose harness asks for such data are grouped by the missing input; per input ONE
 * case stays, marked BLOCKED (status "Blocked", title "BLOCKED: …", the input named), and the others lose the
 * dependency — they check what the screen shows on its own. Each missing input becomes an open question.
 */
export function blockedOnReference<T extends { id: string; scenario: string; expected: string; qaComment?: string; harness?: string; status: string }>(cases: T[]): { cases: T[]; log: string[]; questions: string[] } {
  const log: string[] = [];
  const questions: string[] = [];
  const GENERIC = new Set(["developer", "must", "supply", "provid", "identify", "prepar", "all", "four", "each", "the", "and", "for", "stat", "current", "configur", "crompton"].map((w) => w));
  const key = (need: string) => [...contentWords(need)].filter((w) => !GENERIC.has(w));
  // a case the writer already titled "BLOCKED: …" is blocked (the cleanup sets every status to Suggested)
  const out = cases.map((c) => (/^\s*BLOCKED:/i.test(c.scenario) ? { ...c, status: "Blocked" } : { ...c }));
  const deps = out.filter((c) => c.harness && REF_NEED.test(c.harness) && !TOOLING.test(c.harness));
  const clusters: Array<{ words: string[]; members: T[] }> = [];
  for (const c of deps) {
    const w = key(c.harness!);
    const hit = clusters.find((k) => jaccard(k.words, w) >= 0.3);
    if (hit) {
      hit.members.push(c);
      hit.words = [...new Set([...hit.words, ...w])];
    } else clusters.push({ words: w, members: [c] });
  }
  const bare = (t: string) => t.replace(/^\s*(?:\[needs dev harness\]|BLOCKED:)\s*/i, "");
  for (const k of clusters) {
    const [rep, ...rest] = k.members;
    const input = lineText(rep.harness).replace(/^developer must (?:identify and )?(?:supply|provide|share|identify)\s*/i, "").replace(/\.$/, "");
    rep.status = "Blocked";
    rep.scenario = `BLOCKED: ${bare(rep.scenario)}`;
    rep.qaComment = `Missing input: ${input}.${(rep.qaComment ?? "").replace(/\bNeeds:[^.]*\.\s*/i, "").trim() ? ` ${(rep.qaComment ?? "").replace(/\bNeeds:[^.]*\.\s*/i, "").trim()}` : ""}`;
    rep.harness = undefined;
    questions.push(`Missing reference data: ${input} — the PRD gives no copy of it; ${rep.id} is blocked until it is provided.`);
    log.push(`${rep.id}: BLOCKED until ${input.slice(0, 90)}${rest.length ? ` — ${rest.map((r) => r.id).join(", ")} no longer depend on it` : ""}`);
    for (const r of rest) {
      r.harness = undefined;
      r.scenario = bare(r.scenario);
      r.qaComment = `Checks what the screen shows; the comparison with ${input.slice(0, 80)} is ${rep.id} (blocked).${(r.qaComment ?? "").replace(/\bNeeds:[^.]*\.\s*/i, "").trim() ? ` ${(r.qaComment ?? "").replace(/\bNeeds:[^.]*\.\s*/i, "").trim()}` : ""}`;
    }
  }
  return { cases: out, log, questions };
}

export function contradictions(c: { scenario?: string; harness?: string; qaComment?: string; expected?: string; steps?: string[] }): string[] {
  const out: string[] = [];
  const tagged = (c.scenario ?? "").startsWith(HARNESS_TAG);
  const need = lineText(c.harness);
  const notes = `${c.qaComment ?? ""} ${(c.expected ?? "").split("\n").filter((l) => !OPTIONAL_DEV.test(l)).join(" ")}`;
  if (tagged && !need) out.push("titled [needs dev harness] but names nothing a developer must provide");
  if (need && !tagged) out.push(`needs ${need} but the title is not tagged ${HARNESS_TAG}`);
  if ((tagged || need) && SAYS_NO_HARNESS.test(notes)) out.push("says it needs a developer harness and, in its notes, that none is needed");
  // "no database access … is needed" says the opposite: sentences that deny the need are left out
  const asks = `${notes} ${(c.steps ?? []).join(" ")}`.split(/(?<=[.;])\s+/).filter((x) => !/\b(?:no|not|without|never)\b[^.;]{0,40}\b(?:database|db|query|harness|sql)\b|\b(?:database|db|harness)\b[^.;]{0,40}\b(?:is|are) not (?:needed|required)\b/i.test(x)).join(" ");
  if (!tagged && !need && ASKS_DB.test(asks)) out.push("asks for database access but is not flagged as needing a developer");
  return out;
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

/**
 * THE MAP FROM WHAT THE CASES DO (15 Dec, Crompton: R3 / R68 / R69 read NOT COVERED although TC-01.x, TC-07.x and
 * TC-08.x exercise them in their steps). A product rule no case claims is given to the case whose steps and expected
 * result carry most of its meaning words (at least half, at least two); a rule about a role or access may also be met
 * by the case's preconditions (GEMSL 12: "Buyer can filter" is proved by a case run as the Buyer that filters).
 * Returns the cases (sourceStep extended) and one log line per rule added.
 */
export function coverFromContent<T extends { id: string; steps: string[]; expected: string; preconditions?: string; sourceStep: string }>(rules: CoverRule[], cases: T[]): { cases: T[]; log: string[] } {
  const log: string[] = [];
  const out = cases.map((c) => ({ ...c }));
  const claimed = (id: string) => out.some((c) => new RegExp(`\\b${id}\\b`).test(c.sourceStep.split("·")[0]));
  for (const r of rules) {
    if (isProcessRule(r) || claimed(r.id)) continue;
    const rw = [...contentWords(r.text.replace(/\b(?:N?FR|REQ|BR)[-_ ]?\d+(?:\.\d+)?\b/gi, " ").replace(/\b[a-z]+[_-]\d+\b/gi, " "))];
    if (rw.length < 2) continue;
    const roleRule = r.kind === "role" || /\b(?:access|role|buyer|vendor|approver|admin|user without)\b/i.test(r.text);
    let best: { c: T; s: number } | undefined;
    for (const c of out) {
      const cw = contentWords(`${c.steps.join(" ")} ${c.expected}${roleRule ? ` ${c.preconditions ?? ""}` : ""}`);
      const hit = rw.filter((w) => cw.has(w)).length;
      const sc = hit / rw.length;
      if (hit >= 2 && sc >= 0.5 && (!best || sc > best.s)) best = { c, s: sc };
    }
    if (!best) continue;
    const c = best.c;
    const ids = [...new Set([...(c.sourceStep.split("·")[0].match(/\bR\d+\b/g) ?? []), r.id])];
    c.sourceStep = `PRD ${ids.join(", ")}${c.sourceStep.includes("·") ? ` ·${c.sourceStep.split("·").slice(1).join("·")}` : ""}`;
    log.push(`${r.id}: covered by ${c.id} (its steps and expected result exercise it — ${Math.round(best.s * 100)}% of its words)`);
  }
  return { cases: out, log };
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
  // an end-to-end journey is long by design: one path, first stage to final document (auction 16)
  const e2e = isE2E(c);
  if (e2e ? n > 12 : n < 2 || n > 5) out.push(`${n} steps (keep ${e2e ? "an end-to-end journey to 12" : "2-5"})`);
  const vn = variantCount(c.testData);
  if (vn > MAX_VARIANTS) out.push(`${vn} variants in one case — at most ${MAX_VARIANTS}; split it by meaningful group (e.g. "Forward H1 fixtures" / "Forward H1 exclusions"), each under ${MAX_VARIANTS + 1}`);
  const masked = maskedIn(c.expected);
  if (masked.length) out.push(`masked or placeholder value in the expected result (${masked.join(", ")}) — write the PRD's literal code, message or amount`);
  const pre = c.preconditions ?? "";
  if (pre.length > 220 || (pre.match(/[.;](\s|$)/g) ?? []).length > 2) out.push("preconditions longer than one line");
  if ((c.expected ?? "").length > 420) out.push("expected result longer than ~3 lines");
  const checks = checksIn(c.expected);
  if (!e2e && checks > 4) out.push(`${checks} checks in the expected result — keep one component's related checks, at most 4, so one failure points to one cause`);
  if (!e2e && sidesOf(c).length > 1) out.push("tests the vendor portal and the buyer side in one case — split it, one side (one login, one copy) per case");
  if (!lineText(c.prdRef)) out.push("no PRD reference (its own case id and/or section)");
  const all = `${c.steps.join(" ")} ${c.testData ?? ""} ${pre}`;
  const ph = all.match(/<[A-Z][A-Z0-9_]{2,}>/g);
  if (ph && ph.length > 3) out.push(`${ph.length} placeholders (${[...new Set(ph)].slice(0, 3).join(", ")}) — use the PRD's own data wherever it gives it; a placeholder only where the PRD leaves the value open`);
  if (/\bremarks\b/i.test(c.steps.join(" "))) out.push("a step writes into the tester's Remarks column");
  const need = harnessNeed(c);
  if (need && !c.harness && !(c.scenario ?? "").startsWith(HARNESS_TAG)) out.push(`needs dev tooling (${need}) — rewrite as a black-box check, or keep it with harness set`);
  return out;
}

// ── priority ────────────────────────────────────────────────────────────────

/** P2 by nature: how a screen looks or holds up, not whether it works (15 Dec). */
const COSMETIC = /\b(layout|alignment|aligned|overlap|truncat\w*|visual\w*|cosmetic|font|colou?r|spacing|scroll\w*|tooltip|placeholder text|long (?:text|names?|labels?)|rapid\w*|repeated(?:ly)? (?:click|open|switch)\w*|stabilit\w*|crash\w*|flicker\w*|performance|load time|responsive\w*)\b/i;
const ACCESS = /\b(access|permission|role|unauthori[sz]ed|not allowed to (?:see|open|reach)|cannot (?:see|open|reach)|denied)\b/i;
const BLOCKING = /\b(required|mandatory|validation|blocked|cannot (?:save|submit|proceed)|is refused|not saved)\b/i;
const DATA_LOSS = /\b(data loss|lost|loses|deleted|overwrit\w*|not saved|disappear\w*|duplicat\w*|kept|retain\w*)\b/i;

/**
 * Priorities by what a case protects (15 Dec, Crompton: 28 of 81 cases were P0 because every per-variant copy kept it):
 *  P0 = the core flow working at all, a blocking validation, data loss, access control · P1 = secondary behaviour ·
 *  P2 = cosmetic, edge, stability. Then, per scenario, the core happy-path case is never below its edge / negative /
 *  boundary cases (GEMSL 14); then at most ~25% P0 — the least important P0s go to P1, edge cases before core ones.
 */
export function settlePriorities<T extends { id: string; scenario: string; expected: string; type: string; priority: string; scenarioId?: string; harness?: string }>(cases: T[], cap = 0.25): { cases: T[]; log: string[] } {
  const log: string[] = [];
  const out = cases.map((c) => ({ ...c }));
  const rank = (p: string) => ({ P0: 0, P1: 1, P2: 2 })[p as "P0"] ?? 1;
  const set = (c: T, p: "P0" | "P1" | "P2", why: string) => {
    if (c.priority === p) return;
    log.push(`${c.id}: ${c.priority} → ${p} (${why})`);
    c.priority = p;
  };
  const text = (c: T) => `${c.scenario} ${c.expected}`;
  // a refusal of access is an edge of the scenario too (GEMSL 14: "Block creation without access" P0 above its core case)
  const edgeType = (c: T) => /^(Edge|Boundary|Negative|Performance|Security)$/.test(c.type);
  // 1. cosmetic / stability → P2; a harness case is never P0
  for (const c of out) {
    if (COSMETIC.test(c.scenario) && !ACCESS.test(text(c)) && !BLOCKING.test(text(c)) && c.priority !== "P2") set(c, "P2", "cosmetic, edge or stability");
    if (c.harness && c.priority === "P0") set(c, "P1", "needs a developer harness");
  }
  // 2. per scenario: the core happy path is never below its edge cases
  const groups = new Map<string, T[]>();
  for (const c of out) groups.set(c.scenarioId ?? c.id, [...(groups.get(c.scenarioId ?? c.id) ?? []), c]);
  const coreOf = (g: T[]) => g.find((c) => c.type === "Positive" && !c.harness);
  for (const g of groups.values()) {
    const core = coreOf(g);
    if (!core) continue;
    const top = g.filter((c) => c !== core && edgeType(c)).reduce((m, c) => Math.min(m, rank(c.priority)), 9);
    if (top < rank(core.priority)) set(core, (["P0", "P1", "P2"] as const)[top], "the core case of its scenario is never below its edge cases");
  }
  // 3. at most `cap` of the suite P0: demote the least important first
  const limit = Math.max(1, Math.floor(cap * out.length));
  const score = (c: T): number => {
    const t = text(c);
    let s = { Security: 5, Negative: 4, Positive: 3, Integration: 3, Regression: 2, Boundary: 2, Edge: 1, Performance: 1, Observation: 0 }[c.type] ?? 2;
    if (ACCESS.test(t)) s += 1.5;
    if (BLOCKING.test(t)) s += 1;
    if (DATA_LOSS.test(t)) s += 1;
    return s;
  };
  // a core case scores at least what its group's edge cases score, so the edges go first
  const eff = new Map<T, number>();
  for (const g of groups.values()) {
    const core = coreOf(g);
    for (const c of g) eff.set(c, score(c));
    if (core) eff.set(core, Math.max(score(core), ...g.filter((c) => c !== core && edgeType(c)).map((c) => score(c) + 0.1)));
  }
  const p0 = out.filter((c) => c.priority === "P0");
  if (p0.length > limit) {
    const order = [...p0].sort((a, b) => eff.get(a)! - eff.get(b)! || out.indexOf(b) - out.indexOf(a));
    for (const c of order.slice(0, p0.length - limit)) set(c, "P1", `P0 kept to about ${Math.round(cap * 100)}% of the suite; this one protects less than the P0s kept`);
  }
  return { cases: out, log };
}

// ── the volume budget ───────────────────────────────────────────────────────

/**
 * How many distinct requirements a PRD states, for the case budget (15 Dec: at most 1.3× of them). A PRD that numbers
 * its requirements (FR-01, NFR-02, REQ-7 …) is counted by those ids; otherwise its product rules are, at 0.6 each —
 * the reader splits one requirement into about two rules (one per sentence).
 */
export function requirementCount(rules: CoverRule[]): { count: number; how: string } {
  const product = rules.filter((r) => !isProcessRule(r));
  const ids = new Set(product.map((r) => r.text.match(/^\s*\(?((?:N?FR|REQ|BR|UR|US|SR)[-_ ]?\d+(?:\.\d+)?)\b/i)?.[1]?.toUpperCase().replace(/[_ ]/g, "-")).filter(Boolean));
  if (ids.size >= 3) return { count: ids.size, how: `${ids.size} numbered requirements` };
  const n = Math.max(1, Math.ceil(product.length * 0.6));
  return { count: n, how: `${product.length} product rules × 0.6` };
}
export const caseBudget = (rules: CoverRule[]) => Math.max(4, Math.ceil(1.3 * requirementCount(rules).count));

// ── one case per check, not per variant ─────────────────────────────────────

const toks = (t: string) => (t.toLowerCase().match(/[a-z0-9]+/g) ?? []);
const jaccard = (a: string[], b: string[]) => {
  const A = new Set(a), B = new Set(b);
  const inter = [...A].filter((x) => B.has(x)).length;
  return inter / (new Set([...A, ...B]).size || 1);
};
/** The words two titles do NOT share, when they share a prefix and a suffix: "Purchase form dropdowns filter" vs
 *  "BOQ form dropdowns filter" → ["purchase", "boq"]. Undefined when they differ by more than a variant name. */
function variantSpan(a: string, b: string): [string, string] | undefined {
  const A = toks(a), B = toks(b);
  let p = 0;
  while (p < A.length && p < B.length && A[p] === B[p]) p++;
  let q = 0;
  while (q < A.length - p && q < B.length - p && A[A.length - 1 - q] === B[B.length - 1 - q]) q++;
  const mA = A.slice(p, A.length - q), mB = B.slice(p, B.length - q);
  if (!mA.length || !mB.length || mA.length > 4 || mB.length > 4 || p + q < 3) return undefined;
  return [mA.join(" "), mB.join(" ")];
}
const without = (t: string, v: string) => toks(t).join(" ").replace(new RegExp(`\\b${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"), " ").split(/\s+/).filter(Boolean);

/**
 * The same check written once per variant (15 Dec, Crompton: "dropdowns filter partial text" × Purchase / BOQ /
 * Amendment / General, each a P0) becomes ONE case: the first copy stays, its title loses the variant's name, its
 * test data starts "Repeat for each: …", and it keeps the rules and PRD references of all the copies. Copies must sit
 * in the same scenario, on the same side, of the same type, and match word for word once the variant's name is taken
 * out of their title, steps and expected result. Returns the cases and one log line per merge.
 */
export function collapseVariants<T extends { id: string; scenario: string; steps: string[]; expected: string; testData: string; type: string; side?: string; scenarioId?: string; priority: string; sourceStep: string; prdRef?: string }>(cases: T[]): { cases: T[]; log: string[] } {
  const log: string[] = [];
  const gone = new Set<string>();
  const out: T[] = [];
  const rank = (p: string) => ({ P0: 0, P1: 1, P2: 2 })[p as "P0"] ?? 3;
  for (let i = 0; i < cases.length; i++) {
    const a = cases[i];
    if (gone.has(a.id)) continue;
    const variants: string[] = [];
    let merged: T = a;
    for (let j = i + 1; j < cases.length; j++) {
      const b = cases[j];
      if (gone.has(b.id) || b.scenarioId !== a.scenarioId || b.type !== a.type || (b.side ?? "") !== (a.side ?? "")) continue;
      // two end-to-end paths (Forward Dutch / Reverse Dutch) are two journeys, never variants of one check (auction 16)
      if (isE2E(a) || isE2E(b)) continue;
      const span = variantSpan(a.scenario, b.scenario);
      if (!span) continue;
      const [va, vb] = span;
      const body = (c: T, v: string) => without(`${c.steps.join(" ")} ${c.expected}`, v);
      if (jaccard(body(a, va), body(b, vb)) < 0.8) continue;
      if (!variants.length) variants.push(va);
      if (!variants.includes(vb)) variants.push(vb);
      gone.add(b.id);
      const rules = new Set([...(merged.sourceStep.split("·")[0].match(/\bR\d+\b/g) ?? []), ...(b.sourceStep.split("·")[0].match(/\bR\d+\b/g) ?? [])]);
      const tail = merged.sourceStep.includes("·") ? ` ·${merged.sourceStep.split("·").slice(1).join("·")}` : "";
      const refs = [...new Set([...(merged.prdRef ?? "").split(/,\s*/), ...(b.prdRef ?? "").split(/,\s*/)].map((x) => x.trim()).filter(Boolean))];
      merged = { ...merged, sourceStep: `PRD ${[...rules].join(", ") || "—"}${tail}`, prdRef: refs.join(", ") || merged.prdRef, priority: rank(b.priority) < rank(merged.priority) ? b.priority : merged.priority };
      log.push(`${b.id}: the same check as ${a.id} for another variant ("${vb}") — merged into ${a.id}`);
    }
    if (variants.length) {
      const label = (v: string) => a.scenario.match(new RegExp(`\\b${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")}\\b`, "i"))?.[0] ?? v;
      const names = variants.map((v) => (cases.map((c) => c.scenario.match(new RegExp(`\\b${v.replace(/ /g, "\\s+")}\\b`, "i"))?.[0]).find(Boolean) ?? v).replace(/^(?:a|an|the)\s+/i, ""));
      // the variant's name leaves the title ("Purchase form dropdowns …" → "Form dropdowns …", "in every BOQ dropdown"
      // → "in every dropdown"); after a preposition with no noun following it becomes "each type" ("Switch back to BOQ
      // without …" → "Switch back to each type without …")
      const re = new RegExp(`(\\b\\w+\\b)?(\\s*)\\b${label(variants[0]).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b\\s*(\\w+)?`, "i");
      const title = a.scenario
        .replace(re, (_m, before = "", _sp, after = "") => {
          const prep = /^(?:to|from|on|in|into|for|with|by|of|between)$/i.test(before);
          const bare = !after || /^(?:without|and|then|while|after|before|again|or)$/i.test(after);
          return `${before}${prep && bare ? " each type" : ""} ${after}`;
        })
        .replace(/\s{2,}/g, " ")
        .trim();
      const repeat = `Repeat for each: ${names.join(", ")}`;
      merged = { ...merged, scenario: title ? title[0].toUpperCase() + title.slice(1) : a.scenario, testData: merged.testData.startsWith("Repeat for each:") ? merged.testData : `${repeat}\n${merged.testData}`.trim() };
    }
    out.push(merged);
  }
  return { cases: out, log };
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

// ── every variant gets the same checks (GEMSL 9, 15 Dec) ───────────────────

const REPEAT_LINE = /Repeat for each(?: [a-z ]+)?:\s*([^\n]+)/i;
const VARIANT_STOP = new Set(["the", "a", "an", "and", "or", "of", "on", "in", "to", "for", "with", "each", "every", "all", "tab", "tabs", "type", "types", "page", "list", "view"]);
const checkWords = (t: string) => toks(t).filter((w) => !VARIANT_STOP.has(w));
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const variantRe = (v: string, flags = "i") => new RegExp(`\\b${escRe(v).replace(/\s+/g, "\\s+")}\\b`, flags);
/** "Repeat for each: Prospects, OIP, Vendors" → ["Prospects", "OIP", "Vendors"] */
export const repeatList = (testData: string | undefined): string[] =>
  (testData ?? "").match(REPEAT_LINE)?.[1].split(/,|\/|;|\band\b/).map((v) => v.trim().replace(/\.$/, "")).filter((v) => v.length > 1 && v.length < 40) ?? [];

/**
 * The "for each" lists of a suite (tabs, request types…) and the checks each variant gets. A check that most variants
 * of a family have (at least half, at least two) and one lacks is a gap — the GEMSL suite lost the Rejected tab's
 * "all fields empty", "fix and re-apply", "AND-combine" and "zero-match" cases to a per-group cap. A gap is filled:
 * the missing variant joins the check's "Repeat for each" list, or — when the variants were written as separate
 * cases — the last sibling is copied for it, flagged for the tester. A variant with a case of its own on that check
 * (its own behaviour) is left alone; families of fewer than 3 variants are not judged.
 */
export function variantParity<T extends { id: string; scenario: string; steps: string[]; expected: string; testData: string; qaComment?: string; scenarioId?: string }>(cases: T[]): { cases: T[]; log: string[]; gaps: string[] } {
  const log: string[] = [];
  const gaps: string[] = [];
  const out = cases.map((c) => ({ ...c }));
  // families: lists that share two or more members are one family
  const families: string[][] = [];
  for (const list of out.map((c) => repeatList(c.testData)).filter((l) => l.length >= 2)) {
    const lower = list.map((v) => v.toLowerCase());
    const fam = families.find((f) => f.filter((v) => lower.includes(v.toLowerCase())).length >= 2);
    if (fam) for (const v of list) { if (!fam.some((x) => x.toLowerCase() === v.toLowerCase())) fam.push(v); }
    else families.push([...list]);
  }
  for (const fam of families.filter((f) => f.length >= 3)) {
    const strip = (t: string) => fam.reduce((s, v) => s.replace(variantRe(v, "gi"), " "), t);
    type Hit = { c: T; v: string; words: string[]; repeat: boolean };
    const hits: Hit[] = [];
    for (const c of out) {
      const title = c.scenario.replace(/^\s*\[needs dev harness\]\s*/i, "");
      const words = checkWords(strip(title));
      if (!words.length) continue;
      const listed = repeatList(c.testData);
      for (const v of fam) {
        const inList = listed.some((x) => x.toLowerCase() === v.toLowerCase());
        if (inList || variantRe(v).test(title)) hits.push({ c, v, words, repeat: inList });
      }
    }
    // one check = titles alike once the variant's name is gone
    const checks: Hit[][] = [];
    for (const h of hits) {
      const k = checks.find((g) => jaccard(g[0].words, h.words) >= 0.7);
      if (k) k.push(h);
      else checks.push([h]);
    }
    for (const g of checks) {
      const has = new Set(g.map((h) => h.v.toLowerCase()));
      if (has.size < 2 || has.size < Math.ceil(fam.length / 2) || has.size === fam.length) continue;
      for (const v of fam.filter((x) => !has.has(x.toLowerCase()))) {
        // its own behaviour: a case naming the variant on a near check (it may differ on purpose)
        const own = hits.some((h) => h.v.toLowerCase() === v.toLowerCase() && jaccard(h.words, g[0].words) >= 0.5);
        if (own) continue;
        const label = strip(g[0].c.scenario).replace(/\s{2,}/g, " ").trim();
        const listCase = g.find((h) => h.repeat)?.c;
        if (listCase) {
          listCase.testData = listCase.testData.replace(REPEAT_LINE, (m) => `${m.replace(/\s+$/, "")}, ${v}`);
          log.push(`${listCase.id}: ${v} added to "Repeat for each" — the other ${has.size} variants have this check ("${label}")`);
        } else {
          const src = g[g.length - 1].c;
          const from = g[g.length - 1].v;
          const swap = (t: string) => t.replace(variantRe(from, "gi"), v);
          const copy = { ...src, id: `${src.id}.${v.toLowerCase().replace(/[^a-z0-9]+/g, "")}`, scenario: swap(src.scenario), steps: src.steps.map(swap), expected: swap(src.expected), testData: swap(src.testData), qaComment: `[added for ${v}] The other ${has.size} variants have this check; confirm it applies to ${v}.${src.qaComment ? ` ${src.qaComment}` : ""}` };
          out.splice(out.indexOf(src) + 1, 0, copy);
          log.push(`${copy.id}: copied from ${src.id} for ${v} — the other ${has.size} variants have this check ("${label}")`);
        }
        gaps.push(`${v}: "${label}"`);
      }
    }
  }
  return { cases: out, log, gaps };
}

// ── plain sorting is Positive (GEMSL 11, 15 Dec) ───────────────────────────

const SORTING = /\bsort(?:s|ed|ing)?\b|\bascending\b|\bdescending\b|\border(?:ed)? by\b/i;
/** Sorting that IS an edge: blanks, ties, mixed or odd values, paging, races. */
const SORT_EDGE = /\b(?:blank|empty|null|missing|tie|ties|equal|same value|duplicate|mixed|special char|unicode|negative|zero|decimal|leading zero|pagination|next page|across pages|race|while loading|stale|time ?zone)\b/i;

/** Ordinary number / date / text sorting is the feature working: Positive, not Edge (46 of 98 GEMSL cases were Edge). */
export function settleSorting<T extends { id: string; scenario: string; steps: string[]; expected: string; type: string }>(cases: T[]): { cases: T[]; log: string[] } {
  const log: string[] = [];
  const out = cases.map((c) => {
    if (c.type !== "Edge" || !SORTING.test(`${c.scenario} ${c.steps.join(" ")}`) || SORT_EDGE.test(`${c.scenario} ${c.expected}`)) return c;
    log.push(`${c.id}: Edge → Positive (plain sorting is the feature working)`);
    return { ...c, type: "Positive" };
  });
  return { cases: out, log };
}

// ── concrete expected results (GEMSL 13, 15 Dec) ───────────────────────────

const ASK_LINE = /\bExact ([\w ]{2,40}?) not in the PRD:?\s*([^.;\n]+)/i;
/**
 * No placeholder in an expected result. A value the tester picks (`<REQUEST_TITLE>`, `<SEARCH>`) becomes plain words
 * ("the request title"); a value the PRD does not give (`"<approved validation message>"`, "(to confirm)", TBD)
 * becomes what the tester sees ("a validation error is shown") and the exact wording goes to the open questions —
 * as does any "Exact … not in the PRD: …" the writer noted in qaComment.
 */
export function concreteExpected<T extends { id: string; scenario: string; expected: string; qaComment?: string }>(cases: T[]): { cases: T[]; log: string[]; questions: string[] } {
  const log: string[] = [];
  const questions: string[] = [];
  const out = cases.map((c) => {
    let e = c.expected;
    const asks: string[] = [];
    // a value the tester picks: ALL_CAPS, named in the steps or data
    e = e.replace(/<([A-Z][A-Z0-9_ ]{1,40})>/g, (_m, k: string) => `the ${k.toLowerCase().replace(/_/g, " ").trim()}`);
    // a value nobody gave: a message → what the tester sees
    e = e.replace(/["“]?<([^<>\n]{2,80})>["”]?/g, (_m, k: string) => {
      asks.push(k.trim());
      if (/\b(?:error|validation|invalid)\b/i.test(k)) return "a validation error";
      if (/\b(?:message|text|wording|toast|warning|label|title)\b/i.test(k)) return "a message";
      return `the ${k.trim()}`;
    });
    if (/\(to confirm\)/i.test(e)) {
      asks.push("the expected result above");
      e = e.replace(/\s*\(to confirm\)/gi, "");
    }
    if (/\b(?:TBD|TODO)\b/.test(e)) {
      asks.push("the value marked TBD");
      e = e.replace(/\s*\b(?:TBD|TODO)\b\s*/g, " ");
    }
    e = e.replace(/[ \t]{2,}/g, " ").replace(/\b(a|the) (?:a|the) /gi, "$1 ").trim();
    const noted = (c.qaComment ?? "").match(ASK_LINE);
    if (noted) questions.push(`${c.id} (${clipWords(c.scenario)}): what is the exact ${noted[1].trim()}? ${noted[2].trim()}`);
    for (const a of asks) questions.push(`${c.id} (${clipWords(c.scenario)}): the PRD does not give ${a === "the expected result above" ? "the exact expected result" : a === "the value marked TBD" ? "a value the case needs" : `the exact ${a}`} — what should the tester see? Now: "${clipWords(e, 24)}"`);
    if (e === c.expected) return c;
    log.push(`${c.id}: expected result made concrete (${asks.length ? `asked: ${asks.join(", ")}` : "a picked value in plain words"})`);
    return { ...c, expected: e };
  });
  return { cases: out, log, questions };
}
const clipWords = (t: string, n = 10) => {
  const w = t.split(/\s+/);
  return w.length > n ? `${w.slice(0, n).join(" ")}…` : t;
};

// ── the auction benchmark (changes 15-22, 15 Dec) ──────────────────────────

/** An end-to-end journey: its title starts "End-to-end:" (or "E2E"). */
export const isE2E = (c: { scenario?: string }) => /^\s*(?:\[[^\]]*\]\s*)?(?:end[- ]to[- ]end|e2e)\b/i.test(c.scenario ?? "");

// 15. at most 5 variants in one case
export const MAX_VARIANTS = 5;
const repeatBody = (testData: string | undefined) => (testData ?? "").match(REPEAT_LINE)?.[1] ?? "";
/** "Repeat for each: A, B, C; A: 10 × 100; B: …" → head ["A","B","C"], tail ["A: 10 × 100", "B: …"]. */
function repeatParts(testData: string | undefined): { head: string[]; tail: string[] } {
  const body = repeatBody(testData);
  if (!body) return { head: [], tail: [] };
  const [h, ...t] = body.split(/;\s*/);
  return { head: h.split(/,\s*/).map((v) => v.trim().replace(/\.$/, "")).filter((v) => v.length > 1), tail: t.map((s) => s.trim()).filter(Boolean) };
}
/** A fixture segment with an outcome of its own ("FR-40 V3 revised H1 1,050: blocked 1,040, accepted 1,050.01"). */
const FIXTURE = /\d.*\b(?:blocked|accepted|rejected|allowed|=|H1|L1|wins?|winner)\b|\b(?:blocked|accepted)\b.*\d/i;
/**
 * How many variants a case runs: the items of its "Repeat for each" list; when that list is a single item, the
 * fixtures after it that each carry their own outcome (the auction TC-03.03: "Forward Dutch and Forward Knockout for
 * every fixture; Reference H1 1,000: blocked …; FR-40 …: blocked …" — about 20 runs in one case).
 */
export function variantCount(testData: string | undefined): number {
  const { head, tail } = repeatParts(testData);
  if (head.length >= 2) return head.length;
  const fixtures = tail.filter((s) => FIXTURE.test(s)).length;
  return Math.max(head.length, fixtures);
}

/**
 * A case over more than 5 variants is split (auction: TC-03.02 had 13, TC-03.03 about 20): items that share a first
 * word stay together ("FR-22 Forward" / "FR-22 Reverse"), groups are packed into parts of at most 5, and each part
 * keeps the fixtures that name its variants plus the ones that name none. A part's title says which group it runs.
 */
export function capVariants<T extends { id: string; scenario: string; testData: string; qaComment?: string }>(cases: T[], max = MAX_VARIANTS): { cases: T[]; log: string[] } {
  const log: string[] = [];
  const out: T[] = [];
  for (const c of cases) {
    if (isE2E(c) || variantCount(c.testData) <= max) {
      out.push(c);
      continue;
    }
    const { head, tail } = repeatParts(c.testData);
    // the units being split: the list's items, or (one-item list) its outcome fixtures
    const byHead = head.length >= 2;
    const units = byHead ? head : tail.filter((s) => FIXTURE.test(s));
    const shared = byHead ? tail : tail.filter((s) => !FIXTURE.test(s));
    const key = (u: string) => (u.match(/^[^\s:]+/)?.[0] ?? u).toLowerCase();
    const groups: string[][] = [];
    for (const u of units) {
      const g = groups.find((x) => key(x[0]) === key(u) && x.length < max);
      if (g) g.push(u);
      else groups.push([u]);
    }
    // pack groups into parts of at most `max`, in order
    const parts: string[][] = [];
    for (const g of groups) {
      const p = parts[parts.length - 1];
      if (p && p.length + g.length <= max) p.push(...g);
      else parts.push([...g]);
    }
    const rest = (c.testData ?? "").replace(REPEAT_LINE, "").replace(/^\s*\n/, "").trim();
    parts.forEach((p, k) => {
      const keys = new Set(p.map(key));
      const own = byHead ? tail.filter((s) => keys.has(key(s)) || p.some((u) => s.toLowerCase().startsWith(u.toLowerCase()))) : [];
      const neutral = byHead ? tail.filter((s) => !units.some((u) => key(s) === key(u) || s.toLowerCase().startsWith(u.toLowerCase()))) : shared;
      const line = byHead
        ? `Repeat for each: ${p.join(", ")}${[...own, ...neutral].length ? `; ${[...own, ...neutral].join("; ")}` : ""}`
        : `Repeat for each: ${head.join(", ")}${[...p, ...neutral].length ? `; ${[...p, ...neutral].join("; ")}` : ""}`;
      const label = p.length === 1 ? p[0].split(":")[0] : `${p[0].split(":")[0]} … ${p[p.length - 1].split(":")[0]}`;
      out.push({ ...c, id: `${c.id}-v${k + 1}`, scenario: `${c.scenario} (${clipWords(label, 8)})`, testData: rest ? `${line}\n${rest}` : line });
    });
    log.push(`${c.id}: ${units.length} variants split into ${parts.length} cases of at most ${max}`);
  }
  return { cases: out, log };
}

// 17. no masked or placeholder values
/** What a tester cannot check: a mask (••••), a lost glyph (■), a placeholder (<…>), "(to confirm)", TBD. */
export function maskedIn(expected: string | undefined): string[] {
  const e = expected ?? "";
  const out: string[] = [];
  if (/[•●]{2,}|\*{4,}/.test(e)) out.push("••••");
  if (/[■■�]/.test(e)) out.push("■");
  if (/<[^<>\n]{2,80}>/.test(e)) out.push("<…>");
  if (/\(to confirm\)|\bto confirm\b/i.test(e)) out.push("to confirm");
  if (/\b(?:TBD|TODO)\b/.test(e)) out.push("TBD");
  return out;
}
/** ■ next to an amount is the rupee sign the PDF text lost ("■1,000.00" → "₹1,000.00"); any other ■ goes. */
export const rupee = (t: string) => t.replace(/[■■](?=\s?\d)/g, "₹").replace(/\s?[■■�]\s?/g, " ");
/**
 * The output check: an expected result keeps no mask or lost glyph. ■ is mended (it is ₹); a mask cannot be — the case
 * is listed as REJECTED with an open question asking for the PRD's literal value. Every text field is mended for ■.
 */
export function unmask<T extends { id: string; scenario: string; expected: string; steps: string[]; testData: string; preconditions?: string; qaComment?: string }>(cases: T[]): { cases: T[]; log: string[]; questions: string[]; rejected: string[] } {
  const log: string[] = [];
  const questions: string[] = [];
  const rejected: string[] = [];
  const out = cases.map((c) => {
    const n = { ...c, scenario: rupee(c.scenario), expected: rupee(c.expected), steps: c.steps.map(rupee), testData: rupee(c.testData), ...(c.preconditions ? { preconditions: rupee(c.preconditions) } : {}), ...(c.qaComment ? { qaComment: rupee(c.qaComment) } : {}) };
    if (JSON.stringify(n) !== JSON.stringify(c)) log.push(`${c.id}: ■ read back as ₹`);
    const left = maskedIn(n.expected);
    if (left.length) {
      rejected.push(`${c.id} (${left.join(", ")})`);
      questions.push(`${c.id} (${clipWords(c.scenario)}): the expected result has a masked value (${left.join(", ")}) — what exact code, message or amount does the PRD give?`);
    }
    return n as T;
  });
  return { cases: out, log, questions, rejected };
}

// 18. never invent a client, tenant or org
const ORG_LINE = /^\s*(?:client|tenant|company|organi[sz]ation|org|customer|buyer (?:org|company|account)|account)\s*(?:name)?\s*[:=–-]\s*(.+?)\s*$/i;
/**
 * A "Client: …" / "Tenant: …" / "Org: …" line in test data or preconditions whose name the PRD does not contain is
 * dropped (auction: "Client: PROCOL DEMO" — the account picked on screen, not the PRD's; the PRD said the client is not
 * named). A name the PRD gives stays. "any other client" and other descriptions stay too.
 */
export function dropInventedOrgs<T extends { id: string; testData: string; preconditions?: string }>(cases: T[], prdText: string): { cases: T[]; log: string[] } {
  const log: string[] = [];
  const prd = prdText.toLowerCase();
  const invented = (name: string) => {
    const v = name.replace(/[."']+$/g, "").trim();
    if (!v || /^(?:any|another|a |an |the |other|not named|none|n\/a|—|-)/i.test(v)) return false;
    return !prd.includes(v.toLowerCase());
  };
  const clean = (t: string, where: string, id: string) =>
    t
      .split("\n")
      .filter((l) => {
        const m = l.match(ORG_LINE);
        if (!m || !invented(m[1])) return true;
        log.push(`${id}: "${l.trim()}" removed from ${where} — the PRD names no such client`);
        return false;
      })
      .join("\n");
  const out = cases.map((c) => ({ ...c, testData: clean(c.testData ?? "", "test data", c.id), ...(c.preconditions ? { preconditions: clean(c.preconditions, "preconditions", c.id) } : {}) }));
  return { cases: out, log };
}

// 19. "the same for all users" needs two different accounts
const SAME_FOR_ALL = /\b(?:same|identical|consistent)\b[\w ,'-]{0,40}\b(?:for|to|across) (?:all|every|each|both)\b[\w ]{0,15}\b(vendors?|users?|bidders?|participants?|buyers?|suppliers?)\b|\b(?:all|every|each|both) (vendors?|users?|bidders?|participants?|suppliers?) (?:see|sees|get|gets|receive|receives|are shown)\b[\w ]{0,15}\b(?:same|identical)\b/i;
const ONE_ACCOUNT = /\b(?:two|2|second|another|other|new) (?:browser )?(?:tabs?|windows?)\b|\bsame (?:vendor|user|login|account|session)\b|\bincognito\b/i;
/**
 * A check that something is the same for every user / vendor is proved on two DIFFERENT accounts of that role (auction:
 * "same price for all vendors" ran in two tabs of one vendor). Tabs become two accounts; a case naming no second
 * account gets the precondition.
 */
export function twoAccounts<T extends { id: string; scenario: string; steps: string[]; expected: string; preconditions?: string }>(cases: T[]): { cases: T[]; log: string[] } {
  const log: string[] = [];
  const out = cases.map((c) => {
    const m = `${c.scenario} ${c.expected}`.match(SAME_FOR_ALL);
    if (!m) return c;
    const role = roleOf(m);
    if (onTwoAccounts(c, role)) return c;
    const swap = (t: string) => t.replace(/\b(?:two|2) (?:browser )?(?:tabs|windows)(?: of (?:the )?same [\w ]{1,20}?)?\b/gi, `two different ${role} accounts`).replace(/\b(?:a |the )?(?:second|another|other|new) (?:browser )?(?:tab|window)\b/gi, `a second ${role} account`);
    const pre = `Two different ${role} accounts signed in, in separate browsers (not two tabs of one account).`;
    const n = { ...c, steps: c.steps.map(swap), preconditions: c.preconditions && !/two different/i.test(c.preconditions) ? `${pre} ${c.preconditions}` : c.preconditions || pre };
    log.push(`${c.id}: "the same for every ${role}" is proved on two different ${role} accounts, not one account twice`);
    return n;
  });
  return { cases: out, log };
}

const roleOf = (m: RegExpMatchArray) => (m[1] ?? m[2] ?? "user").toLowerCase().replace(/s$/, "");
const onTwoAccounts = (c: { steps: string[]; preconditions?: string }, role: string) => {
  const all = `${c.steps.join(" ")} ${c.preconditions ?? ""}`;
  const two = new RegExp(`\\b(?:two|2) (?:different |separate )?${role}s?(?: accounts?| logins?)?\\b|\\b${role} [A-Z0-9]{1,3}\\b.*\\b${role} [A-Z0-9]{1,3}\\b|\\b(?:as|sign in as|log in as) V[A-Z0-9]{1,2}\\b.*\\bV[A-Z0-9]{1,2}\\b`, "i");
  return two.test(all) && !ONE_ACCOUNT.test(all);
};
/**
 * The PRD's "same for all vendors" rules no case proves on two different accounts (auction: FR-61 "All vendors see the
 * same round number, price and remaining time" was checked in two tabs of one vendor login, TC-05.03).
 */
export function missingTwoAccounts(rules: CoverRule[], cases: Array<{ scenario: string; expected: string; steps: string[]; preconditions?: string }>): Array<{ rule: CoverRule; role: string }> {
  const out: Array<{ rule: CoverRule; role: string }> = [];
  for (const r of rules) {
    const m = isProcessRule(r) ? null : r.text.match(SAME_FOR_ALL);
    if (!m) continue;
    const role = roleOf(m);
    if (!cases.some((c) => asserts(r, c) >= 0.34 && onTwoAccounts(c, role))) out.push({ rule: r, role });
  }
  return out;
}

// 20. every notification the PRD lists, for each recipient
const NOTIFY = /\b(?:notif\w*|told|informed|alerted|emailed|e-?mail|sms|alert)\b/i;
const EVENTS: Array<[string, RegExp]> = [
  ["start", /\bstart(?:s|ed|ing)?\b|\bgoes live\b|\blaunch\w*/i],
  ["close", /\bclos(?:e|es|ed|ing)\b|\bends?\b|\bended\b/i],
  ["cancel", /\bcancel\w*/i],
  ["award", /\baward\w*/i],
  ["extend", /\bextend\w*|\bextension\b/i],
  ["publish", /\bpublish\w*|\binvit\w*/i],
  ["reject", /\breject\w*/i],
  ["approve", /\bapprov\w*/i],
];
const RECIPIENTS: Array<[string, RegExp]> = [
  ["winner", /\bwinn(?:er|ing vendor)s?\b/i],
  ["buyer", /\bbuyers?\b/i],
  ["approver", /\bapprovers?\b/i],
  ["participants", /\b(?:all )?participants?\b|\beveryone\b|\ball (?:invited )?vendors\b/i],
  ["vendors", /\b(?:invited |other |losing )?vendors?\b|\bsuppliers?\b|\bbidders?\b/i],
];
/**
 * The notifications a PRD lists, as event × recipient (auction: "Vendors are notified when the auction starts; all
 * participants are told when it closes or is cancelled", "Winner and buyer are notified" of the award), and the ones
 * no case's expected result asserts.
 */
const TOLD = /\b(?:is|are|get|gets|will be|must be|should be)\s+(?:notified|told|informed|alerted|emailed)\b|\breceives? (?:a |an )?(?:notification|email|alert)\b/gi;
export function notificationPairs(rules: CoverRule[]): Array<{ rule: string; event: string; to: string }> {
  const out: Array<{ rule: string; event: string; to: string }> = [];
  const recipients = (span: string) => {
    // "the winner" is a vendor: "vendors" only when the span names vendors apart from the winner
    const to = RECIPIENTS.filter(([k, re]) => re.test(k === "vendors" ? span.replace(/\bwinn(?:er|ing vendor)s?\b/gi, " ") : span)).map(([k]) => k);
    return to.filter((k) => !(k === "vendors" && to.includes("participants")));
  };
  for (const r of rules) {
    if (isProcessRule(r) || !NOTIFY.test(r.text)) continue;
    for (const s of r.text.split(/(?<=[.;])\s+/).filter((x) => NOTIFY.test(x))) {
      const hits = [...s.matchAll(TOLD)];
      // who: the words just before "are notified" (after the last comma / "which"); what: the clause after it
      const parts = hits.length
        ? hits.map((m, i) => ({
            who: (s.slice(hits[i - 1] ? hits[i - 1].index! + hits[i - 1][0].length : 0, m.index).split(/[,;]|\bwhich\b|\bthat\b|\bthen\b|\band (?=all\b)/i).pop() ?? "").split(/\s+/).slice(-6).join(" "),
            when: s.slice(m.index! + m[0].length, hits[i + 1]?.index ?? s.length),
          }))
        : [{ who: s, when: s }];
      for (const { who, when } of parts) {
        let ev = EVENTS.filter(([, re]) => re.test(when)).map(([e]) => e);
        if (!ev.length) ev = EVENTS.filter(([, re]) => re.test(s)).map(([e]) => e);
        if (!ev.length) ev = EVENTS.filter(([, re]) => re.test(r.text)).map(([e]) => e).slice(0, 1);
        for (const e of ev) for (const t of recipients(who)) if (!out.some((x) => x.event === e && x.to === t)) out.push({ rule: r.id, event: e, to: t });
      }
    }
  }
  return out;
}
export function missingNotifications(rules: CoverRule[], cases: Array<{ scenario: string; expected: string; steps?: string[] }>): Array<{ rule: string; event: string; to: string }> {
  const ev = new Map(EVENTS);
  const rc = new Map(RECIPIENTS);
  return notificationPairs(rules).filter(
    (p) =>
      !cases.some((c) => {
        // the lines of the expected result that speak of a notification
        const lines = c.expected.split(/\n|;|(?<=\.)\s+/).filter((l) => NOTIFY.test(l));
        const ctx = `${c.scenario} ${(c.steps ?? []).join(" ")}`;
        // the winner may be named by the PRD's own fixture ("VB is notified of the award" where VB shows Awarded)
        // the participants of an auction are its vendors: "the vendor receives a closure notification" counts
        const to = (l: string) => rc.get(p.to)!.test(l) || (p.to === "participants" && /\b(?:vendors?|V[A-Z0-9]{1,2}|both|each|every)\b/.test(l)) || (p.to === "winner" && /\b(?:V[A-Z0-9]{1,2}|vendor [A-Z0-9]{1,3})\b/.test(l) && /\bawarded\b|\bwins\b|\bwinner\b/i.test(c.expected));
        return lines.some((l) => to(l) && (ev.get(p.event)!.test(l) || ev.get(p.event)!.test(ctx)));
      }),
  );
}

// 21. the priority floor
const ISOLATION = /\b(?:isolat\w*|data isolation|cross[- ](?:tenant|client|company|account)|other (?:tenant|client|company|account|vendor)s?'?s? (?:data|bids?|prices?|records?)|access control|unauthori[sz]ed|without (?:access|permission|the role)|no access|permission|cannot (?:see|view|open|reach) (?:other|another|the other)|hidden from (?:other|another))\b/i;
const CONCURRENCY = /\b(?:concurren\w*|race|racing|simultaneous\w*|at the same (?:time|moment|second|instant)|both (?:vendors? )?(?:accept|bid|click)\w*|double[- ]?click\w*|parallel|two (?:users|vendors|buyers|sessions) (?:at once|together))\b/i;
const MONEY = /\b(?:price|prices|amount|total|sum total|bid|bids|tax|gst|rate|cost|₹|rupees?|currency|h1|l1|tick|start(?:ing)? price|end price|value)\b/i;
const CRITICAL = /\b(?:award\w*|purchase order|\bpo\b|sales document|rank\w*|h1|l1|approval|price|total|bid)\b/i;
/**
 * P0 whatever the cap (auction 21): data isolation / access control, concurrency and races, money and price validation,
 * regression of unchanged critical rules, and an end-to-end main path. Cosmetic cases are left alone.
 */
export function floorWhy(c: { scenario: string; expected?: string; type?: string }): "" | "data isolation / access control" | "concurrency / race" | "money / price validation" | "regression of an unchanged critical rule" | "an end-to-end main path" {
  const t = `${c.scenario} ${c.expected ?? ""}`;
  const title = c.scenario;
  if (COSMETIC.test(title) && !/race|concurren|simultaneous/i.test(title)) return "";
  if (c.type === "Security" || ISOLATION.test(t)) return "data isolation / access control";
  if (CONCURRENCY.test(title) || (c.type === "Edge" && CONCURRENCY.test(t))) return "concurrency / race";
  if (/^(?:Negative|Boundary)$/.test(c.type ?? "") && MONEY.test(title)) return "money / price validation";
  if (c.type === "Regression" && CRITICAL.test(t)) return "regression of an unchanged critical rule";
  if (isE2E(c)) return "an end-to-end main path";
  return "";
}
export function priorityFloor<T extends { id: string; scenario: string; expected: string; type: string; priority: string }>(cases: T[]): { cases: T[]; log: string[] } {
  const log: string[] = [];
  const out = cases.map((c) => {
    if (c.priority === "P0") return c;
    const why = floorWhy(c);
    if (!why) return c;
    log.push(`${c.id}: ${c.priority} → P0 (always P0: ${why})`);
    return { ...c, priority: "P0" };
  });
  return { cases: out, log };
}

// 22. a buyer-side case for every live view / monitoring rule
const LIVE_VIEW = /\b(?:live (?:view|monitor\w*|dashboard|screen|status|board|page)|monitor\w*|real[- ]?time (?:view|status|updates?)|watch(?:es)? (?:the )?(?:auction|bids?|rounds?|progress)|as it happens|in real time)\b/i;
/** The live-view / monitoring rules no buyer-side case asserts (auction: the buyer's Knockout live view was missed). */
export function missingBuyerLiveView(rules: CoverRule[], cases: Array<{ scenario: string; expected: string; side?: string; user?: string; steps: string[]; preconditions?: string; prdRef?: string; sourceStep?: string; harness?: string }>): CoverRule[] {
  // a plain buyer case: a live view seen only inside a dev-harness race case is not tested (auction: FR-81 / TC-13.01)
  const buyerCases = cases.filter((c) => {
    if (c.harness || /^\s*\[needs dev harness\]/i.test(c.scenario)) return false;
    const who = `${c.side ?? ""} ${c.user ?? ""}`;
    if (who.trim()) return /buyer|admin|approver/i.test(who) && !/vendor|supplier/i.test(c.side ?? "");
    return sidesOf(c).includes("buyer");
  });
  // the words of a section that set it apart ("Knockout" in "§7 Forward Knockout auction"): those fewer than half the
  // cases use — a Dutch buyer view does not prove the Knockout one (auction: FR-81 matched TC-05.04 on generic words)
  const caseWords = cases.map((c) => contentWords(`${c.scenario} ${c.steps.join(" ")} ${c.expected}`));
  const rare = (w: string) => caseWords.filter((x) => x.has(w)).length < Math.max(2, cases.length * 0.5);
  return rules.filter((r) => {
    // a roles list ("Buyer can create …, monitor and cancel auctions, award …") is not a live-view rule
    if (isProcessRule(r) || r.kind === "role" || !LIVE_VIEW.test(r.text) || /\bvendors? (?:only|portal only)\b/i.test(r.text) || (r.text.match(/,/g) ?? []).length >= 5) return false;
    const marks = [...contentWords(r.feature ?? "")].filter(rare);
    // … or the case cites the rule's own section ("§7.10", not "§7.1") or the rule itself
    const secNo = (r.feature ?? "").match(/\d+(?:\.\d+)*/)?.[0];
    const cites = (c: { prdRef?: string; sourceStep?: string }) =>
      new RegExp(`\\b${r.id}\\b`).test(`${c.sourceStep ?? ""} ${c.prdRef ?? ""}`) || (!!secNo && new RegExp(`§\\s?${secNo.replace(/\./g, "\\.")}(?![\\d.])`).test(c.prdRef ?? ""));
    return !buyerCases.some((c) => {
      const t = `${c.scenario} ${c.steps.join(" ")} ${c.expected}`;
      const w = contentWords(t);
      return asserts(r, c) >= 0.34 && LIVE_VIEW.test(t) && (!marks.length || marks.some((m) => w.has(m)) || cites(c));
    });
  });
}

const NOTICE: Record<string, string> = { start: "that the auction has started", close: "that the auction has closed", cancel: "that the auction was cancelled", award: "of the award", publish: "that the event is published", extend: "of the extension", reject: "of the rejection", approve: "of the approval" };
const WHO: Record<string, string> = { vendors: "The invited vendors are", participants: "All participants are", winner: "The winner is", buyer: "The buyer is", approver: "The approver is" };
/**
 * The fallback for 20 (auction run 2: the gap pass called "vendors are told of a cancellation" already proved; no case
 * asserted it): each notification still unasserted goes, as the PRD's own words, into the expected result of the
 * runnable case that triggers the event — its title names the event, else its steps do.
 */
export function assertNotifications<T extends { id: string; scenario: string; steps: string[]; expected: string; harness?: string }>(rules: CoverRule[], cases: T[]): { cases: T[]; log: string[]; open: string[] } {
  const log: string[] = [];
  const open: string[] = [];
  const out = cases.map((c) => ({ ...c }));
  const ev = new Map(EVENTS);
  for (const p of missingNotifications(rules, out)) {
    const re = ev.get(p.event)!;
    const plain = out.filter((c) => !c.harness && !/^\s*\[needs dev harness\]/i.test(c.scenario));
    const host = plain.find((c) => re.test(c.scenario)) ?? plain.find((c) => re.test(c.steps.join(" ")));
    if (!host) {
      open.push(`${p.rule}: ${p.to} notified on ${p.event}`);
      continue;
    }
    host.expected = `${host.expected.replace(/\s+$/, "")}\n${WHO[p.to] ?? `The ${p.to} are`} notified ${NOTICE[p.event] ?? `of the ${p.event}`} (${p.rule}).`;
    log.push(`${host.id}: asserts the ${p.event} notification to ${p.to} (${p.rule}) — no case did`);
  }
  return { cases: out, log, open };
}
