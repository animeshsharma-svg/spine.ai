import { test, expect } from "../_pw";
// SRC-SCH-006 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Bidding ends 2 hours after the start.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-SCH-006: Custom duration of 2 hours @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to Procol (buyer side)
  // TODO (no locator recorded): saved console session (Procol Support) on browser-headless
  // 2. Events list
  await page.getByRole('menuitem', { name: 'Events' }).first().click();
  // 3. Create Event
  await page.getByRole('button', { name: /Create Event/ }).first().click();
  // 4. Single Stage, Event Type RFP
  await page.getByText(/Single Stage/).first().click();
  // 5. Event Type RFQ
  await page.getByRole('radio', { name: 'RFQ' }).first().click();
  // 6. Select Templates > RFQ template
  await page.locator("[data-testid='template-item-RFFEaw==']").first().click();
  // 7. Product CYLINDER WITH KEY & KNOB, variant Default Variant
  await expect(page.getByTestId('sheet-cell-1-product').getByRole('textbox').first()).toBeVisible();
  // 8. Quantity 10, Delivery location Plant Name (LOC-0001)
  await expect(page.getByTestId('sheet-cell-1-creator_quantity').getByRole('textbox').first()).toBeVisible();
  // 9. Add Vendor A
  await page.getByRole('menuitem', { name: 'QA_Platform Vendor 1' }).first().click();
  // 10. Schedule chip > Schedule Event drawer
  await page.getByRole('button', { name: /Now - .*Mins/ }).first().click();
  // 11. Duration Custom, 2 hours
  await expect(page.getByRole('tooltip').getByRole('spinbutton').first()).toBeVisible();
  // 12. Save Schedule
  await page.getByRole('button', { name: 'Save Schedule' }).first().click();
  // 13. Publish Event, confirm
  await page.getByRole('button', { name: 'Publish', exact: true }).first().click();
});
