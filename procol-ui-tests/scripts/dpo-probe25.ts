// descriptionValue on a product page, evaluated the way the runner does (a string IIFE, no tsx __name trap) — 4 Dec 2026.
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/product/RGRjcGNrZA==?tab=order_info", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(9000);
const CODE = `((lab) => {
    const nz = (x) => x.replace(/\\s+/g, " ").trim();
    const low = (x) => nz(x).toLowerCase().replace(/[:：]$/, "");
    const els = Array.from(document.querySelectorAll("body *")).filter((e) => e.getClientRects().length && e.children.length <= 1 && low(e.textContent || "") === low(lab));
    if (!els.length) return null;
    for (const e of els) {
      let box = e;
      for (let up = 0; up < 4 && box; up++, box = box.parentElement) {
        const txt = nz(box.innerText || box.textContent || "");
        if (txt.length > 300) break;
        const at = txt.toLowerCase().indexOf(low(lab));
        if (at < 0) continue;
        const rest = nz(txt.slice(at + low(lab).length).replace(/^[\\s:：]+/, ""));
        if (rest) return rest.split(/\\n/)[0].slice(0, 120);
        const next = box.nextElementSibling;
        if (next && next.getClientRects().length) { const v = nz(next.innerText || next.textContent || ""); if (v.length <= 120 && !/^[A-Z][\\w/ ]{2,40}:?$/.test(v)) return v; }
        if (up >= 1) return "";
      }
    }
    return "";
  })("Allowed for Direct PO")`;
console.log("Bearing page reads:", JSON.stringify(await page.evaluate(CODE)));
console.log("tabs:", JSON.stringify(await page.evaluate(`Array.from(document.querySelectorAll("[role=tab]")).map(e => e.innerText.trim())`)));
console.log("status words:", JSON.stringify(await page.evaluate(`document.body.innerText.replace(/\\s+/g," ").slice(0,400)`)));
await browser.close();
