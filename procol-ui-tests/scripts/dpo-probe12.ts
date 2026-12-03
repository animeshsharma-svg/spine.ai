import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
const TEXT = `(() => ({ tabs: Array.from(document.querySelectorAll("[role=tab], .ant-tabs-tab")).map((e) => (e.innerText || "").trim()).filter(Boolean).slice(0, 12), buttons: Array.from(document.querySelectorAll("button")).map((e) => (e.innerText || "").trim()).filter(Boolean).slice(0, 20), selects: Array.from(document.querySelectorAll(".ant-select-selection-selected-value, .ant-select-selection__placeholder")).map((e) => (e.innerText || "").trim()).filter(Boolean).slice(0, 12), rows: Array.from(document.querySelectorAll("tr[data-row-key]")).length, firstRows: Array.from(document.querySelectorAll("tr[data-row-key]")).slice(0, 4).map((r) => (r.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 120)), links: Array.from(document.querySelectorAll("a[href*='product']")).map((a) => a.getAttribute("href")).filter((h, i, arr) => arr.indexOf(h) === i).slice(0, 15) }))()`;
for (const url of ["https://cpanel.ag-ri.in/products", "https://cpanel.ag-ri.in/products?status=in_review", "https://cpanel.ag-ri.in/product-approvals", "https://cpanel.ag-ri.in/products/approvals"]) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 }).catch((e) => console.log("goto:", e.message.slice(0, 60)));
  await page.waitForTimeout(7000);
  console.log("===", url, "→", page.url());
  console.log(JSON.stringify(await page.evaluate(TEXT)).slice(0, 1400));
}
// the new product's own page, by code
await page.goto("https://cpanel.ag-ri.in/products", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(6000);
const search = page.getByPlaceholder(/search/i).first();
await search.fill("CS1314005001031"); await search.press("Enter"); await page.waitForTimeout(4000);
console.log("search by code rows:", JSON.stringify((await page.evaluate(TEXT) as any).firstRows));
await browser.close();
