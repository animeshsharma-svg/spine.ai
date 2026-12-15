import { test, expect } from "../_pw";
// SRC-NEG-042 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Accepted; the vendor sees 89.50.
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-NEG-042: Counter offer price 89.50 (decimals) @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in (buyer)
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. Click 'Events'
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Find the RFQ in evaluation and open it
  await page.getByText('QA_Platform SRC-CRE-014 RFQ big quantity').first().click();
  // 4. Responses > Counter Offer on Vendor A
  await page.getByRole('button', { name: 'Counter Offer' }).first().click();
  // 5. Tick the line, type 89.50
  await page.locator(".pro-drawer-open input.ant-input-number-input").first().fill("89.50");
  // 6. Send Counter Offer
  await page.locator(".pro-drawer-open button:has-text(\"Send Counter Offer\")").first().click();
  // 7. Check: the vendor sees 89.50
  await expect(page.locator("text=₹ 89.5 /KG").first()).toContainText("89.5");
});
