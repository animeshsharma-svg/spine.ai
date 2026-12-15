import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/products", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(6000);
const NAV = `(() => Array.from(document.querySelectorAll("nav a, aside a, [class*=sider] a, [class*=menu] a, a[href^='/']")).map((a) => a.getAttribute("href") + " " + (a.getAttribute("title") || (a.innerText || "").trim().slice(0, 30))).filter((h, i, arr) => arr.indexOf(h) === i && !/^\\/product\\//.test(h)).slice(0, 60))()`;
console.log("nav:", JSON.stringify(await page.evaluate(NAV)));
for (const url of ["https://cpanel.ag-ri.in/approvals", "https://cpanel.ag-ri.in/approvals?type=product", "https://cpanel.ag-ri.in/product-approval", "https://cpanel.ag-ri.in/products?tab=approvals"]) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 }).catch(() => {});
  await page.waitForTimeout(6000);
  const TXT = `(() => ({ url: location.pathname + location.search, tabs: Array.from(document.querySelectorAll("[role=tab], .ant-tabs-tab")).map((e) => (e.innerText || "").trim()).filter(Boolean).slice(0, 10), has: /QA DPO Spare Product/i.test(document.body.innerText), text: document.body.innerText.replace(/\\s+/g, " ").slice(0, 300) }))()`;
  console.log("===", url, JSON.stringify(await page.evaluate(TXT)).slice(0, 600));
}
await browser.close();
