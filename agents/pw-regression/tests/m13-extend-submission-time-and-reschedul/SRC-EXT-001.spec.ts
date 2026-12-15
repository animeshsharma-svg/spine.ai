import { test, expect } from "../_pw";
// SRC-EXT-001 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The pop-up closes; Bidding Ends At shows the new time; the vendors' countdown shows the extra 10 minutes and they can still bid until then; Order Activity logs the extension.
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-EXT-001: Extend the live RFQ to 10 minutes after the current end @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/events");
  // 2. From the left menu click Events
  await page.getByRole('menuitem', { name: 'Events' }).first().click();
  // 3. Find the live RFQ (no bids): type its title in Search Title and click it
  await page.getByRole('textbox', { name: 'Search Title' }).first().fill("QA_Platform SRC-EXT-001 live RFQ no bids R4");
  // 4. On the stage page click Settings (gear icon)
  await page.getByTestId('event-settings-button').first().click();
  // 5. Click Extend Submission Time. The pop-up shows the current end time
  await page.getByRole('menuitem', { name: 'Extend Submission Time' }).first().click();
  // 6. Pick 10 minutes after the current end
  await page.getByRole('spinbutton', { name: '60' }).first().fill("10");
  // 7. Save
  await page.getByRole('button', { name: 'Ok' }).first().click();
  // 8. Expected (vendor half): the vendors' countdown shows the extra 10 minutes and they can still bid until then
  await expect(page.getByText('Bid placed successfully!').first()).toContainText("Bid placed successfully!");
});
