import { test, expect } from "../_pw";
// SRC-EXT-006 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The new end is 2 hours later everywhere (project page, vendor countdown).
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-EXT-006: Extend the live reverse auction to 2 hours after the current end @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in (buyer)
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. Click Events
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Search Title, open the live reverse auction
  await page.getByRole('textbox', { name: 'Search Title' }).first().fill("QA_Platform SRC-EXT-006");
  // 4. Settings (gear)
  await page.getByTestId('event-settings-button').first().click();
  // 5. Extend Submission Time
  await page.getByText('Extend Submission Time').first().click();
  // 6. Pick 2 hours after the current end
  await page.getByRole('option', { name: 'Hour(s)' }).first().selectOption("2 Hour(s)");
  // 7. Save
  await page.getByRole('button', { name: 'Ok' }).first().click();
});
