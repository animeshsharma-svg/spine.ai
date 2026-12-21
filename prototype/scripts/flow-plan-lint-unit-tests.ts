// lintPlan on a flow's compiled plan (15 Dec, FLOW-OBLK3F): PR-list checks on event screens are dropped; a PO the case
// asks for is added after the award. Run: npx tsx scripts/flow-plan-lint-unit-tests.ts
import assert from "node:assert/strict";
import { lintPlan } from "../src/agents/planner.ts";

const s = (step: string, args: Record<string, unknown> = {}) => ({ step, args });
const plan = { title: "flow", steps: [
  s("open_purchase_requisitions"), s("pr_tab", { tab: "Open" }), s("select_pr", { pr: "0260000043", items: 2 }),
  s("purchase_items"), s("choose_stages", { stages: ["rfq"] }), s("expect_pr_items"), s("publish"), s("expect_published"),
  s("open_participants"), s("expect_participant", { vendor: "A" }), s("expect_table", { row: "0260000043" }),
  s("open_event"), s("place_bid", { vendor: "A", price: 100 }), s("expect_bid_submitted"),
  s("close_event", { natural: true }), s("open_master_qcs"), s("award_event", { vendor: "lowest" }), s("expect_awarded"),
  s("expect_text", { text: "samplevendor@vendortestt.co" }), s("expect_text", { text: "Ordered" }),
] };
const caseText = "Steps:\n12. Open the PO form for the awarded vendor, fill the required fields and generate the PO\nExpected: One PO is generated for the awarded vendor with 2 lines. The PR lines move from Open to In Progress and then to Ordered.";
const { plan: out, repairs } = lintPlan(structuredClone(plan) as never, caseText);
const names = out.steps.map((x) => `${x.step}${x.args?.row ? `:${x.args.row}` : ""}${x.args?.text ? `:${x.args.text}` : ""}`);

assert.ok(!names.includes("expect_table:0260000043"), "the PR number is not looked for on the Participants tab");
assert.ok(names.indexOf("place_bid") > 0, "the bids still follow");
assert.ok(!names.includes("expect_text:Ordered"), "“Ordered” is not read on the award screen");
assert.ok(names.includes("expect_text:samplevendor@vendortestt.co"), "the awarded vendor check stays");
const po = names.indexOf("create_po");
assert.ok(po > names.indexOf("expect_text:samplevendor@vendortestt.co"), "create_po comes after the award's own checks");
assert.equal(names[po + 1], "expect_po_items");
assert.ok(repairs.some((r) => /create_po/.test(r)));

// a case that says nothing about a PO gets none; a PR check after re-opening the PR list stays
const noPo = lintPlan(structuredClone({ title: "x", steps: [s("open_event"), s("award_event"), s("open_purchase_requisitions"), s("expect_table", { row: "0260000043" })] }) as never, "Award L1.");
assert.ok(!noPo.plan.steps.some((x) => x.step === "create_po"));
assert.ok(noPo.plan.steps.some((x) => x.step === "expect_table"));
// a plan that already makes the PO is left alone
const hasPo = lintPlan(structuredClone({ title: "x", steps: [s("award_event"), s("create_po")] }) as never, "generate the PO");
assert.equal(hasPo.plan.steps.filter((x) => x.step === "create_po").length, 1);
console.log("flow-plan-lint: all pass");
