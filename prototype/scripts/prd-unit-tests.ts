/**
 * The PRD test-case writer's text, types, coverage and export — `npm run prd:unit`
 * (2 Dec: the GMMCO duplicate-amendment sheet cut cells mid-word, printed "[object Object]", numbered steps twice,
 * typed plain regressions Bug-confirm, called refusal rules "positive only" and asked open questions twice).
 * 11 Dec (KFIN document match, Aanya's refinement rules): at most 3 checks per case, one side per case, a PRD ref in
 * the QA Comment, developer-tooling steps flagged, a documented known behaviour tagged [known-behaviour] — not
 * Bug-confirm — and coverage labelled "positive only" / "has a negative/boundary".
 *
 * The export is tested through the page's own code (public/prdSheet.js + public/bugsExport.js, loaded as they are)
 * and every cell is read back out of the sheet XML and compared with the case it came from.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import {
  cellText,
  cleanSteps,
  compactSteps,
  coverageOf,
  dedupeQuestions,
  formatIssues,
  htmlToText,
  numberSteps,
  renumber,
  scopedDataRules,
  settleType,
  unconfirmedKnown,
  stepText,
  checksIn,
  sidesOf,
  sideName,
  harnessNeed,
  tagKnown,
} from "../src/prd/caseText.js";
import { tidyScenarios } from "../src/routes/runCases.js";

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

/** The page's export code, as the browser runs it. */
function page() {
  const window: any = {};
  const ctx = vm.createContext({ window, TextEncoder, Blob, URL, console, document: { createElement: () => ({ click() {}, remove() {} }), body: { appendChild() {} } } });
  for (const f of ["prdSheet.js", "bugsExport.js"]) vm.runInContext(readFileSync(join(PUBLIC, f), "utf8"), ctx, { filename: f });
  return { sheet: window.spinePrdSheet, xl: window.spineBugExport };
}
const unxml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#10;/g, "\n").replace(/&amp;/g, "&");
/** Every cell of a worksheet: { "A1": "TC ID", … } */
function cells(xml: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"[^>]*><is><t xml:space="preserve">([\s\S]*?)<\/t><\/is><\/c>/g)) out[m[1]] = unxml(m[2]);
  return out;
}

const LONG_EXPECTED =
  "Tab 2 shows exactly “An amendment already exists for this version. Open the latest version to amend it.” and the Versions list still has one new version. " +
  "No two rows share a parent_record_id unless one of them is Rejected (status 4). ".repeat(12) +
  "The latest version opens and can be edited.";
const LONG_STEP =
  "In the stale tab that still shows version 1 as Released, click Amend PO without refreshing and wait for the response; " +
  "then refresh the Versions list and count the versions and the version statuses shown, comparing them with the list before the click, ".repeat(3) +
  "and keep the tab open.";
/** What the model hands back: numbered steps, an object as test data, long text. */
const MODEL_CASE = {
  title: "Retry Amend PO from a stale tab after the amendment finished",
  preconditions: "Guard ON for GMMCO; PO 6600000117 Released, version 1, no amendment; open in two tabs. ".repeat(6).trim(),
  steps: ["1. Open PO 6600000117 in tab 1 and tab 2.", "2. 2. Click Amend PO in tab 1 and wait until version 2 opens.", `3) ${LONG_STEP}`, "Step 4: Refresh tab 2."],
  testData: { po: "6600000117", lines: 13, status: "Released, version 1", tabs: ["tab 1", "tab 2"], record: { id: 18132 } },
  expected: LONG_EXPECTED,
  qaComment: "[KNOWN BEHAVIOUR] " + "Assumes the guard is on for the whole of company 47053; confirm with dev. ".repeat(8).trim(),
  type: "Negative",
  priority: "P0",
  rules: ["R4", "R5"],
  prdRef: "AMD_003",
};

// ── A1–A3: the export ────────────────────────────────────────────────────────

test("A1: no cell is cut — every exported cell equals its source text, and none ends mid-word", () => {
  const [c] = tidyScenarios([{ sc: { title: "Stale page", covers: "", category: "Functional" }, cases: [MODEL_CASE] }], undefined, 3, 40);
  assert.equal(c.expected, LONG_EXPECTED, "expected kept whole on the server");
  assert.ok(c.steps.some((s) => s.endsWith("and keep the tab open.")), "the long step kept whole on the server");
  assert.equal(c.qaComment, MODEL_CASE.qaComment, "QA comment kept whole");
  const { sheet, xl } = page();
  const built = sheet.build({ prd: { name: "GMMCO guard", module: "Purchase Orders", openQuestions: [], known: [] }, cases: [c], coverage: [] });
  const got = cells(xl.sheetXml(built.rows, built.columns));
  const col = (h: string) => String.fromCharCode(65 + built.columns.findIndex((x: any) => x[0] === h));
  assert.equal(got[`${col("Expected Result")}2`], LONG_EXPECTED);
  assert.equal(got[`${col("Preconditions")}2`], MODEL_CASE.preconditions);
  // the QA Comment is the comment whole, after the PRD ref (11 Dec)
  assert.equal(got[`${col("QA Comment")}2`], `PRD ref: ${c.prdRef}. ${MODEL_CASE.qaComment}`);
  assert.equal(got[`${col("Test Steps")}2`], c.steps.map((s, i) => `${i + 1}. ${s}`).join("\n"));
  for (const [ref, v] of Object.entries(got)) {
    const source = [c.id, c.scenario, c.preconditions, c.expected, sheet.qaCell(c), c.testData, numberSteps(c.steps), c.prdRef, c.type, c.priority];
    if (Number(ref.replace(/\D/g, "")) === 1) continue; // the header
    // a cell either is a source text or is made of them (Module, Test Scenario)
    // a long cell must be one of the case's texts exactly — a cut one (ending mid-word) is not
    if (v.length > 40) assert.ok(source.includes(v), `${ref} differs from its source text (cut?): …${v.slice(-60)}`);
  }
  // the cut the old exporter made: "… version statuse" / "exactly “An"
  assert.ok(!Object.values(got).some((v) => /version statuse$|exactly “An$/.test(v)));
});

test("A2: an object or list as test data is readable text, never [object Object]", () => {
  assert.equal(cellText({ po: "6600000117", lines: 13, tabs: ["tab 1", "tab 2"], record: { id: 18132 } }), "Po: 6600000117\nLines: 13\nTabs: tab 1; tab 2\nRecord: Id: 18132");
  assert.equal(cellText([{ po: "6600000298", lines: 45 }, { po: "6600000284", lines: 45 }]), "Po: 6600000298; Lines: 45\nPo: 6600000284; Lines: 45");
  const [c] = tidyScenarios([{ sc: { title: "x" }, cases: [MODEL_CASE] }], undefined, 3, 40);
  assert.ok(!c.testData.includes("[object Object]"));
  const { sheet, xl } = page();
  // a case saved before the fix still holds an object: the page serialises it, and so does the exporter itself
  const old = { ...c, testData: MODEL_CASE.testData as any, steps: MODEL_CASE.steps };
  const built = sheet.build({ prd: { name: "p", module: "m", openQuestions: [], known: [] }, cases: [old], coverage: [] });
  const all = Object.values(cells(xl.sheetXml(built.rows, built.columns)));
  assert.ok(!all.some((v) => v.includes("[object Object]")), "no cell holds [object Object]");
  assert.ok(!cells(xl.sheetXml([{ a: { x: 1 } }], [["A", (r: any) => r.a, 10, {}]])).A2.includes("[object Object]"));
});

