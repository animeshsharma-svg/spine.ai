import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
for (const q of ["QA DPO Bearing", "QA DPO Upload 12032044", "QA DPO Probe"]) {
  await page.goto("https://cpanel.ag-ri.in/products", { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForTimeout(9000);
  console.log("rows before:", await page.locator(".ant-table-row, tbody tr, [role=row]").count());
  const box = page.getByPlaceholder(/search/i).first();
  await box.click(); await box.fill(q); await box.press("Enter");
  let seen = false;
  for (let i = 0; i < 20 && !seen; i++) { await page.waitForTimeout(1000); seen = await page.evaluate(`document.body.innerText.includes(${JSON.stringify(q)}) && document.querySelectorAll(".ant-table-row,[role=row]").length > 1`); }
  console.log(`== "${q}": seen=${seen} rows=${await page.locator(".ant-table-row, [role=row]").count()} url=${page.url()}`);
  console.log("   text:", JSON.stringify(await page.evaluate(`document.body.innerText.replace(/\\s+/g," ").slice(0,500)`)));
}
await browser.close();
