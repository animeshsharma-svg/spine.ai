// Which headers / query does the console send on its API calls (names only; values of auth headers are hidden)
import { chromium } from "@playwright/test";
import { openConsoleAs } from "./consoleSession.js";
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
let shown = 0;
page.on("request", (r) => {
  if (!/sec-api\.ag-ri\.in/.test(r.url()) || shown > 3) return;
  shown++;
  const h = r.headers();
  console.log(r.method(), r.url().replace(/^https:\/\/sec-api\.ag-ri\.in\/api/, "").slice(0, 90));
  for (const [k, v] of Object.entries(h)) console.log("   ", k, /token|auth|cookie/i.test(k) ? "<hidden>" : String(v).slice(0, 80));
});
await openConsoleAs(page, 43569, 20454);
await page.goto("https://cpanel.ag-ri.in/home", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
const ls = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => /module|platform|company|workspace|mode/i.test(k)).map((k) => [k, (localStorage.getItem(k) || "").slice(0, 120)])));
console.log("localStorage (module/company keys):", JSON.stringify(ls));
await browser.close();
