// npx tsx --test scripts/prd-eval-shape.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { shapeOf, variantGaps, variantsIn, type ShapeCase } from "./prd-eval-shape.js";

const c = (id: string, scenario: string, more: Partial<ShapeCase> = {}): ShapeCase => ({ id, scenario, scenarioId: id.replace(/\.\d+$/, ""), priority: "P1", type: "Positive", expected: "The list shows 3 rows.", ...more });

test("runnable recall counts a golden case only when a plain case covers it", () => {
  const cases = [c("TC-01.01", "Filter by name"), c("TC-01.02", "[needs dev harness] Filter by name matches DB records", { harness: "DB access" })];
  const s = shapeOf(cases, [
    { gold: "G1", verdict: "full", ids: ["TC-01.01", "TC-01.02"] },
    { gold: "G2", verdict: "full", ids: ["TC-01.02"] },
    { gold: "G3", verdict: "miss", ids: [] },
  ]);
  assert.equal(s.metrics.runnableRecall, 1 / 3);
  assert.deepEqual(s.lists.onlyHarnessGolden, [{ gold: "G2", ids: ["TC-01.02"] }]);
});

test("a harness case that re-checks a plain case of its group is a twin; one in another group is not", () => {
  const cases = [
    c("TC-03.01", "Sort the Vendors tab by rating"),
    c("TC-03.02", "[needs dev harness] Sort the Vendors tab by rating matches database records", { harness: "read-only DB" }),
    c("TC-04.01", "[needs dev harness] Sort the Vendors tab by rating against the DB", { harness: "read-only DB" }),
  ];
  const s = shapeOf(cases, []);
  assert.deepEqual(s.lists.harnessTwins, [{ id: "TC-03.02", twinOf: "TC-03.01" }]);
  assert.equal(s.metrics.harnessShare, 2 / 3);
});

test("placeholders and (to confirm) in expected results are counted; in steps they are not", () => {
  const cases = [
    c("TC-01.01", "Apply with all fields empty", { expected: 'Shows "<approved validation message>"' }),
    c("TC-01.02", "Apply a date range", { expected: "Only rows in range show (to confirm)" }),
    c("TC-01.03", "Pick another vendor", { steps: ["Pick <OTHER_VENDOR>"], expected: "Its row shows." }),
  ];
  assert.deepEqual(shapeOf(cases, []).lists.placeholders.map((p) => p.id), ["TC-01.01", "TC-01.02"]);
});

test("a group ending at exactly .10 is capped; .09 and .11 are not", () => {
  const ids = (g: string, n: number) => Array.from({ length: n }, (_, i) => c(`TC-${g}.${String(i + 1).padStart(2, "0")}`, `Case ${g} ${i}`));
  const s = shapeOf([...ids("03", 10), ...ids("04", 9), ...ids("05", 11)], []);
  assert.deepEqual(s.lists.cappedGroups, ["TC-03"]);
});

test("plain sorting typed Edge is flagged; sorting with blanks is a real edge", () => {
  const cases = [
    c("TC-02.01", "Sort the Prospects tab by created date", { type: "Edge" }),
    c("TC-02.02", "Sort rows with blank ratings last", { type: "Edge" }),
    c("TC-02.03", "Sort by name", { type: "Positive" }),
  ];
  assert.deepEqual(shapeOf(cases, []).lists.sortAsEdge, ["TC-02.01"]);
});

test("an edge case outranking the core happy path is a priority inversion", () => {
  const cases = [
    c("TC-09.01", "Filter and sort together", { priority: "P1", type: "Positive" }),
    c("TC-09.04", "Filter with all fields empty", { priority: "P0", type: "Negative" }),
    c("TC-10.01", "Apply on Rejected", { priority: "P0", type: "Positive" }),
    c("TC-10.02", "Zero matches", { priority: "P1", type: "Edge" }),
  ];
  assert.deepEqual(shapeOf(cases, []).lists.priorityInversions, [{ group: "TC-09", core: "TC-09.01", corePriority: "P1", edge: "TC-09.04", edgePriority: "P0" }]);
});

test("variants come from Repeat for each lists; a check most variants have and one lacks is a gap", () => {
  const tabs = ["Prospects", "OIP", "Vendors", "Rejected"];
  const cases = [
    ...tabs.map((t, i) => c(`TC-0${i + 1}.01`, `Filter the ${t} tab by name`)),
    ...tabs.slice(0, 3).map((t, i) => c(`TC-0${i + 1}.02`, `Apply with all fields empty on ${t}`)),
    c("TC-05.01", "Sort by number", { testData: "Repeat for each: Prospects, OIP, Vendors, Rejected\nColumn: rating" }),
  ];
  assert.deepEqual(variantsIn(cases), tabs);
  const gaps = variantGaps(cases, tabs);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].variant, "Rejected");
  assert.match(gaps[0].missing, /all fields empty/);
});

test("a check only one of several variants has is its own behaviour, not a gap", () => {
  const tabs = ["Prospects", "OIP", "Vendors", "Rejected"];
  const cases = [...tabs.map((t, i) => c(`TC-0${i + 1}.01`, `Filter the ${t} tab by name`)), c("TC-04.02", "Restore a vendor from Rejected")];
  assert.equal(variantGaps(cases, tabs).length, 0);
});
