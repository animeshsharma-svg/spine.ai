// read-only: which storage keys / profile calls the vendor portal (quotes.ag-ri.in) code uses
import { chromium } from "@playwright/test";
const b = await chromium.launch(); const p = await (await b.newContext()).newPage();
await p.goto("https://quotes.ag-ri.in/login", { waitUntil: "domcontentloaded" }); await p.waitForTimeout(6000);
const srcs: string[] = await p.evaluate(() => [...document.scripts].map((s) => (s as HTMLScriptElement).src).filter(Boolean));
const keys = new Set<string>(); const apis = new Set<string>();
for (const s of srcs) { try { const t = await (await fetch(s)).text(); for (const m of t.matchAll(/["'`](procol_[a-z_]+|[a-z_]*access_token[a-z_]*|[a-z_]*user_profile[a-z_]*|[a-z_]*login_validity[a-z_]*)["'`]/g)) keys.add(m[1]); for (const m of t.matchAll(/["'`](\/v1\/[a-z_\/]*(?:profile|configuration|me|user)[a-z_\/]*)["'`]/g)) apis.add(m[1]); } catch {} }
console.log("scripts:", srcs.length); console.log("keys:", [...keys].join(", ")); console.log("profile apis:", [...apis].slice(0, 15).join(", "));
console.log("ls now:", JSON.stringify(await p.evaluate(() => Object.keys(localStorage))));
await b.close();
