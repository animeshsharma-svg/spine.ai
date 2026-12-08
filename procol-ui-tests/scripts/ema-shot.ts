// Screenshot of a Procol page as the DLF test user (headless, own browser; never the tester's Gmail pane).
//   npx tsx scripts/ema-shot.ts --file EMA-APR-009-4 --path /project/<eg>/proposal/<p> [--wait 6000] [--full]
import { mkdirSync } from "node:fs";
import { openBrowser, settle, WEB } from "./aw-lib";
const arg = (k: string, d?: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const file = arg("--file")!, path = arg("--path")!, wait = Number(arg("--wait", "6000"));
const DIR = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals/shots"; mkdirSync(DIR, { recursive: true });
const { browser, page } = await openBrowser({ viewport: { width: 1440, height: 900 } });
await page.goto(WEB + path, { waitUntil: "domcontentloaded", timeout: 120_000 }); await settle(page, wait);
const out = `${DIR}/${file.replace(/[^\w.-]+/g, "_")}.png`;
await page.screenshot({ path: out, fullPage: process.argv.includes("--full") });
const text = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").trim();
console.log("saved", out, "\npage text:", text.slice(0, 700));
await browser.close();
