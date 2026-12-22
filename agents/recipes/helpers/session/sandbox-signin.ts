// SIGN A PERSON IN ON A SANDBOX / PREVIEW BUILD (rfx-qa and friends), NO SMS: verify_otp only, with the sandbox code from
// local.env (SBX_OTP) and the sandbox API from local.env (SBX_API). The phone (buyer) or email (vendor) is read from the
// read-only UAT DB. Writes <W>/h-<key>.txt (chmod 600) + <W>/profile-<key>.json. Prints no secret.
//   tsx sandbox-signin.ts <key> buyer <user id>
//   tsx sandbox-signin.ts <key> vendor <user id>          (BY=phone to sign a vendor in by phone; ACCEPT_TERMS=1 first time)
// Then storage-state.mjs turns the header files into a browser session for the preview screens.
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PT, W } from "../_lib.mjs";

const BASE = process.env.SBX_API;
const OTP = process.env[process.env.OTP_VAR ?? "SBX_OTP"];
if (!BASE || !OTP) { console.log("set SBX_API and SBX_OTP in agents/recipes/helpers/local.env"); process.exit(1); }
const T = (f: string) => import(pathToFileURL(join(PT, "src", f)).href);
const { CONST, CONFIG } = await T("config.ts");
const { buildAccessToken, buildBootstrapToken, buildLightspeedToken } = await T("auth/token.ts");
const { query } = await T("db/pool.ts");
const [key, role, uid] = process.argv.slice(2);
if (!key || !/^(buyer|vendor)$/.test(role ?? "") || !uid) { console.log("usage: tsx sandbox-signin.ts <key> buyer|vendor <user id>"); process.exit(1); }
const [u] = await query(`select phone, email, first_name, last_name from users where id = $1`, [Number(uid)]);
if (!u) { console.log("no such user"); process.exit(1); }
const id = CONFIG.identities[role === "vendor" ? "vendor" : "buyer"];
const phone = String(u.phone ?? "").split("/").pop();
const idBody = role === "vendor" && process.env.BY !== "phone" ? { email: u.email } : { phone, phone_prefix: CONST.phonePrefix };
const lightspeed = buildLightspeedToken();
const H = { "access-token": buildBootstrapToken(id.appKey, id.appSecret), "lightspeed-token": lightspeed, "app-version": id.appVersion, "Content-Type": "application/json" };
const extra = process.env.ACCEPT_TERMS ? { terms_and_policy_accepted: true } : {};
const r = await fetch(`${BASE.replace(/\/$/, "")}/v1/verify_otp`, { method: "POST", headers: H, body: JSON.stringify({ ...idBody, otp: OTP, ...extra, push_token: null, device_info: { browser: "Chrome", os: "OS X", browser_version: "149.0.0.0", resolution: "1440x900" } }) });
const text = await r.text();
if (r.status > 204) { console.log(`verify_otp ${r.status}: ${text.slice(0, 300).replace(/[0-9]{6,}/g, "[num]")}`); process.exit(1); }
const raw = JSON.parse(text);
const tok = buildAccessToken(id.appKey, id.appSecret, raw.access_token);
writeFileSync(join(W, `h-${key}.txt`), `access-token: ${tok}\nlightspeed-token: ${lightspeed}\napp-version: ${id.appVersion}\nContent-Type: application/json\n`, { mode: 0o600 });
const us = raw.user ?? {};
writeFileSync(join(W, `profile-${key}.json`), JSON.stringify(us), { mode: 0o600 });
console.log(`[sandbox] ${key} (${role}) signed in: ${u.first_name} ${u.last_name} · company ${us.company?.name ?? us.company_name ?? "?"} (${us.company?.id ?? us.company_id ?? "?"})`);
process.exit(0);
