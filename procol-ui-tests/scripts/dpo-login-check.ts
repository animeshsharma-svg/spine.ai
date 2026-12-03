import { chromium } from "playwright";
import { loginAsCompany } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
const t0 = Date.now();
const urls: string[] = [];
page.on("framenavigated", (f) => { if (f === page.mainFrame()) urls.push(`${Math.round((Date.now() - t0) / 100) / 10}s ${new URL(f.url()).pathname}`); });
try { await loginAsCompany(page, 47053, 20030); console.log("loginAsCompany ok"); } catch (e) { console.log("loginAsCompany failed:", String((e as Error).message).slice(0, 200)); }
await page.waitForTimeout(15000);
console.log("navigations:", urls.join(" → "));
console.log("final:", new URL(page.url()).pathname, "| title:", await page.title());
console.log("body:", (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 300));
await browser.close();
