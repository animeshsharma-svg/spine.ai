import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/products", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(8000);
const ROWS = `(() => Array.from(document.querySelectorAll("a[href^='/product/']")).map((a) => { const row = a.closest("tr, .ant-table-row, [class*=row]") || a.parentElement; return ((row && row.innerText) || a.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 140); }).filter(Boolean))()`;
const rows = (await page.evaluate(ROWS)) as string[];
console.log("page 1 rows:", rows.length);
console.log("new QA rows:", JSON.stringify(rows.filter((r) => /QA DPO Spare Product/i.test(r))));
console.log("first 3:", JSON.stringify(rows.slice(0, 3)));
// the search-by box: its options
const by = page.locator(".ant-select").filter({ hasText: /Item Name/ }).first();
await by.click({ timeout: 4000 }).catch(() => {});
await page.waitForTimeout(700);
const OPTS = `(() => Array.from(document.querySelectorAll(".ant-select-dropdown:not(.ant-select-dropdown-hidden) li, .ant-select-dropdown:not(.ant-select-dropdown-hidden) [role=option]")).filter((e) => e.getClientRects().length).map((e) => (e.innerText || "").trim()).slice(0, 12))()`;
console.log("search-by options:", JSON.stringify(await page.evaluate(OPTS)));
const codeOpt = page.locator(".ant-select-dropdown:not(.ant-select-dropdown-hidden) li, .ant-select-dropdown:not(.ant-select-dropdown-hidden) [role=option]").filter({ hasText: /product code/i }).first();
if (await codeOpt.count()) { await codeOpt.click(); await page.waitForTimeout(500); }
const search = page.getByPlaceholder(/search/i).first();
await search.fill("CS1314005001032"); await search.press("Enter"); await page.waitForTimeout(5000);
console.log("by code rows:", JSON.stringify(((await page.evaluate(ROWS)) as string[]).slice(0, 3)));
await browser.close();
