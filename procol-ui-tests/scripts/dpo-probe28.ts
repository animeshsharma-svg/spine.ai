// The PR bulk-upload pop-up and template on GMMCO (4 Dec 2026): controls, PR Type options, template columns + sample row.
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
import * as XLSX from "xlsx";
import { readFileSync, copyFileSync } from "node:fs";
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage();
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/purchase-requisitions/bulk-upload", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(8000);
console.log("url:", page.url(), "| rows:", JSON.stringify(await page.evaluate(`Array.from(document.querySelectorAll("tbody tr")).slice(0,3).map(tr => tr.innerText.replace(/\\s+/g," ").trim().slice(0,140))`)));
await page.getByRole("button", { name: /new upload/i }).first().click();
await page.waitForTimeout(1500);
const M = `(() => Array.from(document.querySelectorAll(".ant-modal:not([style*='display: none'])")).map(m => ({ text: (m.innerText||"").replace(/\\s+/g," ").trim().slice(0,400), controls: Array.from(m.querySelectorAll("button, .ant-select, input, label")).map(x => x.tagName + ":" + ((x.innerText||x.placeholder||x.className)+"").trim().slice(0,40)) })))()`;
console.log("popup:", JSON.stringify(await page.evaluate(M)).slice(0, 1200));
const sel = page.locator(".ant-modal:visible .ant-select").first();
if (await sel.count()) { await sel.click(); await page.waitForTimeout(600); console.log("PR Type options:", JSON.stringify(await page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) li").allInnerTexts())); await page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) li").filter({ hasText: /material/i }).first().click().catch(() => {}); await page.waitForTimeout(500); }
const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), page.getByRole("button", { name: /download template/i }).first().click()]);
const path = await dl.path();
console.log("template file:", dl.suggestedFilename());
copyFileSync(path!, "/Users/animesh/Desktop/procol/test-cases/dpo-compare/gmmco-pr-template.xlsx");
const wb = XLSX.read(readFileSync(path!), { type: "buffer" });
for (const n of wb.SheetNames) { const aoa = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "" }) as unknown as string[][]; console.log("## sheet", n, "rows", aoa.length); for (const r of aoa.slice(0, 4)) console.log("  ", JSON.stringify(r).slice(0, 600)); }
await browser.close();
