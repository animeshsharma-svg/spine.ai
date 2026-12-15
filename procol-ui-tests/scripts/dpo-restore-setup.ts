// Put the QA set-up products back the way DPO-SET-003 defines them (4 Dec 2026): QA DPO Bearing → Allowed for Direct PO "No",
// QA DPO Gloves → blank. Through the app's own Edit screen, as a tester would. Usage: npx tsx scripts/dpo-restore-setup.ts
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const WANT: Array<[string, string, string]> = [["QA DPO Bearing", "RGRjcGNrZA==", "No"], ["QA DPO Gloves", "", ""]];
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
for (const [name, key0, want] of WANT) {
  let key = key0;
  if (!key) {
    await page.goto("https://cpanel.ag-ri.in/products", { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForTimeout(8000);
    const box = page.getByPlaceholder(/search/i).first(); await box.click(); await box.fill(name); await box.press("Enter");
    await page.waitForTimeout(6000);
    const href = await page.getByText(name, { exact: true }).first().evaluate((e) => (e.closest("a") as HTMLAnchorElement | null)?.getAttribute("href") ?? "").catch(() => "");
    key = href.match(/\/product\/([^/?]+)/)?.[1] ?? "";
    console.log(name, "key:", key);
    if (!key) { console.log("  not found in the list"); continue; }
  }
  await page.goto(`https://cpanel.ag-ri.in/products/${key}/edit`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForTimeout(9000);
  const item = page.locator(".ant-form-item").filter({ has: page.locator("label", { hasText: /^Allowed for Direct PO$/ }) }).first();
  const sel = item.locator(".ant-select").first();
  console.log(name, "now shows:", JSON.stringify((await sel.innerText().catch(() => "")).trim()));
  if (want) {
    await sel.click(); await page.waitForTimeout(600);
    const opt = page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) li, .ant-select-dropdown:not(.ant-select-dropdown-hidden) [role=option]").filter({ hasText: new RegExp(`^\\s*${want}\\s*$`, "i") }).first();
    console.log("  options:", JSON.stringify(await page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) li").allInnerTexts()));
    await opt.click();
  } else {
    await sel.hover(); await page.waitForTimeout(400);
    const clear = sel.locator(".ant-select-selection__clear").first();
    console.log("  clear icon:", await clear.count());
    if (await clear.count()) await clear.click({ force: true });
  }
  await page.waitForTimeout(600);
  console.log("  set to:", JSON.stringify((await sel.innerText().catch(() => "")).trim()));
  await page.getByRole("button", { name: /^save$/i }).first().click();
  await page.waitForTimeout(4000);
  // a "Select Approval Flow" dialog?
  const dlg = page.locator(".ant-modal:visible").first();
  if (await dlg.count().catch(() => 0)) {
    console.log("  dialog:", JSON.stringify((await dlg.innerText()).replace(/\s+/g, " ").slice(0, 300)));
    const first = dlg.locator(".ant-select, [role=radio], li").first();
    if (await dlg.locator(".ant-select").count()) { await dlg.locator(".ant-select").first().click(); await page.waitForTimeout(500); await page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) li").first().click(); }
    else if (await first.count()) await first.click().catch(() => {});
    await dlg.getByRole("button", { name: /ok|submit|confirm|save/i }).first().click().catch(() => {});
    await page.waitForTimeout(4000);
  }
  console.log("  after SAVE url:", page.url(), "| toasts:", JSON.stringify(await page.evaluate(`Array.from(document.querySelectorAll(".ant-message-notice, .ant-notification-notice")).map(e => e.innerText.trim())`)));
}
await browser.close();
