// Staff (Procol-employee) console session for the config "staff route", WITHOUT typing anything.
//
// Reuses the NEWEST live Procol-employee console session (company = PROCOL_EMPLOYEE_COMPANY_ID, default 500 "Procol
// Traders") from the read-only DB — the account Animesh signs into https://console.ag-ri.in with himself — confirms it,
// and writes:
//   1. a Playwright storage-state for origin https://console.ag-ri.in, in SUPPORT mode for the given client company
//      (so the console opens already viewing that company), and
//   2. a private session file (mode 600) the config_switch tool reads to switch a hidden company setting as a Procol
//      employee (POST /custom_configuration/update_or_create?client_company_uuid=…).
// Hidden (in_visible) configs — like is_add_new_stage_allowed, custom_po_enabled, po_amendment_sourcing_enabled — can
// only be changed by a Procol-employee session (backend config_key_exists); a company super-admin is refused 1103.
// Nothing secret is printed: not the token, not the raw session.
//   npx tsx scripts/poa/_ssession.ts <client company id> <client company uuid> <storage-state out> <session-file out>
import "dotenv/config";
import { config as loadEnv } from "dotenv";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { writeFileSync, mkdirSync, chmodSync } from "node:fs";
import { dirname } from "node:path";
import { Pool } from "pg";
import { request as pwRequest } from "@playwright/test";
import { CONST, CONFIG } from "../../src/config.js";

const clientCompany = Number(process.argv[2]);
const clientUuid = process.argv[3];
const ssOut = process.argv[4];
const sessOut = process.argv[5];
if (!clientCompany || !clientUuid || !ssOut || !sessOut) {
  console.log("usage: _ssession.ts <client company id> <client company uuid> <storage-state out> <session-file out>");
  process.exit(1);
}

const employeeCompany = Number(process.env.PROCOL_EMPLOYEE_COMPANY_ID || 500);
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 2 });
const { rows } = await pool.query(
  `select u.id, u.first_name, u.last_name, s.access_token, s.app_version, s.created_at
     from sessions s join users u on u.id = s.user_id
    where u.company_id = $1 and s.status = 1 and s.access_token is not null and s.app_version like '9.4%' and u.status = 1
    order by s.created_at desc limit 1`,
  [employeeCompany],
);
const row = rows[0];
if (!row) {
  await pool.end();
  console.log(`NO_STAFF_SESSION: no live Procol-employee console session (company ${employeeCompany}) — Animesh must sign in to https://console.ag-ri.in once`);
  process.exit(2);
}
// base64("appKey:appSecret:<session access_token>") — the shape the console stores in procol_access_token.
const token = Buffer.from(`${CONST.consoleKey}:${CONST.consoleSecret}:${row.access_token}`).toString("base64");
const device = Buffer.from(JSON.stringify({ "device-type": "web-console", uuid: Math.random().toString(36).slice(2, 12) })).toString("base64");
const api = await pwRequest.newContext({
  baseURL: CONFIG.apiUrl.replace(/\/$/, "") + "/",
  extraHTTPHeaders: { "access-token": token, "lightspeed-token": device, "app-version": String(row.app_version ?? "") },
});
const res = await api.get("v1/dashboard_configuration");
if (!res.ok()) {
  await api.dispose();
  await pool.end();
  console.log(`session not usable (dashboard_configuration ${res.status()}) — Animesh must sign in to https://console.ag-ri.in again`);
  process.exit(2);
}
const cfg: any = await res.json();
await api.dispose();
await pool.end();
const user = cfg?.config?.user ?? cfg?.user;
if (!user) {
  console.log("no user profile in dashboard_configuration — session not usable");
  process.exit(2);
}
const isEmployee = user?.is_procol_employee === true || Number(user?.company?.id ?? user?.company_id) === employeeCompany;

const origin = "https://console.ag-ri.in";
const state = {
  cookies: [],
  origins: [{
    origin,
    localStorage: [
      { name: "procol_access_token", value: JSON.stringify(token) },
      { name: "procol_user_profile", value: JSON.stringify(user) },
      { name: "procol_login_validity", value: JSON.stringify(Math.floor(Date.now() / 1000)) },
      { name: "procol_app_version", value: JSON.stringify(row.app_version) },
      { name: "procol_current_selected_api", value: CONFIG.apiUrl },
      { name: "procol_support_dashboard_company", value: JSON.stringify(clientUuid) },
    ],
  }],
};
mkdirSync(dirname(ssOut), { recursive: true });
writeFileSync(ssOut, JSON.stringify(state), { mode: 0o600 });
chmodSync(ssOut, 0o600);
// the private session file config_switch reads (token never printed, only written to a 600 file)
mkdirSync(dirname(sessOut), { recursive: true });
writeFileSync(sessOut, JSON.stringify({ token, appVersion: row.app_version, employeeUserId: row.id, api: CONFIG.apiUrl, at: Math.floor(Date.now() / 1000) }), { mode: 0o600 });
chmodSync(sessOut, 0o600);
console.log(`staff session written for ${user.first_name ?? "?"} ${user.last_name ?? ""} (Procol employee: ${isEmployee ? "yes" : "NO — cannot change hidden configs"}) viewing company ${clientCompany} → origin ${origin}; storage-state ${ssOut}, session file ${sessOut}`);
if (!isEmployee) process.exit(3);
process.exit(0);
