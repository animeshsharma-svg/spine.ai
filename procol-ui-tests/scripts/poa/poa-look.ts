// PO amendment testing (M3M NOIDA): open a console page as the support login from its live session and photograph
// it — read-only: it only opens pages and lists what is on them, it never clicks an action.
//   npx tsx scripts/poa/poa-look.ts <path or url> <out.png> [--full] [--wait ms]
import { chromium } from "@playwright/test";
import { openConsoleAs } from "./consoleSession.js";
const [target, out, ...rest] = process.argv.slice(2);
const flag = (n: string) => { const i = rest.indexOf(n); return i >= 0 ? rest[i + 1] : undefined; };
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
const calls: string[] = [];
page.on("response", (r) => { const u = r.url(); if (/sec-api\.ag-ri\.in/.test(u)) calls.push(`${r.request().method()} ${r.status()} ${u.replace(/^https:\/\/sec-api\.ag-ri\.in\/api/, "").slice(0, 150)}`); });
const who = await openConsoleAs(page, 43569, 20454);
console.log("session of user", who.userId, "| profile", who.profileName, "| company picked:", who.company);
const url = target.startsWith("http") ? target : `https://cpanel.ag-ri.in${target}`;
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForLoadState("networkidle", { timeout: 25_000 }).catch(() => {});
await page.waitForTimeout(Number(flag("--wait") ?? 5000));
for (const t of [/not now/i, /got it/i]) { const b = page.getByRole("button", { name: t }).first(); if (await b.isVisible().catch(() => false)) await b.click().catch(() => {}); }
await page.screenshot({ path: out, fullPage: rest.includes("--full") });
const texts = await page.locator("button:visible, [role=button]:visible, a:visible, [role=tab]:visible").evaluateAll((els) => [...new Set(els.map((e) => (e.textContent || "").trim()).filter((t) => t && t.length < 40))]);
console.log("url:", page.url());
console.log("buttons/links:", texts.slice(0, 90).join(" | "));
console.log("API calls (non-200):\n" + calls.filter((c) => !/ 20\d /.test(c)).slice(0, 15).join("\n"));
console.log("API calls 2xx:", calls.filter((c) => / 20\d /.test(c)).length);
await browser.close();
