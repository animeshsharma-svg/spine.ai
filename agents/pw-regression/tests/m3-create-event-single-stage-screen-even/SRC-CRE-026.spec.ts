import { test, expect } from "../_pw";
// SRC-CRE-026 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The cell does not keep letters (numeric cells reject non-numbers when you press Tab).
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-CRE-026: Forward auction: Quantity Requested = letters \"abc\" @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. From the left menu click "Events". The events list opens with the tabs Live, History, Drafts and Recurring
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Click the blue "Create Event" button at the top right
  await page.getByRole('button', { name: 'icon: plus Create Event M icon: down' }).first().click();
  // 4. In the pop-up click "Single Stage" (Source through RFP / RFQ / Auction). The create screen opens with Event Type set to "RFP"
  await page.getByRole('menuitem', { name: /Single Stage/ }).first().click();
  // 5. Under Event Type click "Auction"
  await page.getByRole('radio', { name: 'Auction' }).first().click();
  // 6. Move the mouse over "Select Templates" and click a forward (sell) auction template. The product sheet appears
  await page.getByTestId('template-item-WGtYaw==').first().click();
  // 7. Add CYLINDER WITH KEY & KNOB with quantity abc at Plant Name (LOC-0001) in the first row
  await page.getByTestId('sheet-cell-1-creator_quantity').getByRole('textbox').first().fill("abc");
  // 8. Press Tab and read the cell
  // TODO (the written step acts, the trace recorded only a check): pressed Tab, read the cell
  // TODO (check against empty text proves nothing): Quantity Available cell EMPTY (letters not kept); focus moved to Pickup location
  // 9. Click "Search vendors you want to add" under Participants, type the name of Vendor A and click it under "VENDORS" in the list
  await page.getByText('QA_Platform Vendor 1 1790820862139').first().click();
  // 10. Click the schedule chip in the footer (it reads "Now - <time> ( 30 Mins )"). In the "Schedule Event" drawer keep "Start now", keep "Duration" 30 Mins and click "Save Schedule"
  await page.getByRole('button', { name: 'Save Schedule' }).first().click();
  // 11. Click Publish Event
  // TODO (the written step acts, the trace recorded only a check): Publish Event > pop-up (Starts on Now, Ending at 14 December 2026 11:31 AM (30 Mins), Evaluation time 30 Mins, Vendors invited: 1) > Publish
  await expect(page.getByText('Sheet partially filled, please check again.').first()).toContainText("Sheet partially filled, please check again.");
});
