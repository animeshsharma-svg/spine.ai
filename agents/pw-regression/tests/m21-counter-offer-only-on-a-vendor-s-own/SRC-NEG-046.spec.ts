import { test, expect } from "../_pw";
// SRC-NEG-046 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Vendor A's price stays 100 on the RFQ stage and in Master QCS.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-NEG-046: Tech+RFQ project (RFQ stage): counter offer rejected @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in buyer
  // TODO (no locator recorded): session of buyer 97902 Procol Support (198678)
  // 2. Events
  await page.goto("");
  // 3. Find the Tech+RFQ project in evaluation
  await expect(page.getByText('QA_Platform SRC-NEG-046').first()).toBeVisible();
  // 4. Send a counter offer of 90 to Vendor A
  await expect(page.getByRole('button',{name:'Send Counter Offer'}).first()).toBeVisible();
  // 5. Log in vendor portal as Vendor A
  await page.goto("");
  // 6. Reject
  await expect(page.getByRole('dialog').getByRole('button',{name:'Decline'}).first()).toBeVisible();
  // 7. Expected: Vendor A's price stays 100 on the RFQ stage and in Master QCS
  await expect(page.locator("/project/RGRRa1pE/master_qcs").first()).toBeVisible();
});