test("A3: steps are numbered once — no cell matches /^\\d+\\.\\s+\\d+\\./m", () => {
  assert.equal(stepText("1. 1. Sign in as the buyer"), "Sign in as the buyer");
  assert.equal(stepText("Step 3: Refresh"), "Refresh");
  assert.equal(stepText("2) Click Amend PO"), "Click Amend PO");
  assert.equal(stepText("45-line PO opens"), "45-line PO opens", "a number that belongs to the step stays");
  assert.equal(stepText("1.5 kg per line"), "1.5 kg per line");
  assert.equal(numberSteps(["1. a", "2. 2. b", "c"]), "1. a\n2. b\n3. c");
  const { sheet, xl } = page();
  const built = sheet.build({ prd: { name: "p", module: "m", openQuestions: [], known: [] }, cases: [{ id: "TC-01.01", scenario: "s", steps: ["1. 1. Open the PO", "2. 2. Click Amend PO"], expected: "e" }], coverage: [] });
  for (const v of Object.values(cells(xl.sheetXml(built.rows, built.columns)))) assert.ok(!/^\d+\.\s+\d+\./m.test(v), `double numbering: ${v}`);
});

test("compact steps: no Record Pass/Fail step, no Remarks clause, no sign-in unless the role changes", () => {
  assert.deepEqual(compactSteps(["1. Sign in as the GMMCO buyer. Open PO 6600000117.", "Click Amend PO and record the response text in AMD_003 Remarks.", "Record Pass or Fail in the Result column."]), ["Open PO 6600000117.", "Click Amend PO."]);
  assert.deepEqual(compactSteps(["Sign in as the buyer and submit the amendment", "Sign in as the approver", "Reject it"]), ["Sign in as the buyer and submit the amendment", "Sign in as the approver", "Reject it"]);
  assert.deepEqual(cleanSteps("one step"), ["one step"]);
});

// ── A4: types ────────────────────────────────────────────────────────────────

const KNOWN = [
  "In §6, releasing an Approved old version from a stale page after amendment can still make the old version the live one because stale-page Release is a follow-up fix outside this change.",
  "In §6, existing duplicate amendments remain because this change performs no cleanup.",
];
test("A4: Bug-confirm only with a bug id (11 Dec: a PRD known behaviour is tagged, not Bug-confirm); refusals are Negative; unchanged-elsewhere is Regression", () => {
  // a plain regression typed Bug-confirm
  assert.equal(settleType({ type: "Bug-confirm", title: "Invoice and GRN from a Released PO work as before", expected: "Create Invoice and Create GRN work exactly as before; neither new message appears." }, KNOWN).type, "Regression");
  // a block typed Bug-confirm
  assert.equal(settleType({ type: "Bug-confirm", title: "Stale tab cannot amend again", expected: "Tab 2 shows “An amendment already exists for this version.” No new version is created." }, KNOWN).type, "Negative");
  // the PRD's known behaviour is NOT a bug: it keeps the type of what it asserts (11 Dec)
  const stale = settleType({ type: "Bug-confirm", title: "Release on a stale page revives the old version", expected: "The old version can become the live one (stale-page Release follow-up fix).", qaComment: "[KNOWN BEHAVIOUR] stale-page Release is a follow-up fix" }, KNOWN);
  assert.equal(stale.type, "Positive");
  assert.match(stale.why ?? "", /known-behaviour/);
  assert.equal(settleType({ type: "Bug-confirm", title: "Old duplicates untouched", expected: "Existing duplicate amendments remain; no cleanup.", qaComment: "[known-behaviour]" }, KNOWN).type, "Positive");
  // "unchanged" listed under known behaviour is still a Regression
  assert.equal(settleType({ type: "Bug-confirm", title: "Create Invoice and GRN; vendor still sees the PO", expected: "Invoice and GRN work exactly as before; neither new message appears.", qaComment: "[KNOWN BEHAVIOUR] only amendments are guarded" }, ["Only amendments are guarded, so Create Invoice, Create GRN, vendor sync and all other actions remain unchanged."]).type, "Regression");
  // a known limitation is not Bug-confirm either; "the same count, unchanged" reads as a Regression
  assert.equal(settleType({ type: "Bug-confirm", title: "Leave pre-existing duplicate amendments untouched", expected: "Existing duplicate amendments remain; Versions shows the same count, unchanged.", qaComment: "[KNOWN BEHAVIOUR] no cleanup" }, ["Existing duplicate amendments remain because this change does not clean up amendments created before it."]).type, "Regression");
  // "lines copied unchanged" in the feature's own flow is not a Regression
  assert.equal(settleType({ type: "Positive", title: "Amend PO 6600000117 once", expected: "Draft v2 opens with all 13 lines copied unchanged; Versions has two versions. No error." }).type, "Positive");
  // "allowed as before" in the feature's own flow is not a Regression
  assert.equal(settleType({ type: "Positive", title: "Amend a Rejected version", expected: "V2 shows Rejected with Amend PO; amending it again is allowed as before and opens Draft v3 without error." }).type, "Positive");
  // a tracked bug id keeps it; a PR number is not a bug id
  assert.equal(settleType({ type: "Bug-confirm", title: "x", expected: "y", qaComment: "[BUG-CONFIRM] PROC-4412" }).type, "Bug-confirm");
  assert.equal(settleType({ type: "Bug-confirm", title: "Amend after PR #18354", expected: "A new Draft version opens. No error." }).type, "Positive");
  // a Positive whose expected result is a refusal is Negative; "No error" is not a refusal
  assert.equal(settleType({ type: "Positive", title: "Two tabs race", expected: "Tab 2 shows “This version is already being amended.” Nothing is created." }).type, "Negative");
  assert.equal(settleType({ type: "Positive", title: "Normal amend", expected: "Version 2 (Draft) opens; version 1 → Under Amendment / Superseded. No error." }).type, "Positive");
  // "neither message blocks the clicks" says the refusal does NOT happen: the guard-OFF case stays Positive
  assert.equal(settleType({ type: "Positive", title: "Allow stale retries when protection is off", expected: "The two clicks add Draft v4 and Draft v5. Neither “This version is already being amended.” nor “An amendment already exists” blocks the clicks." }).type, "Positive");
  assert.equal(settleType({ type: "Boundary", title: "45-line PO", expected: "No second version is created." }).type, "Boundary", "other types are left alone");
});

// ── A5: coverage ─────────────────────────────────────────────────────────────

