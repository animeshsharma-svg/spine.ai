import { test, expect } from "../_pw";
// SRC-QCS-013 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// "Hide fields" lets you hide columns; hidden columns disappear from the view (and the count shows on the button); showing them again restores them.
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-QCS-013: Hide fields @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in (buyer)
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. Click 'Events'
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Find the RFQ with two bids and open it
  await page.getByText('QA_Platform SRC-BID-012 RFQ min qty 5').first().click();
  // 4. Master QCS tab
  await page.getByRole('tab', { name: 'Master QCS' }).first().click();
  // 5. Read columns; use Hide fields
  await page.locator(".ant-dropdown:not(.ant-dropdown-hidden) div >> text=/^Freight Custom$/").first().click();
});
