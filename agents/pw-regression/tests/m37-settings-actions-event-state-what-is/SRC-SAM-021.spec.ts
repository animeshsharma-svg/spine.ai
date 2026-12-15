import { test, expect } from "../_pw";
import { execFileSync } from "node:child_process";
// SRC-SAM-021 — generated from spine's saved plan (the same steps spine ran when the case passed). Do not edit the checks:
// the case is the oracle. Start state: A live RFQ for 10 units where Vendor A (the first QA vendor) quoted 100 and Vendor B (the second) quoted 90. (built by API, opened on the event's summary page).
const PLAN = {
 "title": "Reschedule Event is not offered on a live RFQ with bids",
 "steps": [
  {
   "step": "require_setting",
   "args": {
    "key": "rfx_project_enabled",
    "value": true
   }
  },
  {
   "step": "open_prepared",
   "args": {
    "screen": "summary"
   },
   "note": "Open the prepared event with bids"
  },
  {
   "step": "open_event_settings",
   "args": {},
   "note": "Open the event settings menu"
  },
  {
   "step": "expect_options",
   "args": {
    "absent": [
     "Reschedule Event"
    ],
    "only": false
   },
   "note": "Assert Reschedule Event is not offered in the settings menu for a live event"
  }
 ]
};
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-SAM-021: Reschedule Event is not offered on a live RFQ where Vendor An and Vendor B have bid @needs-state @spine", async ({ page }) => {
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
  const r = await runPlan(page, { ...PLAN, context: { title: "QA_Platform SRC-SAM-021 " + Date.now().toString(36) } } as any);
  for (const s of r.steps) expect.soft(s.status, `step ${s.step}: ${s.detail ?? ""}`).toBe("ok");
  expect(r.unverified, "the plan checks something").not.toBe(true);
  expect(r.passed, "every check of the case passed").toBe(true);
});