test("A5: the coverage label comes from the mapped cases' types; process rules are Precondition / N/A", () => {
  const rules = [
    { id: "R3", kind: "integrity", text: "Clicking Amend PO while an amendment of that same version is still running creates nothing." },
    { id: "R5", kind: "integrity", text: "Clicking Amend PO on a version that already has an amendment creates nothing." },
    { id: "R8", kind: "flow", text: "Amend PO creates a Draft with the next version number." },
    { id: "R14", kind: "config", text: "PR #18354 must be deployed on UAT (main-uat-test) before testing." },
    { id: "R22", kind: "field", text: "Each case AMD_001–AMD_008 must have a Result of Pass or Fail." },
    { id: "R40", kind: "rule", text: "Creating a GRN from a Released PO works exactly as before." },
  ];
  const cases = [
    { id: "TC-01.01", type: "Positive", sourceStep: "PRD R8 · 2." },
    { id: "TC-02.01", type: "Negative", sourceStep: "PRD R3, R5, R14, R22 · 5." },
    { id: "TC-03.01", type: "Positive", sourceStep: "PRD R5 · 5." },
  ];
  const cov = Object.fromEntries(coverageOf(rules, cases).map((x) => [x.rule.id, x]));
  assert.equal(cov.R3.state, "Covered (has a negative/boundary)");
  assert.equal(cov.R3.label, "Negative");
  assert.equal(cov.R5.label, "Negative + Positive");
  assert.equal(cov.R8.state, "Covered (positive only)");
  assert.equal(cov.R8.label, "Positive");
  assert.equal(cov.R14.state, "Precondition / N/A");
  assert.deepEqual(cov.R14.cases, [], "a process rule is never counted as covered by a case");
  assert.equal(cov.R22.state, "Precondition / N/A");
  assert.equal(cov.R40.state, "NOT COVERED");
  // a refusal rule mapped only to a Positive case is a thin spot: positive only, and the label says why
  const only = coverageOf([rules[0]], [{ id: "TC-09.01", type: "Positive", sourceStep: "PRD R3" }])[0];
  assert.equal(only.state, "Covered (positive only)");
  assert.match(only.label, /no negative case/);
  // a Bug-confirm is not a negative/boundary case
  assert.equal(coverageOf([rules[2]], [{ id: "TC-09.02", type: "Bug-confirm", sourceStep: "PRD R8" }])[0].state, "Covered (positive only)");
  // "produces no error" is a positive rule, not a refusal
  assert.equal(coverageOf([{ id: "R36", kind: "message", text: "In AMD_001, normal amendment produces no error." }], [{ id: "TC-01.01", type: "Positive", sourceStep: "PRD R36" }])[0].label, "Positive");
  assert.equal(coverageOf([{ id: "R72", kind: "field", text: "Version status 0 means draft." }], [])[0].state, "Precondition / N/A");
  assert.equal(coverageOf([{ id: "R67", kind: "config", text: 'Setting fx_duplicate_amendment_guard_enabled to "true" for Company.find(47053) enables the guard.' }], [])[0].state, "Precondition / N/A");
});

// ── A6: open questions and ids ──────────────────────────────────────────────

test("A6: open questions asked twice in other words are kept once", () => {
  const qs = [
    "In §2, what measurable upper bound applies to the transition from Under Amendment to Superseded described only as “after a few seconds”?",
    "In §8, does the same-parent pass-rule exception include Cancelled and Short Closed amendments, since the rule says Rejected (status 4) but the status mapping assigns all three states to status 4?",
    "In §1.1 and §5 AMD_005, should retry eligibility after a dead amendment be tested on the original parent version, the Rejected amendment itself, or both, given that the stated exception and the test exercise different versions?",
    "Section 2 R9: What maximum elapsed time defines “after a few seconds” for the source to become Superseded, and from which event is that time measured? Until defined, transition timing can only be recorded as an observation.",
    "Sections 1.1 R6 and 5 R34: When an earlier amendment is Rejected, Cancelled or Short Closed, is retrying the original parent version allowed, or does the exception mean amending the terminated amendment itself? AMD_005 explicitly covers the Rejected amendment, but does not resolve retrying its parent.",
    "Section 8 R60–R61: Does the shared-parent exception apply to every status-4 row, including Cancelled and Short Closed, or only to Rejected amendments? If only Rejected qualifies, what field distinguishes it in the read-only check?",
    "In §7, which approver login should be used?",
  ];
  const kept = dedupeQuestions(qs);
  assert.equal(kept.length, 4, kept.join("\n"));
  assert.equal(kept[0], qs[0]);
  assert.ok(kept.includes(qs[6]));
});

test("A6: ids stay contiguous after the review removes whole scenarios", () => {
  const cs = renumber([
    { id: "TC-01.01", scenarioId: "TS-01" },
    { id: "TC-01.03", scenarioId: "TS-01" },
    { id: "TC-09.01", scenarioId: "TS-09" },
    { id: "TC-12.01", scenarioId: "TS-12" },
    { id: "TC-12.02", scenarioId: "TS-12" },
  ]);
  assert.deepEqual(cs.map((c) => c.id), ["TC-01.01", "TC-01.02", "TC-02.01", "TC-03.01", "TC-03.02"]);
  assert.deepEqual([...new Set(cs.map((c) => c.scenarioId))], ["TS-01", "TS-02", "TS-03"]);
});

test("A6: a reference to another case follows it through the renumbering", () => {
  const cs = renumber([
    { id: "TC-01.01", scenarioId: "TS-01", qaComment: "Run TC-04.01 next, then TC-05.01.", steps: ["Keep tab 2 for TC-04.01"] },
    { id: "TC-04.01", scenarioId: "TS-04", qaComment: "" , steps: [] },
    { id: "TC-05.01", scenarioId: "TS-05", qaComment: "After TC-01.01.", steps: [] },
  ] as any[]);
  assert.equal(cs[0].qaComment, "Run TC-02.01 next, then TC-03.01.");
  assert.deepEqual(cs[0].steps, ["Keep tab 2 for TC-02.01"]);
  assert.equal(cs[2].qaComment, "After TC-01.01.");
});

test("format check flags long, placeholder and untestable cases", () => {
  assert.deepEqual(formatIssues({ steps: ["Open PO 6600000117", "Click Amend PO"], preconditions: "Guard ON for GMMCO.", expected: "One new Draft version.", prdRef: "AMD_001 · §5" }), []);
  const bad = formatIssues({ steps: ["a", "b", "c", "d", "e", "f", "g", "Check the request traces in the network tab"], preconditions: "x", expected: "y", testData: "<A_PO> <B_PO> <C_PO> <D_PO>" });
  assert.ok(bad.some((x) => /8 steps/.test(x)));
  assert.ok(bad.some((x) => /placeholders/.test(x)));
  assert.ok(bad.some((x) => /needs dev tooling/.test(x)));
  assert.ok(bad.some((x) => /no PRD reference/.test(x)));
  // one placeholder where the PRD leaves the value open is fine (11 Dec)
  assert.ok(!formatIssues({ steps: ["Open your PO", "Change Vendor Name to <OTHER_VENDOR>"], expected: "Header Mismatched.", prdRef: "DM_028 · §6.6" }).some((x) => /placeholders/.test(x)));
});

// ── B1: the PRD's tables ─────────────────────────────────────────────────────

