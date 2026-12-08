// read-only probe of the vendor portal with a saved QA vendor session: which API host it calls and what answers 401/404
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const vs = JSON.parse(readFileSync(process.argv[2], "utf8"));
// the portal build wraps sessions as base64("undefined:undefined:<session token>") — same session, the portal's own wrapping
vs.raw = Buffer.from(vs.session, "base64").toString().split(":").slice(2).join(":"); vs.mode = process.env.MODE ?? "raw";
vs.portalToken = Buffer.from("undefined:undefined:" + Buffer.from(vs.session, "base64").toString().split(":").slice(2).join(":")).toString("base64");
const b = await chromium.launch(); const ctx = await b.newContext(); const p = await ctx.newPage();
const bad: string[] = []; const order: string[] = []; const hosts = new Set<string>();
p.on("request", (rq) => { if (/get_configurations/.test(rq.url())) { const h = rq.headers(); console.log("portal sends:", JSON.stringify({ tokenSame: h["access-token"] === vs.portalToken, tokenLen: (h["access-token"] ?? "").length, appVersion: h["app-version"], headerNames: Object.keys(h).filter((k) => !/^(accept|user-agent|referer|sec-|origin)/.test(k)), lightspeedSame: Object.values(h).includes(vs.lightspeed) })); } });
p.on("response", (r) => { const u = new URL(r.url()); if (/api/.test(u.hostname) || /\/api\//.test(u.pathname)) hosts.add(u.hostname); if (/sec-api/.test(u.hostname)) order.push(`${r.request().method()} ${u.pathname.replace("/api", "").slice(0, 50)} ${r.status()}`); if (r.status() >= 400) bad.push(`${r.status()} ${r.request().method()} ${u.hostname}${u.pathname.slice(0, 80)}`); });
await p.addInitScript((d: any) => { if (!location.hostname.startsWith("quotes.")) return; if (d.lightspeed) { sessionStorage.setItem("undefined", d.lightspeed); } if (d.mode === "json") localStorage.setItem("procol_web_token", JSON.stringify(d.raw)); else localStorage.setItem("procol_web_token", d.raw); localStorage.removeItem("procol_access_token"); localStorage.setItem("procol_web_user_profile", JSON.stringify(d.user)); localStorage.setItem("procol_login_validity", JSON.stringify(Math.floor(Date.now() / 1000))); }, vs);
await p.goto(process.argv[3] ?? "https://quotes.ag-ri.in/", { waitUntil: "domcontentloaded" }); await p.waitForTimeout(12000);
console.log("storage after load:", await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, (localStorage.getItem(k) ?? "").length])))), "| session:", await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(sessionStorage).map((k) => [k, (sessionStorage.getItem(k) ?? "").length])))));
console.log("calls:", order.join(" > "));
console.log("selected api:", await p.evaluate(() => localStorage.getItem("procol_current_selected_api")));
console.log("api hosts:", [...hosts].join(", "));
console.log("failures:", [...new Set(bad)].slice(0, 10).join(" | "));
console.log("url now:", p.url()); await p.screenshot({ path: "/Users/animesh/Desktop/procol-rca-wt/prototype/data/evidence/poa-ti/work/vprobe.png" }); console.log("text:", (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 300));
await b.close();
