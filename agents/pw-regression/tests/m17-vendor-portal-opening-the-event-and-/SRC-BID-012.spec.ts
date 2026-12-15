import { test, expect } from "../_pw";
// SRC-BID-012 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Refused: "Quantity is less than minimum quantity" / "Quantity cannot be less than the allowed quantity".
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-BID-012: RFQ bid: Quantity below the minimum quantity @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to the vendor portal as Vendor A
  await page.goto("https://quotes.ag-ri.in/");
  // 2. Open the live RFQ (no bids)
  await page.getByText('RFQ-26720').first().click();
  // 3. Quote quantity 4 at 100
  await page.locator("[role=gridcell][aria-colindex=\"9\"] >> nth=0 >> input").fill("4");
  // 4. Submit
  await page.getByRole('button', { name: 'Submit Quote' }).nth(1).click();
});
