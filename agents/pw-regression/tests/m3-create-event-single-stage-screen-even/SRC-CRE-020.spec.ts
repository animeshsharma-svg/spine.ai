import { test, expect } from "../_pw";
// SRC-CRE-020 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Kept as 2.5 for units that allow decimals; for whole-number units the app rounds or refuses — record which.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-CRE-020: Reverse auction: Quantity Requested = a decimal 2.5 @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 0. (config) lock_vendors_addition_in_event_creation = Off
  // TODO (no locator recorded): config_read: true (spine restored it at 11:08); spine-cli config_switch -> false for SRC-CRE-020 (read back). The open create screen kept the field locked until
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. From the left menu click "Events"
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Click the blue "Create Event" button
  await page.getByRole('button', { name: 'icon: plus Create Event M icon: down' }).first().click();
  // 4. In the pop-up click "Single Stage". Event Type "RFP"
  await page.getByText(/Single Stage/).first().click();
  // 5. Under Event Type click "Auction"
  await page.getByRole('radio', { name: 'Auction' }).first().click();
  // 6. Move the mouse over "Select Templates" and click a reverse (buy) auction template
  await page.getByTestId('template-item-RFFEaw==').first().click();
  // 7. Add CYLINDER WITH KEY & KNOB with quantity 2.5 at Plant Name (LOC-0001) in the first row
  await page.getByTestId('sheet-cell-1-creator_quantity').getByRole('textbox').first().fill("2.5");
  // 8. Press Tab and read the cell
  // TODO (the written step acts, the trace recorded only a check): Tab, read the cell
  await expect(page.getByTestId('sheet-cell-1-creator_quantity').first()).toContainText("2.5 KG");
  // 9. Search vendors, click Vendor A
  await page.getByText('QA_Platform Vendor 1 1790820862139').first().click();
  // 10. Schedule chip > keep Start now, 30 Mins > Save Schedule
  await page.getByRole('button', { name: 'Save Schedule' }).first().click();
  // 11. Click Publish Event
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).first().click();
});
