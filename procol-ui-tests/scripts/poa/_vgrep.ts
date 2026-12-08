// read-only: print the vendor portal code around given words (how it reads its stored session)
import { chromium } from "@playwright/test";
const words = process.argv.slice(2);
const b = await chromium.launch(); const p = await (await b.newContext()).newPage();
await p.goto("https://quotes.ag-ri.in/login", { waitUntil: "domcontentloaded" }); await p.waitForTimeout(5000);
const srcs: string[] = await p.evaluate(() => [...document.scripts].map((s) => (s as HTMLScriptElement).src).filter(Boolean));
for (const s of srcs) { const t = await (await fetch(s)).text(); for (const w of words) { let i = -1, k = 0; while ((i = t.indexOf(w, i + 1)) >= 0 && k++ < 4) console.log(`[${w}] …${t.slice(Math.max(0, i - 220), i + 260).replace(/\s+/g, " ")}…\n`); } }
await b.close();
