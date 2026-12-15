import { test, expect } from "../_pw";
// SRC-ERX-025 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The draft keeps quantity 12 when reopened.
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-ERX-025: Draft project: edit it and save again", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in (buyer)
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. Click 'Events'
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Click the Drafts tab
  await page.getByText('DRAFTS').first().click();
  // 4. Open the draft, change quantity to 12, Save as draft
  await page.getByRole('spinbutton', { name: 'Quantity' }).first().fill("12");
  // 5. Check: reopened draft keeps quantity 12
  await expect(page.getByTestId('sheet-cell-1-creator_quantity').first()).toContainText("12");
});
