import { test, expect } from "../_pw";
// SRC-PAR-021 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Vendor A sees it and can open it. Vendor C (not invited) does not see it; opening its link shows not-authorised.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-PAR-021: An invited vendor sees the event; an uninvited one does not @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 0. (start state) the live RFQ (no bids) with Vendors A and B invited
  // TODO (no locator recorded): used RFX-22894 'QA_Platform SRC-EVL-011 Draft Project' (published by SRC-EVL-011 at 10:55 IST, live till 11:25, no bids) — invited QA_Platform Vendor 1 (= A) on
  // 1. Log in to the Procol vendor portal with Vendor A's user
  await page.goto("https://quotes.ag-ri.in/");
  // 2. Look for the event in the Live list
  await page.getByText('QA_Platform SRC-EVL-011 Draft Project').first().click();
  // 3. Log in to the Procol vendor portal with Vendor C's user
  await page.goto("https://quotes.ag-ri.in/");
  // 4. Look for the same event
  await expect(page.getByText('You are not authorized to perform this action').first()).toContainText("You are not authorized to perform this action");
});
