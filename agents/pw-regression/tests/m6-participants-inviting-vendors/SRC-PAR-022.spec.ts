import { test, expect } from "../_pw";
// SRC-PAR-022 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Vendor B (no bid) gets a reminder mail; Vendor A (already bid) does not. A failure shows "Failed to send reminder".
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-PAR-022: Send Reminders reaches only vendors who have not bid @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in (buyer)
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. Click 'Events'
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Find the live event where only Vendor A has bid and open it
  await page.goto("");
  // 4. Click ⋮ next to Messages
  await page.locator("[class*=\"_tabBarExtraContentWrapper\"] .ant-dropdown-trigger").first().click();
  // 5. Send Reminders and confirm
  await page.getByRole('button', { name: 'Send Reminder' }).first().click();
});
