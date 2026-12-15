import { test, expect } from "../_pw";
// SRC-QCS-004 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Ranks: B 1 (900), C 2 (950), A 3 (1,000).
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-QCS-004: Master QCS with three bids @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Click Events
  await page.goto("https://cpanel.ag-ri.in/project/WmROa1pE/details");
  // 2. Find the RFQ with A 100, B 90, C 95
  // TODO (check against empty text proves nothing): QA_Platform SRC-QCS-004 RFQ three bids
  // 3. Click the Master QCS tab
  await page.getByText('Master QCS', { exact: true }).first().click();
  // 4. Read vendor columns, ranks, amounts and totals
  await expect(page.getByText('Rank').first()).toContainText("3 1 2");
});
