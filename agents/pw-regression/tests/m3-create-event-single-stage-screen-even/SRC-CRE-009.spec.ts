import { test, expect } from "../_pw";
import { execFileSync } from "node:child_process";
// SRC-CRE-009 — generated from spine's saved plan (the same steps spine ran when the case passed). Do not edit the checks:
// the case is the oracle. Start state: from scratch: the steps create what they need.
const PLAN = {
 "title": "RFQ quantity requested blank validation",
 "steps": [
  {
   "step": "require_setting",
   "args": {
    "key": "default_event_type",
    "value": "rfq"
   }
  },
  {
   "step": "open_create",
   "args": {
    "path": "single-stage"
   },
   "note": "Open single stage create screen"
  },
  {
   "step": "require_setting",
   "args": {
    "key": "lock_vendors_addition_in_event_creation",
    "value": "Off"
   },
   "note": "Ensure vendors can be added during event creation"
  },
  {
   "step": "configure_single_stage",
   "args": {
    "eventType": "rfq",
    "awarding": "lot"
   },
   "note": "Configure event type as RFQ"
  },
  {
   "step": "set_title",
   "args": {},
   "note": "Set a unique event title"
  },
  {
   "step": "select_template",
   "note": "Select the RFQ template"
  },
  {
   "step": "add_line_items",
   "args": {
    "count": 1,
    "search": "CYLINDER WITH KEY & KNOB"
   },
   "note": "Add a line item"
  },
  {
   "step": "fill_sheet"
  },
  {
   "step": "set_sheet_cell",
   "args": {
    "column": "Quantity Requested",
    "row": 1,
    "value": ""
   },
   "note": "Leave quantity requested blank"
  },
  {
   "step": "set_sheet_cell",
   "args": {
    "column": "Delivery location",
    "row": 1,
    "value": "Plant Name (LOC-0001)"
   },
   "note": "Select delivery location"
  },
  {
   "step": "invite_vendor",
   "args": {
    "count": 1
   },
   "note": "Invite a test vendor"
  },
  {
   "step": "set_schedule",
   "args": {
    "minutes": 30
   },
   "note": "Set schedule duration"
  },
  {
   "step": "publish",
   "note": "Attempt to publish with blank quantity"
  },
  {
   "step": "expect_error",
   "args": {
    "contains": "Please fill valid quantity on every line item"
   },
   "note": "Assert error message for blank quantity"
  }
 ]
};
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-CRE-009: RFQ: Quantity Requested = blank @writes @spine", async ({ page }) => {
  // A setting the case needs: a plain spec run never switches it. Read it (read-only); at the needed value the
  // runner is told it is set, otherwise the spec is skipped with the setting named (never a silent fail).
  for (const st of PLAN.steps.filter((x: any) => x.step === "require_setting")) {
    const key = String(st.args?.key ?? ""); const want = /^(on|true|yes)$/i.test(String(st.args?.value)) ? true : /^(off|false|no)$/i.test(String(st.args?.value)) ? false : st.args?.value;
    let now: unknown;
    try { now = JSON.parse(execFileSync("/Users/animesh/Desktop/procol-rca-wt/prototype/node_modules/.bin/tsx", ["/Users/animesh/Desktop/procol-rca-wt/agents/spine-mcp/cli.ts", "config_read", JSON.stringify({ company: Number(process.env.COMPANY_ID ?? 198678), key })], { encoding: "utf8", cwd: "/Users/animesh/Desktop/procol-rca-wt" })).settings?.[0]?.value; } catch { now = undefined; }
    test.skip(String(now) !== String(want), `needs the company setting ${key} = ${String(want)} (it is ${String(now)}); a plain spec run never switches settings`);
    process.env.UI_SETTINGS_APPLIED = [process.env.UI_SETTINGS_APPLIED, key].filter(Boolean).join(",");
  }
  const { runPlan } = await import("/Users/animesh/Desktop/procol-rca-wt/procol-ui-tests/src/plan/runPlan.ts");
  const r = await runPlan(page, { ...PLAN, context: { title: "QA_Platform SRC-CRE-009 " + Date.now().toString(36) } } as any);
  for (const s of r.steps) expect.soft(s.status, `step ${s.step}: ${s.detail ?? ""}`).toBe("ok");
  expect(r.unverified, "the plan checks something").not.toBe(true);
  expect(r.passed, "every check of the case passed").toBe(true);
});
