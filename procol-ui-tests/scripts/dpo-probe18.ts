// GMMCO's product bulk-upload TEMPLATE, every sheet: the columns, the sample row, and any lists of allowed values (4 Dec 2026).
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
import * as XLSX from "xlsx";
import { readFileSync, copyFileSync } from "node:fs";
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage();
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/product/bulk-upload", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(8000);
await page.getByRole("button", { name: /new upload/i }).first().click();
await page.waitForTimeout(1500);
console.log("popup text:", JSON.stringify(await page.evaluate(`(() => Array.from(document.querySelectorAll(".ant-modal:not([style*='display: none']), [role=dialog]")).map(m => (m.innerText||"").replace(/\\s+/g," ").trim()).join(" || "))()`)).slice(0, 600));
const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), page.getByRole("button", { name: /download template/i }).first().click()]);
const path = await dl.path();
copyFileSync(path!, "/Users/animesh/Desktop/procol/test-cases/dpo-compare/gmmco-product-template.xlsx");
const wb = XLSX.read(readFileSync(path!), { type: "buffer" });
for (const n of wb.SheetNames) {
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "" }) as unknown as string[][];
  console.log("## sheet", n, "rows", aoa.length, "cols", (aoa[0] || []).length);
  for (const r of aoa.slice(0, 8)) console.log("  ", JSON.stringify(r).slice(0, 900));
}
// data validations (drop-down lists) on the first sheet
const ws = wb.Sheets[wb.SheetNames[0]] as unknown as { "!dataValidation"?: unknown };
console.log("validations:", JSON.stringify(ws["!dataValidation"] ?? null).slice(0, 1500));
await browser.close();
