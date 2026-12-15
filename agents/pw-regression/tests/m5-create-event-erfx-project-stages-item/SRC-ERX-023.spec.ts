import { test, expect } from "../_pw";
import { execFileSync } from "node:child_process";
// SRC-ERX-023 — generated from spine's saved plan (the same steps spine ran when the case passed). Do not edit the checks:
// the case is the oracle. Start state: from scratch: the steps create what they need.
const PLAN = {
 "title": "SRC-ERX-023 Save as draft with a schedule saved",
 "steps": [
  {
   "step": "open_create",
   "args": {
    "path": "erfx"
   },
   "note": "Open eRFX project create screen"
  },
  {
   "step": "require_setting",
   "args": {
    "key": "rfx_project_enabled",
    "value": "On"
   },
   "note": "Ensure eRFX project creation is enabled"
  },
  {
   "step": "require_setting",
   "args": {
    "key": "allow_draft_project_creation",
    "value": "On"
   },
   "note": "Ensure draft project creation is enabled"
  },
  {
   "step": "set_title",
   "args": {},
   "note": "Fill unique auto-generated event title"
  },
  {
   "step": "select_template",
   "args": {},
   "note": "Select default pricing template"
  },
  {
   "step": "add_line_items",
   "args": {
    "count": 1
   },
   "note": "Add a line item to satisfy draft requirements"
  },
  {
   "step": "fill_sheet",
   "args": {},
   "note": "Fill pricing sheet cells"
  },
  {
   "step": "set_schedule",
   "args": {
    "minutes": 60
   },
   "note": "Save a schedule of 60 Mins"
  },
  {
   "step": "save_draft",
   "args": {},
   "note": "Save as draft"
  },
  {
   "step": "expect_no_error",
   "args": {},
   "note": "Assert no errors occurred during draft save"
  },
  {
   "step": "open_events_list",
   "args": {},
   "note": "Open the events list"
  },
  {
   "step": "filter_events",
   "args": {
    "tab": "Drafts"
   },
   "note": "Switch to Drafts tab"
  },
  {
   "step": "expect_event_in_list",
   "args": {},
   "note": "Assert the draft event is present in the list"
  },
  {
   "step": "expect_event_status",
   "args": {
    "status": "Draft"
   },
   "note": "Assert the draft status is correct"
  }
 ]
};
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-ERX-023: Save as draft with a schedule saved @writes @spine", async ({ page }) => {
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
  const r = await runPlan(page, { ...PLAN, context: { title: "QA_Platform SRC-ERX-023 " + Date.now().toString(36) } } as any);
  for (const s of r.steps) expect.soft(s.status, `step ${s.step}: ${s.detail ?? ""}`).toBe("ok");
  expect(r.unverified, "the plan checks something").not.toBe(true);
  expect(r.passed, "every check of the case passed").toBe(true);
});
