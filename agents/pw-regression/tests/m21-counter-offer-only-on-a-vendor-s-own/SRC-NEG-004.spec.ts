import { test, expect } from "../_pw";
// SRC-NEG-004 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The counter offer stays pending ("Revoke Counter Offer" still shown); the comparison keeps 100; Vendor A cannot revise its price meanwhile ("You have a counter offer pending on this bid").
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-NEG-004: Counter offer while bidding is live: the vendor does not answer @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in (buyer)
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. Click Events
  await page.goto("https://cpanel.ag-ri.in/project/Wk5ka1pE/details");
  // 3. Find the RFQ with two bids
  await page.getByText('QA_Platform SRC-BID-...').first().click();
  // 4. Open the RFQ stage's Responses tab
  // TODO (the written step acts, the trace recorded only a check): stage tab opens Responses (?tab=compare)
  await expect(page.getByText('Counter Offer', { exact: true }).first()).toContainText("Counter Offer");
  // 5. Counter Offer on Vendor A's bid
  await page.getByText('Counter Offer', { exact: true }).nth(1).click();
  // 6. Tick the line, Price 100 -> 90, remarks 'Best price please'
  await page.locator(".pro-drawer-open input.ant-input-number-input").first().fill("90");
  // 7. Send Counter Offer
  await page.getByRole('button', { name: 'Send Counter Offer' }).first().click();
  // 8. Log in to the vendor portal as Vendor A
  await page.goto("https://quotes.ag-ri.in/");
  // 9. Do nothing
  await expect(page.getByText('A Counter Offer is pending on your bid').first()).toContainText("You cannot make further changes until you resolve it");
  // 10. Log in (buyer)
  await page.goto("");
  // 11. Click Events
  await page.goto("https://cpanel.ag-ri.in/project/Wk5ka1pE/UWRRRFpY?tab=compare");
  // 12. Find the RFQ
  // TODO (no locator recorded): same project
  // 13. Open Responses and Master QCS
  // TODO (the written step acts, the trace recorded only a check): read both
  await expect(page.getByText('Revoke Counter Offer').first()).toContainText("Revoke Counter Offer");
});
