import { test, expect } from "../_pw";
// SRC-AWD-008 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The allocation and proposal show Vendor B 10 × 90 = 900. The proposal is rejected; no PO is created; the buyer can start awarding again from Master QCS.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-AWD-008: Two bids: award all 10 units to the L1 vendor (B); approver rejects @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in buyer
  // TODO (no locator recorded): browser_signin buyer 198678 user 97902 (Procol Support) + storage state
  // 2. Events
  await page.goto("");
  // 3. Search closed RFQ and open
  await expect(page.locator("card RFX-22982").first()).toBeVisible();
  // 4. Master QCS -> Start Awarding
  await page.getByRole('button',{name:'Start Awarding'}).first().click();
  // 5. Allocate 10 to B
  await expect(page.getByRole('button',{name:'Award'}).first()).toBeVisible();
  // 6. Awarded Vendors (1/2)
  await expect(page.locator("button 'Awarded Vendors (1/2)'").first()).toBeVisible();
  // 7. Create Proposal
  await page.getByRole('button',{name:'Create Proposal'}).first().click();
  // 8. Submit Proposal
  await expect(page.locator(".editor-input").first()).toBeVisible();
  // 9. Approver rejects with remark
  await expect(page.getByRole('button',{name:'Reject'}).first()).toBeVisible();
  // 10. Expected: no PO, can award again
  await page.getByRole('button',{name:'Bid Selection Proposal Draft'}).first().click();
});