test("B1: a Word table is read as rows; merged cells are carried", () => {
  const html = `<html><body><p>7. Test data</p><table>
    <tr><td><p><b>Use</b></p></td><td><p><b>PO number</b></p></td><td><p>Lines</p></td><td><p>Status now</p></td></tr>
    <tr><td rowspan="2"><p>PO B (AMD_002, AMD_008)</p></td><td><p>6600000298</p></td><td><p>45</p></td><td><p>Draft (version 2)</p></td></tr>
    <tr><td><p>6600000284</p></td><td><p>45</p></td><td><p>Draft (version 2)</p></td></tr>
    <tr><td colspan="2"><p>Any other Released GMMCO PO</p></td><td><p>13</p><p>lines</p></td><td>&nbsp;</td></tr>
    </table><p>8. Setup &amp; rollback</p></body></html>`;
  const t = htmlToText(html);
  assert.match(t, /\| Use \| PO number \| Lines \| Status now \|/);
  assert.match(t, /\| PO B \(AMD_002, AMD_008\) \| 6600000298 \| 45 \| Draft \(version 2\) \|/);
  assert.match(t, /\| PO B \(AMD_002, AMD_008\) \| 6600000284 \| 45 \| Draft \(version 2\) \|/, "the merged cell is repeated on the row it spans");
  assert.match(t, /\| Any other Released GMMCO PO \| Any other Released GMMCO PO \| 13 \/ lines \|/);
  assert.match(t, /8\. Setup & rollback/);
});

// ── the export's privacy filter ─────────────────────────────────────────────

test("a PO number is not masked as a phone; a phone still is", () => {
  const { xl } = page();
  assert.equal(xl.scrub("PO 6600000117, PO 6600000298"), "PO 6600000117, PO 6600000298");
  assert.equal(xl.scrub("phone 9876543210"), "phone ••••••3210");
  assert.equal(xl.scrub("+91 9876543210"), "+91 ••••••3210");
  assert.equal(xl.scrub("1234567520"), "••••••7520");
  assert.equal(xl.scrub("otp 991133"), "otp ••••••");
  assert.equal(xl.scrub("approver login available; PO 6600000117 has two versions"), "approver login available; PO 6600000117 has two versions");
  assert.equal(xl.scrub("login: 9876543210"), "login: ••••••3210");
  // an HSN / SAC code is not a one-time code (11 Dec, KFIN); a sign-in code still is
  assert.equal(xl.scrub("Line A: 10 × ₹100, HSN Code 998311"), "Line A: 10 × ₹100, HSN Code 998311");
  assert.equal(xl.scrub("SAC code 998312"), "SAC code 998312");
  assert.equal(xl.scrub("sign-in code 482913"), "sign-in code ••••••");
});

test("B7: the PRD's scoped data rule becomes a DB (dev check) line for its cases", () => {
  const rules = [
    { id: "R65", kind: "integrity", text: "The stated pass rule for AMD_002 / AMD_003 / AMD_008 is that no two version rows share the same parent_record_id unless one of them is Rejected (status 4)." },
    { id: "R66", kind: "rule", text: "In AMD_001, the Versions list contains one new version." },
    { id: "R67", kind: "config", text: 'Setting fx_duplicate_amendment_guard_enabled to "false" switches the guard off.' },
  ];
  const got = scopedDataRules(rules, ["AMD_001", "AMD_002", "AMD_003", "AMD_008"]);
  assert.equal(got.length, 1);
  assert.deepEqual(got[0].ids, ["AMD_002", "AMD_003", "AMD_008"]);
  assert.equal(got[0].line, "DB (dev check): No two version rows share the same parent_record_id unless one of them is Rejected (status 4).");
});

test("A4: the PRD accepting either outcome is not a known defect", () => {
  const known = ["AMD_002 may show the AMD_003 message instead when tab 2's click lands after tab 1 finishes, which is still a Pass if nothing extra is created."];
  assert.equal(settleType({ type: "Bug-confirm", title: "Amend in two tabs without making a duplicate", expected: "Tab 2 shows either message; the Versions list grows by exactly one, and tab 2 creates nothing.", qaComment: "Known behaviour: either guard message passes." }, known).type, "Negative");
  assert.equal(settleType({ type: "Positive", title: "Big amendment then stale retry", expected: "Tab 2 shows the message; the Versions list still has only one additional version." }).type, "Negative");
});

test("A4: neither…nor with full stops inside the quotes is not a refusal; 'adds no version' is", () => {
  assert.equal(settleType({ type: "Positive", title: "Amend after a Short Closed amendment", expected: 'Each click opens one Draft.\nNeither "This version is already being amended. Please wait a moment and refresh." nor "An amendment already exists for this version. Open the latest version to amend it." blocks either amendment.' }).type, "Positive");
  assert.equal(settleType({ type: "Positive", title: "Two tabs", expected: "Tab 1 opens v3. Either message passes only if the second click adds no version." }).type, "Negative");
});

test("B7: a known item is confirmed only by a case about it, on its distinctive words", () => {
  const known = ["After amending an Approved PO that is not yet Released, clicking Release on the old stale page can still make the old version live because stale-page Release is a separate follow-up fix."];
  const base = (n: number) => ({ scenario: `Amend released version ${n} and block a stale retry`, expected: "Amend PO on the released version adds one version; the stale page retry is blocked.", type: "Negative" });
  const cases = [base(1), base(2), base(3), { scenario: "Blue Star keeps its old amend behaviour", expected: "A stale retry on the released version adds a second version, as before.", type: "Regression" }];
  assert.deepEqual(unconfirmedKnown(known, cases), known);
  cases.push({ scenario: "Release from a stale page makes the old version live", expected: "The old version becomes live again (follow-up fix).", type: "Bug-confirm", qaComment: "[KNOWN BEHAVIOUR]" } as any);
  assert.deepEqual(unconfirmedKnown(known, cases), []);
});

test("A4/B7: a Bug-confirm case cites its known item; the citation decides", () => {
  const known = [
    "Big PO amendments remain slow and may show a browser timeout even though the amendment is created.",
    "AMD_002 may show the AMD_003 message instead, which is still a Pass if nothing extra is created.",
    "Only amendments are guarded, so Create Invoice, Create GRN and all other actions remain unchanged.",
    "Clicking Release on the old stale page can still make the old version live; stale-page Release is a follow-up fix.",
  ];
  // citing a limitation is a known behaviour, not a bug (11 Dec); the "either outcome" note is not; "unchanged" is a Regression
  assert.equal(settleType({ type: "Bug-confirm", title: "Stale Release revives v1", expected: "v1 becomes live again.", knownRef: "K4" }, known).type, "Positive");
  assert.equal(settleType({ type: "Bug-confirm", title: "Two tabs", expected: "Tab 2 shows either message; tab 2 creates nothing.", knownRef: "K2" }, known).type, "Negative");
  assert.equal(settleType({ type: "Bug-confirm", title: "Invoice and GRN", expected: "Invoice and GRN work.", knownRef: "K3" }, known).type, "Regression");
  // a Regression that cites a limitation stays a Regression (the citation tags it, it does not retype it)
  assert.equal(settleType({ type: "Regression", title: "Old duplicates untouched", expected: "Versions keeps the same count.", knownRef: "K4" }, known).type, "Regression");
  assert.equal(settleType({ type: "Regression", title: "Other actions unchanged", expected: "Invoice and GRN work.", knownRef: "K3" }, known).type, "Regression");
  // K4 is open until a case that is about it cites it — a stale-retry case citing K1 does not confirm it
  const cases: any[] = [{ scenario: "Big PO then stale retry", expected: "v3 has 45 lines; the stale retry adds no version.", type: "Bug-confirm", knownRef: "K1" }];
  assert.deepEqual(unconfirmedKnown(known, cases), [known[2], known[3]]);
  cases.push({ scenario: "Release on a stale page", expected: "v1 becomes live.", type: "Bug-confirm", knownRef: "K4" }, { scenario: "Other actions", expected: "Invoice works.", type: "Regression", knownRef: "K3" });
  assert.deepEqual(unconfirmedKnown(known, cases), []);
});

