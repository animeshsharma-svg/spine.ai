import { test, expect } from "../_pw";
// SRC-NEG-006 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Vendor A's current price becomes 90 (counter offer accepted); the buyer's Responses and Master QCS use 90 and the panel counts it under "Accepted Counter Offers"; awarding Vendor A uses 90 × 10 = 900.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-NEG-006: Counter offer during evaluation time: the vendor accepts @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in (buyer)
  await page.goto("https://cpanel.ag-ri.in");
  // 2. Events
  await page.goto("/orders");
  // 3. Find the RFQ in evaluation, click it
  await expect(page.getByRole('link', { name: /RFX-23037/ }).first()).toBeVisible();
  // 4. Open the RFQ stage's Responses tab
  await page.getByRole('tab', { name: 'RFQ' }).first().click();
  // 5. Counter Offer on Vendor A's bid
  await page.getByRole('columnheader', { name: /QA_Platform Vendor 1/ }).getByRole('button', { name: 'Counter Offer' }).first().click();
  // 6. Tick the line, Price 100 -> 90, remarks 'Best price please'
  await expect(page.getByPlaceholder('Enter your remarks here').first()).toBeVisible();
  // 7. Send Counter Offer
  await page.getByRole('button', { name: 'Send Counter Offer' }).first().click();
  // 8. Log in to vendor portal as Vendor A
  await page.goto("https://quotes.ag-ri.in/events");
  // 9. Open the event and the pending counter offer
  await expect(page.getByText('RFQ', { exact: true }).first()).toBeVisible();
  // 10. Click Accept
  await page.getByRole('button', { name: 'Accept Offer' }).first().click();
  // 11. Log in (buyer)
  // TODO (no locator recorded): buyer tab (same browser, buyer session kept)
  // 12. Events
  await page.goto("/orders");
  // 13. Find the RFQ, click it
  await expect(page.getByText('QA_Platform SRC-NEG-006 RFQ in evaluation A100 B90').first()).toBeVisible();
  // 14. Open Responses and Master QCS
  await page.getByText('Master QCS', { exact: true }).first().click();
  // 15. (expected) awarding Vendor A uses 90 x 10 = 900
  await page.getByRole('button', { name: 'Award', exact: true }).first().click();
});
