// Approve pending product requests on GMMCO as Procol Support (the approver "Step 1 Support"): tick the row → Add Response → remark → Approve. 4 Dec 2026.
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const NAMES = process.argv.slice(2).length ? process.argv.slice(2) : ["QA DPO Bearing", "QA DPO Gloves"];
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
for (const name of NAMES) {
  await page.goto("https://cpanel.ag-ri.in/approvals", { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForTimeout(8000);
  await page.getByText(/^\s*Pending on me/i).first().click().catch(() => {});
  await page.waitForTimeout(4000);
  const row = page.locator("tr, [role=row], .ant-table-row").filter({ hasText: name }).filter({ hasNot: page.locator("th") }).last();
  console.log(name, "row:", await row.count());
  if (!(await row.count())) continue;
  const cb = row.locator("input[type=checkbox], .ant-checkbox").first();
  console.log("  checkbox:", await cb.count());
  if (await cb.count()) await cb.click({ force: true }); else await row.click();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: /add response/i }).first().click();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: "/Users/animesh/Desktop/procol/test-cases/dpo-compare/approvals-response.png" });
  const cands = page.locator(".ant-modal:visible, .ant-popover:not(.ant-popover-hidden), .ant-drawer-open, .ant-dropdown:not(.ant-dropdown-hidden)");
  console.log("  candidates:", JSON.stringify(await cands.evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/\s+/g, " ").trim().slice(0, 120)))));
  const pop = cands.filter({ hasText: /remark|approve|reject/i }).first();
  console.log("  popover:", JSON.stringify((await pop.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 400)));
  console.log("  controls:", JSON.stringify(await pop.evaluate((e) => Array.from(e.querySelectorAll("button, input, textarea, .ant-select, .ant-radio-wrapper")).map((x) => `${x.tagName}:${(x as HTMLElement).innerText?.trim() || (x as HTMLInputElement).placeholder || x.className.slice(0, 30)}`)).catch(() => [])));
  const ta = pop.locator("textarea, input[type=text]").first();
  if (await ta.count()) await ta.fill("QA set-up restored (DPO-SET-003)").catch(() => {});
  const approve = pop.getByText(/^\s*Approve\s*$/i).first();
  if (await approve.count()) await approve.click({ force: true });
  await page.waitForTimeout(800);
  await page.waitForTimeout(2500);
  const confirm = page.locator(".ant-modal:visible, .ant-popover:not(.ant-popover-hidden)").filter({ hasText: /sure|confirm|yes/i }).first();
  if (await confirm.count()) { console.log("  confirm:", JSON.stringify((await confirm.innerText()).replace(/\s+/g, " ").slice(0, 200))); await confirm.getByRole("button", { name: /yes|ok|confirm|approve/i }).first().click().catch(() => {}); }
  await page.waitForTimeout(4000);
  console.log("  row after:", JSON.stringify((await page.locator("tr, [role=row], .ant-table-row").filter({ hasText: name }).last().innerText().catch(() => "(gone)")).replace(/\s+/g, " ").slice(0, 160)));
  console.log("  toasts:", JSON.stringify(await page.evaluate(`Array.from(document.querySelectorAll(".ant-message-notice, .ant-notification-notice")).map(e => e.innerText.trim())`)));
}
await browser.close();
