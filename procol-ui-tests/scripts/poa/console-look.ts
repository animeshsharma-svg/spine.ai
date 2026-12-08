// Does the saved support-console session (.auth/console-state.json, console.ag-ri.in) still open? Read-only: opens a page, lists what it shows.
import { chromium } from "@playwright/test";
const [path, out] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await (await browser.newContext({ storageState: ".auth/console-state.json", viewport: { width: 1600, height: 1000 } })).newPage();
const calls: string[] = [];
page.on("response", (r) => { if (/ag-ri\.in\/api/.test(r.url()) && r.status() >= 300) calls.push(`${r.request().method()} ${r.status()} ${r.url().replace(/^https:\/\/[^/]+\/api/, "").slice(0, 100)}`); });
await page.goto(`https://console.ag-ri.in${path}`, { waitUntil: "domcontentloaded" });
await page.waitForLoadState("networkidle", { timeout: 25_000 }).catch(() => {});
await page.waitForTimeout(5000);
console.log("url:", page.url());
const texts = await page.locator("button:visible, a:visible, [role=button]:visible, h1:visible, h2:visible, h3:visible, h4:visible").evaluateAll((els) => [...new Set(els.map((e) => (e.textContent || "").trim()).filter((t) => t && t.length < 50))]);
console.log("on screen:", texts.slice(0, 60).join(" | "));
console.log("failed calls:", calls.slice(0, 8).join(" ; "));
await page.screenshot({ path: out });
await browser.close();
