import { test, expect } from "../_pw";
import { execFileSync } from "node:child_process";
// SRC-CRE-037 — generated from spine's saved plan (the same steps spine ran when the case passed). Do not edit the checks:
// the case is the oracle. Start state: from scratch: the steps create what they need.
const PLAN = {
 "title": "SRC-CRE-037 — Delete one of two rows",
 "steps": [
  {
   "step": "open_create",
   "args": {
    "path": "single-stage"
   },
   "note": "Open the single stage create screen"
  },
  {
   "step": "configure_single_stage",
   "args": {
    "eventType": "rfq"
   },
   "note": "Set event type to RFQ"
  },
  {
   "step": "set_title",
   "note": "Set event title"
  },
  {
   "step": "select_template",
   "note": "Select template"
  },
  {
   "step": "add_line_items",
   "args": {
    "count": 2
   },
   "note": "Add two line items"
  },
  {
   "step": "fill_sheet",
   "note": "Fill the pricing sheet for both items"
  },
  {
   "step": "click",
   "args": {
    "role": "button",
    "name": "Delete",
    "within": "Product"
   },
   "note": "Delete one of the rows"
  },
  {
   "step": "dialog",
   "args": {
    "action": "accept"
   },
   "note": "Confirm deletion in pop-up"
  },
  {
   "step": "expect_line_items",
   "args": {
    "count": 1
   },
   "note": "Assert that only one row remains"
  }
 ]
};
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-CRE-037: Delete one of two rows", async ({ page }) => {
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
  const r = await runPlan(page, { ...PLAN, context: { title: "QA_Platform SRC-CRE-037 " + Date.now().toString(36) } } as any);
  for (const s of r.steps) expect.soft(s.status, `step ${s.step}: ${s.detail ?? ""}`).toBe("ok");
  expect(r.unverified, "the plan checks something").not.toBe(true);
  expect(r.passed, "every check of the case passed").toBe(true);
});