// ── 11 Dec: executable and traceable (KFIN document match) ──────────────────────

test("R1: an expected result with more than 3 checks is flagged for a split", () => {
  assert.equal(checksIn("Line A and the header Matched."), 1);
  assert.equal(checksIn('Line A Mismatched; header Mismatched; drawer row "Line 1 · Quantity Invoiced: 11 vs Purchase Order 10. Warning."'), 3);
  const bundle = "A, B, C Matched; Extra is Item Not Found in PO. After deleting Extra all Matched. At 9 and 10 A stays Matched. At 11 A is Mismatched; Submit goes through.";
  assert.ok(checksIn(bundle) > 3);
  assert.ok(formatIssues({ steps: ["Upload", "Delete Extra"], expected: bundle, prdRef: "DM_017 · §6.4" }).some((x) => /checks in the expected result/.test(x)));
});

test("R2: a case on the vendor portal and the buyer side is flagged; one side is not", () => {
  assert.deepEqual(sidesOf({ steps: ["On the vendor portal, upload INV-OK", "On the buyer side, open the Received copy"] }).sort(), ["buyer", "vendor"]);
  assert.deepEqual(sidesOf({ side: "Vendor portal + KFIN" }).sort(), ["buyer", "vendor"]);
  assert.deepEqual(sidesOf({ side: "Vendor portal", steps: ["Open your PO", "Click Upload Invoice"] }), ["vendor"]);
  // a vendor portal named after the client is still the vendor side (11 Dec: "Other KFIN vendor portal")
  assert.deepEqual(sidesOf({ side: "Other KFIN vendor portal", steps: ["Open that vendor's acknowledged PO", "Upload the PDF"] }), ["vendor"]);
  assert.deepEqual(sidesOf({ side: "Vendor portal", steps: ["Release it", "As the buyer, validate it"] }).sort(), ["buyer", "vendor"]);
  assert.equal(sideName("KFIN buyer"), "Buyer");
  assert.equal(sideName("Other KFIN vendor portal"), "Other vendor portal");
  assert.ok(formatIssues({ steps: ["On the vendor portal, release it", "As the buyer, validate it"], expected: "Validated.", prdRef: "DM_025" }).some((x) => /one side/.test(x)));
});

test("R5: steps needing developer tooling are detected; a flag switched before the case is not", () => {
  assert.match(harnessNeed({ steps: ["Ask the developer to make the AI matching service unavailable", "Add Line C and save"] }), /outage/);
  assert.match(harnessNeed({ steps: ["Upload the PDF; pause processing after OCR before AI pairing", "Delete Line A"] }), /pausing/);
  assert.match(harnessNeed({ steps: ["Have the developer hold the recovery response", "Edit C to 11"] }), /holding/);
  assert.match(harnessNeed({ steps: ["Reopen the invoices", "Inspect the browser Network panel for 5xx"] }), /network/);
  assert.equal(harnessNeed({ preconditions: "Guard switched OFF for GMMCO by dev.", steps: ["Open PO 6600000117", "Click Amend PO twice"] }), "");
  assert.equal(harnessNeed({ steps: ["Set Line A to 11, save, then at once set it to 9 and save", "Wait 10 s and refresh"] }), "", "two quick saves is a black-box race check");
});

test("R7: a documented known behaviour is tagged [known-behaviour], not Bug-confirm", () => {
  assert.equal(tagKnown("[KNOWN BEHAVIOUR] vendor never blocks Release", false), "[known-behaviour] vendor never blocks Release");
  assert.equal(tagKnown("Vendor Release is not restricted.", true), "[known-behaviour] Vendor Release is not restricted.");
  assert.equal(tagKnown("Assumes X; confirm with dev.", false), "Assumes X; confirm with dev.");
  const known = ["The vendor portal never blocks Release: a Mismatched invoice can be released, because KFIN has not decided which data points must block."];
  const t = settleType({ type: "Bug-confirm", title: "Vendor can release a Mismatched invoice", expected: "Release is allowed and the status moves to Need Acknowledgement.", knownRef: "K1" }, known);
  assert.equal(t.type, "Positive");
});

test("R3/R2 export: the side shows as the User, Module is the module, QA Comment starts with the PRD ref (15 Dec columns)", () => {
  const { sheet } = page();
  const built = sheet.build({ prd: { name: "KFIN", module: "Document Match", openQuestions: [], known: [] }, cases: [
    { id: "TC-03.05", scenario: "Quantity one above the PO is a warning", side: "Vendor portal", prdRef: "DM_008 · §6.2", steps: ["Set Line A to 11 and save"], expected: "Line A Mismatched.", qaComment: "", type: "Boundary" },
    { id: "TC-06.01", scenario: "Vendor can release a Mismatched invoice", side: "Vendor portal", prdRef: "DM_022 · §6.5", steps: ["Click Release"], expected: "Allowed.", qaComment: "[known-behaviour] never blocks", type: "Positive" },
  ], coverage: [] });
  const col = (name: string) => built.columns.find((c: any) => c[0] === name)[1];
  assert.equal(col("Module")(built.rows[0]), "Document Match");
  assert.equal(col("User")(built.rows[0]), "Vendor");
  assert.equal(JSON.stringify(built.columns.map((c: any) => c[0]).slice(0, 9)), JSON.stringify(["TC ID", "Module", "Page", "Component", "User", "Test Scenario", "Test Case", "Description", "PRD Ref"]));
  assert.equal(col("QA Comment")(built.rows[0]), "PRD ref: DM_008 · §6.2.");
  assert.equal(col("QA Comment")(built.rows[1]), "PRD ref: DM_022 · §6.5. [known-behaviour] never blocks");
});

// ── 15 Dec: the Crompton benchmark changes (scripts/prd-eval.ts measures them on the real PRD) ──────────────────
import * as ct from "../src/prd/caseText.js";
const kase = (id: string, scenario: string, extra: Record<string, unknown> = {}): any => ({ id, scenario, steps: ["Open the form", "Type the search text", "Read the list"], expected: "Only the matching options remain visible.", testData: "", type: "Positive", priority: "P1", scenarioId: "TS-01", sourceStep: "PRD R4 · §6.4", status: "Suggested", preconditions: "Buyer with Intake access", ...extra });

