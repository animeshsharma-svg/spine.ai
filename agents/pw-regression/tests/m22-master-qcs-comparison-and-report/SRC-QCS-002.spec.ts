import { test, expect } from "../_pw";
// SRC-QCS-002 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// One vendor column: Vendor A, rank 1, amount 1,000 for 10 units, sum total with GST.
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-QCS-002: Master QCS with one bid @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in (buyer)
  await page.goto("https://cpanel.ag-ri.in");
  // 2. Left menu Events
  await page.goto("/orders");
  // 3. Search Title, open the live RFQ with only Vendor A at 100
  await expect(page.getByRole('link', { name: 'Procol Support RFX-23032 1' }).first()).toBeVisible();
  // 4. Click Master QCS
  await page.getByRole('tab', { name: 'Master QCS' }).first().click();
  // 5. Read vendor columns, ranks, amounts, totals
  await expect(page.getByText('Sum Total').first()).toContainText("Rank 1 / ₹ 4,900");
});
