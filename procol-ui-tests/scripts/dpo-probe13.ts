import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
const calls: string[] = [];
page.on("request", (r) => { const u = r.url(); if (/\/api\/.*product/i.test(u) && r.method() === "GET") calls.push(u.replace("https://cpanel.ag-ri.in", "").slice(0, 220)); });
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/products", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(8000);
console.log("list calls:", JSON.stringify(calls.slice(-6)));
const CONTROLS = `(() => ({ selectsText: Array.from(document.querySelectorAll(".ant-select")).map((e) => (e.innerText || "").replace(/\\s+/g, " ").trim()).slice(0, 10), checkboxes: Array.from(document.querySelectorAll(".ant-checkbox-wrapper, label")).map((e) => (e.innerText || "").trim()).filter(Boolean).slice(0, 20), chips: Array.from(document.querySelectorAll(".ant-tag, .ant-radio-button-wrapper, .ant-segmented-item")).map((e) => (e.innerText || "").trim()).filter(Boolean).slice(0, 20), headings: Array.from(document.querySelectorAll("h1,h2,h3,h4,.ant-page-header-heading-title")).map((e) => (e.innerText || "").trim()).filter(Boolean).slice(0, 8), top: (document.querySelector("main, .ant-layout-content, #root") || document.body).innerText.replace(/\\s+/g, " ").slice(0, 700) }))()`;
console.log("controls:", JSON.stringify(await page.evaluate(CONTROLS)).slice(0, 1600));
const more = page.getByRole("button", { name: /show more/i }).first();
if (await more.isVisible().catch(() => false)) { await more.click(); await page.waitForTimeout(1500); console.log("after Show More:", JSON.stringify(await page.evaluate(CONTROLS)).slice(0, 1600)); }
calls.length = 0;
const search = page.getByPlaceholder(/search/i).first();
await search.fill("QA DPO Spare Product No"); await search.press("Enter"); await page.waitForTimeout(5000);
console.log("search calls:", JSON.stringify(calls.slice(-4)));
await browser.close();
