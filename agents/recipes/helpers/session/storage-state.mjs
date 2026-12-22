// TURN HEADER FILES INTO A BROWSER SESSION: builds one Playwright storage-state file holding a buyer and/or a vendor
// session from <W>/h-<key>.txt (made by signin*.mjs / sandbox-signin.ts / vendor.ts), so browser_set_storage_state opens
// the screens already signed in. Nothing secret is printed.
//   node storage-state.mjs <buyerKey|-> <vendorKey|-> <out.json>
// Where: STATE_API (default PROCOL_API; for a sandbox set it to $SBX_API), BUYER_ORIGIN (default cpanel UAT),
// VENDOR_ORIGIN (default the vendor app on UAT) — for a preview build use SBX_BUYER_ORIGIN / SBX_VENDOR_ORIGIN.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { API, W, headers } from "../_lib.mjs";

const SBX = process.env.STATE_API ?? API;
const BUYER = process.env.BUYER_ORIGIN ?? "https://cpanel.ag-ri.in";
const VENDOR = process.env.VENDOR_ORIGIN ?? "https://quotes.ag-ri.in";
const [bk, vk, out] = process.argv.slice(2);
if (!out) { console.log("usage: node storage-state.mjs <buyerKey|-> <vendorKey|-> <out.json>"); process.exit(1); }
const now = JSON.stringify(Math.floor(Date.now() / 1000));
const origins = [];
if (bk && bk !== "-") {
  const h = headers(bk);
  const r = await fetch(`${SBX}/v1/dashboard_configuration`, { headers: h });
  const cfg = await r.json().catch(() => ({})); const user = cfg?.config?.user ?? cfg?.user;
  if (!user) { console.log("buyer profile missing", r.status); process.exit(1); }
  origins.push({ origin: BUYER, localStorage: [
    { name: "procol_access_token", value: JSON.stringify(h["access-token"]) },
    { name: "procol_user_profile", value: JSON.stringify(user) },
    { name: "procol_login_validity", value: now },
    { name: "procol_app_version", value: JSON.stringify(h["app-version"]) },
    { name: "procol_current_selected_api", value: SBX } ] });
}
if (vk && vk !== "-") {
  const h = headers(vk);
  const pf = join(W, `profile-${vk}.json`);
  let prof = existsSync(pf) ? JSON.parse(readFileSync(pf, "utf8")) : null;
  if (!prof) { const r = await fetch(`${SBX}/v1/users/get_configurations`, { headers: h }); const j = await r.json().catch(() => ({})); prof = j?.config?.user ?? j?.user ?? {}; }
  origins.push({ origin: VENDOR, localStorage: [
    { name: "procol_web_token", value: JSON.stringify(h["access-token"]) },
    { name: "procol_access_token", value: h["access-token"] },
    { name: "procol_web_user_profile", value: JSON.stringify(prof) },
    { name: "procol_login_validity", value: now },
    { name: "procol_current_selected_api", value: SBX } ] });
}
writeFileSync(out, JSON.stringify({ cookies: [], origins }), { mode: 0o600 });
console.log("storage state written:", out.split("/").pop(), "origins", origins.length);
