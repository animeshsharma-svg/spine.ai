/** testerHoldsThePoint: a partial plan that only opens a screen and asks a person is "needs a step" (15 Dec). */
import assert from "node:assert/strict";
import { testerHoldsThePoint } from "../src/checks/compiledUiText.js";

const t = (steps: string[], want: boolean, why: string) => { assert.equal(testerHoldsThePoint(steps), want, why); console.log(`ok — ${why}`); };
t(["open_purchase_requisitions", "ask_tester", "expect_screen_clean"], true, "open + ask + page clean holds no point (PRD-PR-007)");
t(["open_purchase_requisitions", "pr_tab", "expect_text", "ask_tester", "expect_text"], true, "open + tab + text + ask (PRD-PR-003)");
t(["open_prepared", "expect_navigated", "expect_events_list", "filter_events", "filter_events", "expect_event_in_list", "expect_event_status"], false, "a real plan with no ask stays (SRC-PO-003)");
t(["open_purchase_requisitions", "expect_screen_clean"], false, "no ask_tester: not this rule");
t(["open_event", "ask_tester", "expect_qcs_ranks"], false, "a specific check keeps it part-checked");
t(["open_create", "set_title", "ask_tester"], false, "a real action keeps it part-checked");
assert.equal(testerHoldsThePoint([{ step: "open_events_list" }, { step: "ask_tester" }]), true); console.log("ok — accepts plan step objects");
console.log("tester-point unit tests: all passed");
