import { test, expect } from "../_pw";
// SRC-EVL-020 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The event chosen is the awarded event with PO, because only an event with a generated PO is in History as awarded. An event in any other state is not used for this test.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-EVL-020: Choose an existing event to test PO and History @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. From the left menu click "Events". The events list opens with the tabs Live, History, Drafts and Recurring
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Decide which state the test needs
  // TODO (no locator recorded): needs the awarded event with PO (SET-011 = RFX-22803 'QA_Platform Closed RFQ', awarded to Vendor 2, order 24817)
  // 4. Pick the awarded event with PO: use the tabs and Search Title, open the event and check its status badge and bids
  await page.getByText('QA_Platform Closed RFQ', { exact: true }).first().click();
  // 5. Note the event title and RFX number in Test Data
  await expect(page.getByText('RFX-22803').first()).toContainText("RFX-22803");
});
