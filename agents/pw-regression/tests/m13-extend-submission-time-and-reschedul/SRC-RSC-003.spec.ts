import { test, expect } from "../_pw";
// SRC-RSC-003 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Refused with a time error; nothing changes.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-RSC-003: Reschedule an upcoming event: pick a start time in the past @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in buyer
  // TODO (no locator recorded): session of buyer 97902 Procol Support (198678)
  // 2. Events
  await page.goto("");
  // 3. Search and open upcoming RFQ
  await expect(page.getByText('QA_Platform SRC-RSC-003 upcoming RFQ').first()).toBeVisible();
  // 4. Stage Settings
  await page.getByTestId('event-settings-button').first().click();
  // 5. Reschedule Event
  await page.getByRole('menuitem',{name:'Reschedule Event'}).first().click();
  // 6. Pick today, one hour ago
  await page.locator(".ant-time-picker-panel-select li '02' / '25'").first().click();
  // 7. Ok
  await page.getByRole('dialog').getByRole('button',{name:'Ok'}).first().click();
});
