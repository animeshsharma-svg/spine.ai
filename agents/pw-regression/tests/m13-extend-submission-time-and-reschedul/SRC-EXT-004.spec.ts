import { test, expect } from "../_pw";
// SRC-EXT-004 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Refused: "New time cannot be less than the current time".
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-EXT-004: Extend the live RFQ to a time already in the past @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in (buyer)
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. Click Events
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).first().click();
  // 3. Find the live RFQ (no bids) and open it
  await page.getByText('QA_Platform SRC-EXT-...').first().click();
  // 4. Click Settings (gear)
  await page.getByTestId('event-settings-button').first().click();
  // 5. Click Extend Submission Time
  await page.getByText('Extend Submission Time').first().click();
  // 6. Pick a time already in the past
  await page.locator("input.ant-calendar-input").first().fill("14 December 2026 10:00 AM");
  // 7. Save
  // TODO (the written step acts, the trace recorded only a check): clicked Ok
  await expect(page.getByText('New time cannot be less than the current time').first()).toContainText("New time cannot be less than the current time");
});
