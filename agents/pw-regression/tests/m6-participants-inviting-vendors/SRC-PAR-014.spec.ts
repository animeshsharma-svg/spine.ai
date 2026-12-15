import { test, expect } from "../_pw";
// SRC-PAR-014 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Refused: "Please enter a valid email".
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-PAR-014: Invite a new vendor by e-mail with a bad address @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. From the left menu click "Events"
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Click the blue "Create Event" button
  await page.getByRole('button', { name: 'icon: plus Create Event M icon: down' }).first().click();
  // 4. In the pop-up click "Single Stage". Event Type "RFP"
  await page.getByText(/Single Stage/).first().click();
  // 5. Under Event Type click "RFQ"
  await page.getByRole('radio', { name: 'RFQ' }).first().click();
  // 6. Move the mouse over "Select Templates" and click the RFQ template
  await page.getByTestId('template-item-RFFEaw==').first().click();
  // 7. Product cell: type "CYLINDER" and click CYLINDER WITH KEY & KNOB
  await page.getByTestId('sheet-cell-1-product').getByRole('textbox').first().fill("CYLINDER");
  // 8. Quantity Requested 10, Tab; Delivery location Plant Name (LOC-0001)
  await page.getByTestId('sheet-cell-1-creator_quantity').getByRole('textbox').first().fill("10");
  // 9. Choose to invite a new vendor, type the e-mail "abc@" and a name
  // TODO (the written step acts, the trace recorded only a check): Participants menu > All Vendors drawer > Invite > 'Invite New Vendor' form: POC - Full Name 'QA_Platform Invite Test', Email 'abc@' (no inline message on blur) 
  await expect(page.getByText('Please enter a valid email').first()).toContainText("Please enter a valid email");
});
