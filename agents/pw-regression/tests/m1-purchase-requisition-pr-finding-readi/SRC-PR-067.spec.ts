import { test, expect } from "../_pw";
import { execFileSync } from "node:child_process";
// SRC-PR-067 — generated from spine's saved plan (the same steps spine ran when the case passed). Do not edit the checks:
// the case is the oracle. Start state: from scratch: the steps create what they need.
const PLAN = {
 "title": "Open PR Detail Page",
 "steps": [
  {
   "step": "require_setting",
   "args": {
    "key": "is_pr_audit_trail_available",
    "value": "On"
   },
   "note": "Enable the configured purchase-request audit trail for this case."
  },
  {
   "step": "open_purchase_requisitions",
   "args": {},
   "note": "Open the Purchase Requisitions list as the buyer."
  },
  {
   "step": "do_on_screen",
   "args": {
    "goal": "select a PR from the Open purchase requisitions list by clicking its PR number, then stop on the PR detail page showing every line's type, Requested/Open/In Progress/Ordered quantities, unit and plant, plus the PR header with requester, dates and status"
   },
   "note": "The catalog has no dedicated PR-number detail navigation or assertion step, so inspect the requested detail page directly in the buyer session."
  },
  {
   "step": "expect_screen_clean",
   "args": {},
   "note": "Confirm the opened PR detail page has no loading failure, raw identifiers, or application error."
  }
 ]
};
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-PR-067: Open a PR's detail page @needs-state @spine", async ({ page }) => {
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
  const r = await runPlan(page, { ...PLAN, context: { title: "QA_Platform SRC-PR-067 " + Date.now().toString(36) } } as any);
  for (const s of r.steps) expect.soft(s.status, `step ${s.step}: ${s.detail ?? ""}`).toBe("ok");
  expect(r.unverified, "the plan checks something").not.toBe(true);
  expect(r.passed, "every check of the case passed").toBe(true);
});