test("C1: the same check per request type becomes one case with 'Repeat for each'", () => {
  const r = ct.collapseVariants([kase("TC-01.01", "Purchase form dropdowns filter partial text", { priority: "P0" }), kase("TC-01.02", "BOQ form dropdowns filter partial text"), kase("TC-01.03", "General form dropdowns filter partial text")]);
  assert.equal(r.cases.length, 1);
  assert.equal(r.cases[0].scenario, "Form dropdowns filter partial text");
  assert.match(r.cases[0].testData, /^Repeat for each: Purchase, BOQ, General/);
  assert.equal(r.cases[0].priority, "P0");
  // a different expected behaviour is not a variant
  assert.equal(ct.collapseVariants([kase("A", "Purchase form saves the draft"), kase("B", "BOQ form saves the draft", { expected: "An error says the BOQ needs a line item.", steps: ["Click Save"] })]).cases.length, 2);
});

test("C2: the budget counts numbered requirements, else product rules × 0.6", () => {
  const numbered = Array.from({ length: 10 }, (_, i) => ({ id: `R${i + 1}`, text: `FR-${String(i + 1).padStart(2, "0")}: the dropdown does thing ${i}`, kind: "rule" }));
  assert.equal(ct.requirementCount(numbered).count, 10);
  assert.equal(ct.caseBudget(numbered), 13);
  const plain = Array.from({ length: 20 }, (_, i) => ({ id: `R${i + 1}`, text: `The screen shows value ${i}`, kind: "rule" }));
  assert.equal(ct.requirementCount(plain).count, 12);
});

test("C3: cosmetic goes P2, the core case is never below its edges, P0 kept to ~25%", () => {
  const cs = [
    kase("A", "Create the request through search", { priority: "P1", type: "Positive" }),
    kase("B", "Empty search shows no options", { priority: "P0", type: "Edge", expected: "No options are shown." }),
    kase("C", "Long labels keep the dropdown layout", { priority: "P0", type: "Positive", scenarioId: "TS-02" }),
    kase("D", "A user without Intake access cannot reach the screen", { priority: "P0", type: "Negative", scenarioId: "TS-03", expected: "Access denied." }),
  ];
  const r = ct.settlePriorities(cs);
  const p = (id: string) => r.cases.find((c) => c.id === id)!.priority;
  assert.equal(p("C"), "P2");
  assert.equal(p("D"), "P0");
  assert.ok(r.cases.filter((c) => c.priority === "P0").length <= 1, "at most a quarter of 4 cases");
  assert.ok(["P0", "P1"].includes(p("A")) && !(p("B") === "P0" && p("A") !== "P0"), "the core case is never below its edge case");
});

test("C4: a DB confirmation is not a harness; harness twins merge; title and notes agree", () => {
  const r = ct.settleRunnability([
    kase("A", "[needs dev harness] Clear the search and select", { harness: "read-only database access", qaComment: "Needs: read-only database access. No developer harness is needed." }),
    kase("B", "Delayed results cannot replace the latest", { harness: "a scheduler that holds the first filtering update" }),
  ]);
  const a = r.cases.find((c) => c.id === "A")!;
  assert.equal(a.harness, undefined);
  assert.ok(!a.scenario.startsWith("[needs dev harness]"));
  assert.match(a.expected, /Dev check \(optional\):/);
  assert.ok(r.cases.find((c) => c.id === "B")!.scenario.startsWith("[needs dev harness]"), "real tooling keeps its tag");
  assert.equal(r.rejected.length, 0);
  assert.deepEqual(ct.contradictions({ scenario: "[needs dev harness] X", harness: "read-only database access", qaComment: "no developer harness is needed." }).length, 1);
  assert.equal(ct.contradictions({ scenario: "Y", qaComment: "Manual check; no database access is needed." }).length, 0);
});

test("C5: data the PRD calls unchanged without a copy makes ONE blocked case per missing input", () => {
  const r = ct.blockedOnReference([
    kase("A", "[needs dev harness] Required markers on every dropdown", { harness: "Developer must supply the mandatory-dropdown inventory for each request type" }),
    kase("B", "[needs dev harness] Save rejects empty required dropdowns", { harness: "Developer must supply the mandatory-dropdown inventory and valid values" }),
    kase("C", "[needs dev harness] Dropdowns match the M3M reference", { harness: "Developer must supply the approved M3M reference artifacts" }),
  ]);
  assert.equal(r.cases.filter((c) => c.status === "Blocked").length, 2);
  assert.equal(r.cases.find((c) => c.id === "B")!.harness, undefined);
  assert.equal(r.questions.length, 2);
});

test("C6: a rule exercised in a case's steps is covered (a role rule by its preconditions too)", () => {
  const rules = [{ id: "R3", text: "A Buyer with Intake access can open the Intake module and create intake requests.", kind: "role" }];
  const r = ct.coverFromContent(rules, [kase("TC-01.01", "Open Create Intake Request", { steps: ["Open the Intake module", "Click Create Intake Request"], expected: "The Create Intake Request page opens.", sourceStep: "PRD · §6.1" })]);
  assert.match(r.cases[0].sourceStep, /\bR3\b/);
});

// ── 15 Dec: the GEMSL benchmark changes 9, 11, 13 ───────────────────────────────────────────────────────────────
const TABS = "Repeat for each: Prospects, OIP, Vendors, Rejected";
test("C7 (GEMSL 9): a check most tabs have joins the tab that lacks it; a tab's own behaviour is left alone", () => {
  // list cases: Rejected missing from one check's list, the other lists name it → it is added there
  const lists = ct.variantParity([
    kase("TC-01.01", "Filter by name", { testData: TABS }),
    kase("TC-01.02", "Apply with all fields empty", { testData: "Repeat for each: Prospects, OIP, Vendors" }),
  ]);
  assert.match(lists.cases[1].testData, /^Repeat for each: Prospects, OIP, Vendors, Rejected/);
  assert.equal(lists.gaps.length, 1);
  // separate per-tab cases: the last sibling is copied for the missing tab and flagged
  const sep = ct.variantParity([
    kase("TC-02.01", "Filter by name", { testData: TABS }),
    kase("TC-02.02", "Zero matches on Prospects shows the empty message"),
    kase("TC-02.03", "Zero matches on OIP shows the empty message"),
    kase("TC-02.04", "Zero matches on Vendors shows the empty message", { steps: ["Open Vendors", "Filter by XYZ"] }),
  ]);
  const copy = sep.cases.find((c) => /Rejected/.test(c.scenario));
  assert.ok(copy, "a Rejected copy is added");
  assert.deepEqual(copy!.steps, ["Open Rejected", "Filter by XYZ"]);
  assert.match(copy!.qaComment ?? "", /^\[added for Rejected\]/);
  // Rejected has its own case on that check (it behaves differently): nothing added
  const own = ct.variantParity([
    kase("TC-03.01", "Filter by name", { testData: TABS }),
    kase("TC-03.02", "Apply with all fields empty", { testData: "Repeat for each: Prospects, OIP, Vendors" }),
    kase("TC-03.03", "Apply with all fields empty on Rejected restores nothing"),
  ]);
  assert.equal(own.gaps.length, 0);
  // two variants are not judged
  assert.equal(ct.variantParity([kase("A", "Filter", { testData: "Repeat for each: BOQ, General" })]).gaps.length, 0);
});

