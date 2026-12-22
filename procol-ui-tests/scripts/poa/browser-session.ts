// Make the Playwright MCP browser start signed in to a company's buyer console (cpanel), WITHOUT typing any code:
// reuses the named user's live console session from the read-only DB (same as consoleSession.ts) and writes a Playwright
// storage-state file with the four localStorage keys the console reads. The file holds a session token → it is written
// to procol-ui-tests/.auth/ (git-ignored) and never printed.
//   npx tsx scripts/poa/browser-session.ts <company id> <user id> [out file]
// default out: .auth/browser-session.json  (the path .mcp.json gives the "browser" server)
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { request as pwRequest } from "@playwright/test";
import { resolveCompanyLogin } from "../../src/db/multiClient.js";
import { CONFIG } from "../../src/config.js";

const [companyArg, userArg, outArg] = process.argv.slice(2);
const companyId = Number(companyArg), auto = userArg === "auto", userId = auto ? 0 : Number(userArg);
if (!companyId || (!userId && !auto)) { console.log("usage: browser-session.ts <company id> <user id | auto> [out]"); process.exit(1); }
const out = resolve(outArg ?? ".auth/browser-session.json");
// "auto" = the company's own automation buyer (the user spine's runs sign in as), whoever that is
const login = await resolveCompanyLogin(companyId, auto ? undefined : userId);
if (!login || (!auto && login.userId !== userId)) { console.log(`user ${userId} has no live console session on company ${companyId} — ask Animesh to sign in once`); process.exit(1); }
const device = Buffer.from(JSON.stringify({ "device-type": "web-console", uuid: Math.random().toString(36).slice(2, 12) })).toString("base64");
const api = await pwRequest.newContext({ baseURL: CONFIG.apiUrl.replace(/\/$/, "") + "/", extraHTTPHeaders: { "access-token": login.accessToken, "lightspeed-token": device, "app-version": String(login.appVersion ?? "") } });
const res = await api.get("v1/dashboard_configuration");
if (!res.ok()) { console.log(`dashboard_configuration answered ${res.status()} — the session is not usable`); process.exit(1); }
const cfg: any = await res.json(); await api.dispose();
const user = cfg?.config?.user ?? cfg?.user;
if (!user) { console.log("no user profile in dashboard_configuration"); process.exit(1); }
const origin = (CONFIG.appUrl || "https://cpanel.ag-ri.in").replace(/\/$/, "");
const state = {
  cookies: [],
  origins: [{
    origin,
    localStorage: [
      { name: "procol_access_token", value: JSON.stringify(login.accessToken) },
      { name: "procol_user_profile", value: JSON.stringify(user) },
      { name: "procol_login_validity", value: JSON.stringify(Math.floor(Date.now() / 1000)) },
      { name: "procol_app_version", value: JSON.stringify(login.appVersion) },
      { name: "procol_current_selected_api", value: CONFIG.apiUrl },
    ],
  }],
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(state), { mode: 0o600 });
console.log(`browser session written for ${user.first_name ?? "?"} ${user.last_name ?? ""} on ${user.company?.name ?? companyId} → ${out} (origin ${origin}); restart the "browser" MCP server (/mcp) to load it`);
process.exit(0);
