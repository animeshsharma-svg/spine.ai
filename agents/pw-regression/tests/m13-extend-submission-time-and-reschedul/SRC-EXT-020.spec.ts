import { test, expect } from "../_pw";
// SRC-EXT-020 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The extension lands before the end; Vendor A's bid two minutes later is accepted.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-EXT-020: Extend with one minute left while a vendor is typing @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in buyer
  // TODO (no locator recorded): session of buyer 97902 Procol Support (198678)
  // 2. Events
  await page.goto("");
  // 3. Find a live RFQ ending in 1 minute
  await expect(page.getByText('QA_Platform SRC-EXT-020 live RFQ short').first()).toBeVisible();
  // 4. Stage Settings
  await page.getByTestId('event-settings-button').first().click();
  // 5. Extend Submission Time end + 15 minutes, save
  await page.getByRole('dialog').getByRole('button',{name:'Ok'}).first().click();
  // 6. Log in vendor portal as Vendor A
  await page.goto("");
  // 7. Submit 95 two minutes later
  await expect(page.getByRole('button',{name:'Submit Quote'}).last()).toBeVisible();
});