test("C8 (GEMSL 11): plain sorting typed Edge becomes Positive; sorting blanks stays Edge", () => {
  const r = ct.settleSorting([kase("TC-01.01", "Sort numbers ascending and descending", { type: "Edge" }), kase("TC-01.02", "Sort rows with blank ratings", { type: "Edge" }), kase("TC-01.03", "Filter by name", { type: "Edge" })]);
  assert.deepEqual(r.cases.map((c) => c.type), ["Positive", "Edge", "Edge"]);
});

test("C9 (GEMSL 13): no placeholder in an expected result; what the PRD does not give is asked", () => {
  const r = ct.concreteExpected([
    kase("TC-01.01", "Apply with all fields empty", { expected: 'The form shows "<approved validation message>" and nothing is filtered.' }),
    kase("TC-01.02", "Search by title", { expected: "The list shows only <REQUEST_TITLE>." }),
    kase("TC-01.03", "Apply a date range", { expected: "Only rows in the range show (to confirm)" }),
    kase("TC-01.04", "Clear the filters", { expected: "All rows show again.", qaComment: "Exact toast text not in the PRD: after Clear" }),
  ]);
  assert.equal(r.cases[0].expected, "The form shows a validation error and nothing is filtered.");
  assert.equal(r.cases[1].expected, "The list shows only the request title.");
  assert.equal(r.cases[2].expected, "Only rows in the range show");
  assert.equal(r.cases[3].expected, "All rows show again.");
  assert.ok(r.cases.every((c) => !/<[^>]+>|\(to confirm\)/i.test(c.expected)));
  assert.equal(r.questions.length, 3);
  assert.ok(r.questions.some((q) => /TC-01\.01.*approved validation message/.test(q)));
  assert.ok(r.questions.some((q) => /TC-01\.04.*exact toast text/.test(q)));
});

// ── the auction benchmark (changes 15-22, 15 Dec) ──
const r = (id: string, text: string, kind = "rule") => ({ id, text, kind });

test("C10 (auction 15): a case over 5 variants splits by group, each part at most 5", () => {
  const td = "Repeat for each: FR-22 Forward, FR-22 Reverse, FR-40 Forward, FR-40 Reverse, FR-41 rejection, FR-42 Forward, FR-42 Reverse, FR-43 single bid; FR-22: VA 1,000.00, VB 1,121.00; FR-40: V3 revised 1,050; Round time: 1 minute";
  assert.equal(ct.variantCount(td), 8);
  const out = ct.capVariants([kase("TC-03.02", "Compare bid totals", { testData: td }), kase("TC-03.03", "Small", { testData: "Repeat for each: A, B" })]);
  assert.equal(out.cases.length, 3);
  for (const c of out.cases) assert.ok(ct.variantCount(c.testData) <= 5, c.testData);
  // a group stays together and keeps its own fixture; the shared setting goes to every part
  const fr22 = out.cases.find((c) => /FR-22 Forward/.test(c.testData))!;
  assert.match(fr22.testData, /FR-22 Reverse/);
  assert.match(fr22.testData, /FR-22: VA 1,000\.00/);
  assert.ok(out.cases.slice(0, 2).every((c) => /Round time: 1 minute/.test(c.testData)));
  assert.ok(!out.cases.slice(0, 2).some((c) => /FR-40: V3/.test(c.testData) && /FR-22: VA/.test(c.testData) && /FR-42 Forward/.test(c.testData) && !/FR-40 Forward/.test(c.testData)));
  // a one-item list over many outcome fixtures counts the fixtures
  const many = "Repeat for each: Forward Dutch and Forward Knockout for every fixture; H1 1,000: blocked 1,000, accepted 1,000.01; §5 H1 944.00: blocked 944.00; FR-22 H1 1,121.00: blocked 1,100; FR-40 H1 1,050: blocked 1,040; FR-41 H1 900: blocked 900; FR-42 H1 1,000: blocked 1,000; Tick: 50";
  assert.equal(ct.variantCount(many), 6);
  const split = ct.capVariants([kase("TC-03.04", "Validate Forward starts against H1", { testData: many })]).cases;
  assert.equal(split.length, 2);
  assert.ok(split.every((c) => /Forward Dutch and Forward Knockout/.test(c.testData) && /Tick: 50/.test(c.testData)));
  assert.ok(ct.formatIssues(kase("X", "Y", { testData: td, prdRef: "§5" })).some((i) => /8 variants/.test(i)));
});

test("C11 (auction 16): an end-to-end journey is exempt from the compact limits and never merged as a variant", () => {
  const steps = ["Create the RFP", "Vendors respond", "Create the sell RFQ", "Three vendors bid", "Convert to Dutch", "VB accepts round 3", "Award VB", "Generate the sales document"];
  const e2e = kase("TC-12.01", "End-to-end: Forward Dutch from RFP to sales document", { steps, side: "Buyer", prdRef: "§4", expected: "VB wins at 1,150; the sales document shows 1,150. VA is told not awarded. Buyer sees Awarded. ERP push queued. Audit shows each stage." });
  assert.ok(ct.isE2E(e2e));
  assert.deepEqual(ct.formatIssues(e2e), []);
  assert.ok(ct.formatIssues({ ...e2e, scenario: "Forward Dutch flow" }).some((i) => /8 steps/.test(i)));
  const two = ct.collapseVariants([e2e, { ...e2e, id: "TC-12.02", scenario: "End-to-end: Reverse Dutch from RFP to sales document" }]);
  assert.equal(two.cases.length, 2);
});

test("C12 (auction 17): ■ before an amount is ₹; a mask in an expected result is rejected and asked", () => {
  assert.equal(ct.rupee("■80 × 10 × 1.18 = ■944.00"), "₹80 × 10 × 1.18 = ₹944.00");
  const u = ct.unmask([
    kase("TC-03.01", "Bid total with tax", { expected: "Sum Total shows ■944.00", testData: "Bid: ■80 × 10" }),
    kase("TC-10.03", "Accept after close", { expected: "The error code •••• is shown and nothing is accepted." }),
    kase("TC-10.04", "Plain", { expected: "Auction is Live." }),
  ]);
  assert.equal(u.cases[0].expected, "Sum Total shows ₹944.00");
  assert.equal(u.cases[0].testData, "Bid: ₹80 × 10");
  assert.deepEqual(u.rejected, ["TC-10.03 (••••)"]);
  assert.equal(u.questions.length, 1);
  assert.deepEqual(ct.maskedIn("Error <code> (to confirm) ■"), ["■", "<…>", "to confirm"]);
  assert.ok(ct.formatIssues(kase("X", "Y", { prdRef: "§5", expected: "Error •••• shows" })).some((i) => /masked/.test(i)));
});

test("C13 (auction 18): a client or org the PRD does not name leaves the test data", () => {
  const prd = "Client Not named in source – core platform change. Buyer org: Acme Sourcing runs the RFQ.";
  const o = ct.dropInventedOrgs(
    [kase("TC-01.01", "Convert", { testData: "Client: PROCOL DEMO\nRFQ: any Forward RFQ", preconditions: "Tenant: Zeta Corp\nBuyer signed in" }), kase("TC-01.02", "Org", { testData: "Org: Acme Sourcing\nClient: any other client" })],
    prd,
  );
  assert.equal(o.cases[0].testData, "RFQ: any Forward RFQ");
  assert.equal(o.cases[0].preconditions, "Buyer signed in");
  assert.equal(o.cases[1].testData, "Org: Acme Sourcing\nClient: any other client");
  assert.equal(o.log.length, 2);
});

