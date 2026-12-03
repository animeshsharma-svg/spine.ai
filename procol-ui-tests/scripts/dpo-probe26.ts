// The product EDIT screen on GMMCO (4 Dec 2026): from a product's page, "Edit" → what form opens, its Allowed for Direct PO box, its save button.
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/product/RGRjcGNrZA==?tab=order_info", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(9000);
const edit = page.getByRole("button", { name: /^edit$/i }).or(page.getByText(/^Edit$/)).first();
console.log("edit control:", await edit.count(), await edit.evaluate((e) => e.outerHTML.slice(0, 200)).catch(() => "-"));
await edit.click();
await page.waitForTimeout(6000);
console.log("url after Edit:", page.url());
const F = `(() => ({
  dialogs: Array.from(document.querySelectorAll(".ant-modal:not([style*='display: none']) .ant-modal-title, .ant-drawer-open .ant-drawer-title")).map(e => e.innerText.trim()),
  labels: Array.from(document.querySelectorAll(".ant-form-item-label label, label")).map(l => (l.innerText||"").trim()).filter(Boolean).slice(0, 40),
  buttons: Array.from(document.querySelectorAll("button")).map(b => (b.innerText||"").trim()).filter(Boolean).slice(0, 40),
  text: document.body.innerText.replace(/\\s+/g, " ").slice(0, 300)
}))()`;
console.log(JSON.stringify(await page.evaluate(F)).slice(0, 2000));
// the Allowed for Direct PO control on the edit form
const lab = page.locator("label, .ant-form-item-label").filter({ hasText: /^Allowed for Direct PO/ }).first();
console.log("dpo label:", await lab.count());
if (await lab.count()) {
  const item = lab.locator("xpath=ancestor::*[contains(@class,'ant-form-item') or contains(@class,'ant-row')][1]");
  console.log("dpo item html:", (await item.evaluate((e) => e.outerHTML).catch(() => "")).slice(0, 700));
}
await page.screenshot({ path: "/Users/animesh/Desktop/procol/test-cases/dpo-compare/product-edit.png", fullPage: false });
await browser.close();
