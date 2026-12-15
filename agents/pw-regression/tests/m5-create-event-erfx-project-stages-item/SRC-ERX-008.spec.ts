import { test, expect } from "../_pw";
// SRC-ERX-008 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// If the panel looks empty, clicking the remaining tab shows its content; nothing is lost.
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-ERX-008: After deleting a stage the panel is blank @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. From the left menu click "Events". The events list opens with the tabs Live, History, Drafts and Recurring
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Click the blue "Create Event" button at the top right
  await page.getByRole('button', { name: 'icon: plus Create Event M icon: down' }).first().click();
  // 4. In the pop-up click "eRFX Project" (Manage sourcing via a project approach). The project screen opens with one stage tab, "Auction"
  await page.getByRole('button', { name: 'Create Project 1' }).first().click();
  // 5. Add Technical Stage and delete Auction
  await page.getByRole('menuitem', { name: 'Delete' }).first().click();
});
