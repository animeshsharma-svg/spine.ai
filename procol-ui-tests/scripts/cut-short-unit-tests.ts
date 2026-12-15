// A run cut off before runPlan returned keeps its steps, the step it was on and why (ARG-FT9LM, 15 Dec).
//   npx tsx scripts/cut-short-unit-tests.ts
import assert from "node:assert/strict";
import { cutShortResult } from "../src/plan/runPlan.js";

const why = "the run's time limit (12 min) ran out";
const ok = (step: string) => ({ step, status: "ok" as const, detail: "", ms: 10 });

// nothing ran yet (no runPlan call): nothing to write
assert.equal(cutShortResult(null, why), null);

// two steps done, cut off during step 3 of 4: the two kept, step 3 failed with the reason
const mid = cutShortResult(
  { title: "PR lines", results: [ok("open_purchase_requisitions"), ok("pr_tab")], current: { n: 3, total: 4, step: "do_on_screen", started: 1_000, doneBefore: 2 } },
  why,
  61_000,
)!;
assert.equal(mid.passed, false);
assert.equal(mid.reason, why);
assert.equal(mid.endedEarly, true);
assert.deepEqual(mid.steps.map((s) => [s.step, s.status]), [["open_purchase_requisitions", "ok"], ["pr_tab", "ok"], ["do_on_screen", "failed"]]);
assert.match(mid.steps[2].detail!, /during step 3 of 4: the run's time limit \(12 min\) ran out/);
assert.equal(mid.steps[2].ms, 60_000);

// the current step already pushed its own result (it finished; the cut came between steps): not added twice
const between = cutShortResult({ title: "t", results: [ok("a"), ok("b")], current: { n: 2, total: 3, step: "b", started: 0, doneBefore: 1 } }, why)!;
assert.deepEqual(between.steps.map((s) => s.step), ["a", "b"]);

// cut off during the very first step: that step is the failed one, not "before any step"
const first = cutShortResult({ title: "t", results: [], current: { n: 1, total: 2, step: "do_on_screen", started: 0, doneBefore: 0 } }, "stopped")!;
assert.deepEqual(first.steps.map((s) => [s.step, s.status]), [["do_on_screen", "failed"]]);

// the live list is copied, not changed
const live = { title: "t", results: [ok("a")], current: { n: 2, total: 2, step: "b", started: 0, doneBefore: 1 } };
cutShortResult(live, why);
assert.equal(live.results.length, 1);

console.log("cut-short: 5/5 ok");