test("C14 (auction 19): 'the same for all vendors' runs on two different accounts, not two tabs", () => {
  const t = ct.twoAccounts([
    kase("TC-05.02", "Same round price for all vendors", { steps: ["Open the auction as VA", "Open it again in a second tab", "Compare the price"], expected: "Both show 1,100.", preconditions: "Live Dutch auction" }),
    kase("TC-05.03", "Every vendor sees the same price", { steps: ["Sign in as vendor VA", "Sign in as vendor VB in another browser", "Compare"], preconditions: "Two different vendor accounts" }),
    kase("TC-05.04", "Filter by name"),
  ]);
  assert.match(t.cases[0].steps[1], /a second vendor account/);
  assert.match(t.cases[0].preconditions!, /^Two different vendor accounts signed in/);
  assert.equal(t.cases[1].preconditions, "Two different vendor accounts");
  assert.equal(t.log.length, 1);
  // the rule: proved only by a case on two different accounts
  const rule = [r("R61", "All vendors see the same round number, price and remaining time, driven by server time.")];
  const tabs = kase("TC-05.03", "Two tabs show the same round", { steps: ["Open the live auction in two tabs under the same vendor login", "Compare round, price and remaining time"], expected: "Both show the same round number, price and remaining time.", preconditions: "Live auction" });
  assert.equal(ct.missingTwoAccounts(rule, [tabs]).length, 1);
  const two = kase("TC-05.05", "Vendors see the same round", { steps: ["Sign in as vendor VA", "Sign in as vendor VB in another browser", "Compare round number, price and remaining time"], expected: "VA and VB see the same round number, price and remaining time.", preconditions: "Live auction" });
  assert.equal(ct.missingTwoAccounts(rule, [tabs, two]).length, 0);
});

test("C15 (auction 20): every notification the PRD lists is asserted per recipient", () => {
  const rules = [
    r("R40", "Vendors are notified when the auction starts; all participants are told when it closes or is cancelled."),
    r("R41", "Vendors see award status (winner: Awarded; others: Not awarded). Winner and buyer are notified."),
    r("R42", "Round time is at least one minute."),
  ];
  const pairs = ct.notificationPairs(rules).map((p) => `${p.event}/${p.to}`);
  assert.deepEqual(pairs.sort(), ["award/buyer", "award/winner", "cancel/participants", "close/participants", "start/vendors"]);
  // who is told is the subject of "are told", not the one who acts; one sentence may hold two notices
  assert.deepEqual(ct.notificationPairs([r("R62", "Buyer can cancel before any acceptance, after which vendors are told and acceptance is refused.")]).map((p) => `${p.event}/${p.to}`), ["cancel/vendors"]);
  assert.deepEqual(ct.notificationPairs([r("R81", "Vendors are notified when the auction starts and all participants are told when it closes or is cancelled.")]).map((p) => `${p.event}/${p.to}`).sort(), ["cancel/participants", "close/participants", "start/vendors"]);
  assert.equal(ct.missingNotifications([r("R81", "All participants are told when it closes.")], [kase("A", "Close", { expected: "The vendor receives a closure notification." })]).length, 0);
  // what no case asserts goes into the runnable case that triggers it
  const fixed = ct.assertNotifications([r("R62", "Buyer can cancel before any acceptance, after which vendors are told and acceptance is refused.")], [kase("T1", "[needs dev harness] Cancel during a race"), kase("T2", "Cancel the Dutch auction before acceptance", { expected: "The auction shows Cancelled." })]);
  assert.equal(fixed.cases[1].expected, "The auction shows Cancelled.\nThe invited vendors are notified that the auction was cancelled (R62).");
  assert.equal(fixed.cases[0].expected, "Only the matching options remain visible.");
  // "unavailable" on screen is not a service outage
  assert.equal(ct.harnessNeed({ steps: ["Inspect the unavailable award action"] }), "");
  assert.match(ct.harnessNeed({ steps: ["Make the ERP service unavailable and push"] }), /outage/);
  const left = ct.missingNotifications(rules, [
    kase("TC-07.01", "Auction closes on time", { expected: "The auction shows Closed; all participants are notified that it closed." }),
    kase("TC-09.01", "Award the winner", { expected: "VB shows Awarded; VB is notified of the award." }),
    kase("TC-09.02", "Award shows on the vendor side", { expected: "VA shows Not awarded; VA is notified." }),
  ]).map((p) => `${p.event}/${p.to}`);
  assert.deepEqual(left.sort(), ["award/buyer", "cancel/participants", "start/vendors"]);
});

test("C16 (auction 21): isolation, races, price validation and critical regression are always P0", () => {
  const f = ct.priorityFloor([
    kase("A", "Vendor cannot see other vendors' bids", { type: "Security", priority: "P1" }),
    kase("B", "Two vendors accept the same round simultaneously", { type: "Edge", priority: "P2" }),
    kase("C", "Start price equal to H1 is blocked", { type: "Negative", priority: "P1" }),
    kase("D", "Reverse auction award unchanged", { type: "Regression", priority: "P1", expected: "Reverse L1 ranking and award work as before." }),
    kase("E", "Long vendor names wrap in the live view", { type: "Edge", priority: "P2" }),
    kase("F", "Filter by name", { type: "Positive", priority: "P1" }),
    kase("G", "End-to-end: Forward Knockout", { type: "Positive", priority: "P1" }),
  ]);
  assert.deepEqual(f.cases.map((c) => c.priority), ["P0", "P0", "P0", "P0", "P2", "P1", "P0"]);
});

test("C17 (auction 22): a live view rule with only vendor-side cases is a gap", () => {
  const rules = [r("R50", "The buyer's live view shows the current Knockout round, vendors still in, and time left."), r("R51", "Round time is at least one minute.")];
  const vendorOnly = [kase("TC-08.01", "Knockout round view", { side: "Vendor portal", expected: "The live view shows the current Knockout round, vendors still in and time left." })];
  assert.deepEqual(ct.missingBuyerLiveView(rules, vendorOnly).map((x) => x.id), ["R50"]);
  const withBuyer = [...vendorOnly, kase("TC-08.02", "Buyer watches the Knockout round", { side: "Buyer", expected: "The buyer's live view shows the current Knockout round, the vendors still in and the time left." })];
  assert.deepEqual(ct.missingBuyerLiveView(rules, withBuyer), []);
  // a buyer live view seen only inside a dev-harness race case does not count
  const harnessOnly = [...vendorOnly, kase("TC-13.01", "[needs dev harness] Concurrent acceptances advance both vendors", { side: "Buyer", harness: "send two acceptances at once", expected: "The buyer's live view shows the current Knockout round, the vendors still in and the time left." })];
  assert.deepEqual(ct.missingBuyerLiveView(rules, harnessOnly).map((x) => x.id), ["R50"]);
  // a roles list that mentions monitoring is not a live-view rule
  assert.deepEqual(ct.missingBuyerLiveView([r("R1", "Buyer can create events, evaluate responses, manage the audience, view compare, convert RFQs, monitor and cancel auctions, award, generate PO.", "role")], vendorOnly), []);
});
