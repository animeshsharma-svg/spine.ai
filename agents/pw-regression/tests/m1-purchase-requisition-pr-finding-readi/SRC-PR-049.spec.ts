import { test, expect } from "../_pw";
import { execFileSync } from "node:child_process";
// SRC-PR-049 — generated from spine's saved plan (the same steps spine ran when the case passed). Do not edit the checks:
// the case is the oracle. Start state: from scratch: the steps create what they need.
const PLAN = {
 "title": "Source two material lines of two different PRs in one event",
 "steps": [
  {
   "step": "require_setting",
   "args": {
    "key": "rfx_project_enabled",
    "value": true
   }
  },
  {
   "step": "require_setting",
   "args": {
    "key": "lock_vendors_addition_in_event_creation",
    "value": false
   }
  },
  {
   "step": "open_purchase_requisitions"
  },
  {
   "step": "pr_tab",
   "args": {
    "tab": "Open"
   }
  },
  {
   "step": "select_pr",
   "args": {
    "items": 2
   }
  },
  {
   "step": "purchase_items"
  },
  {
   "step": "choose_stages",
   "args": {
    "stages": [
     "rfq"
    ]
   }
  },
  {
   "step": "expect_pr_items"
  },
  {
   "step": "select_template"
  },
  {
   "step": "fill_sheet"
  },
  {
   "step": "invite_vendor",
   "args": {},
   "note": "Invite a vendor from the product audience"
  },
  {
   "step": "set_schedule",
   "args": {
    "minutes": 30
   },
   "note": "Set schedule to 30 mins"
  },
  {
   "step": "publish",
   "args": {},
   "note": "Publish the event"
  },
  {
   "step": "expect_published",
   "args": {},
   "note": "Assert project page reached successfully"
  }
 ]
};
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-PR-049: Source two material lines of two different PRs in one event @writes @spine", async ({ page }) => {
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
  const r = await runPlan(page, { ...PLAN, context: { title: "QA_Platform SRC-PR-049 " + Date.now().toString(36) } } as any);
  for (const s of r.steps) expect.soft(s.status, `step ${s.step}: ${s.detail ?? ""}`).toBe("ok");
  expect(r.unverified, "the plan checks something").not.toBe(true);
  expect(r.passed, "every check of the case passed").toBe(true);
});
