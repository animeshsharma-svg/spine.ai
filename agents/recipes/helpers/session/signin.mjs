// SIGN A BUYER IN WITHOUT SMS (verify-only): Procol's verify_otp with the company's UAT code — no generate_otp, so no SMS
// is sent. Phone + code come from an env file (PHONE_PREFIX, PHONE, CODE); nothing secret is printed.
// Writes <W>/h-<who>.txt (curl header lines, chmod 600) and <W>/state-<who>.json (Playwright storage state for the
// buyer console), so call.sh and the browser tools can act as that person.
//   node signin.mjs <who> <env file>
// Most of the time use signin-db.mjs instead (it reads the phone + code from the read-only DB for you).
import { readFileSync, writeFileSync, chmodSync } from "node:fs";
import { join, resolve } from "node:path";
import { API, PT, W, readEnvFile } from "../_lib.mjs";

const [who, envFile] = process.argv.slice(2);
if (!who || !envFile) { console.log("usage: node signin.mjs <who> <env file with PHONE_PREFIX, PHONE, CODE>"); process.exit(1); }
const env = readEnvFile(resolve(envFile));
const phone = env.PHONE ?? env.OPC_PHONE, code = env.CODE ?? env.OPC_CODE, pre = env.PHONE_PREFIX ?? env.OPC_PHONE_PREFIX ?? "+91";
if (!phone || !code) { console.log("the env file needs PHONE and CODE"); process.exit(1); }
const cfg = readFileSync(join(PT, "src", "config.ts"), "utf8");
const KEY = cfg.match(/consoleKey:\s*"([^"]+)"/)[1], SECRET = cfg.match(/consoleSecret:\s*"([^"]+)"/)[1];
const APP_VERSION = process.env.APP_VERSION ?? "9.4.490", ORIGIN = process.env.BUYER_ORIGIN ?? "https://cpanel.ag-ri.in";
const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const rid = (n) => [...Array(n)].map(() => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
const light = b64(JSON.stringify({ "device-type": "web-console", uuid: rid(10) }));
const r = await fetch(`${API}/v1/verify_otp`, {
  method: "POST",
  headers: { "access-token": b64(`${KEY}:${SECRET}`), "lightspeed-token": light, "app-version": APP_VERSION, "Content-Type": "application/json" },
  body: JSON.stringify({ phone, phone_prefix: pre, otp: code, push_token: null, device_id: rid(32),
    device_info: { browser: "Chrome", os: "OS X 10.15.7 64-bit", browser_version: "149.0.0.0", resolution: "1440x900" } }),
});
const txt = await r.text();
if (!r.ok) { let m = txt.slice(0, 200); try { const j = JSON.parse(txt); m = `${j.error?.code ?? "-"} | ${j.error?.message ?? "-"}`; } catch {} console.log(`verify_otp HTTP ${r.status} | ${m}`); process.exit(2); }
const raw = JSON.parse(txt);
const access = b64(`${KEY}:${SECRET}:${raw.access_token}`);
const H = { "access-token": access, "lightspeed-token": light, "app-version": APP_VERSION, "Content-Type": "application/json" };
const d = await fetch(`${API}/v1/dashboard_configuration`, { headers: H });
const dj = await d.json().catch(() => ({}));
const user = dj?.config?.user ?? dj?.user ?? raw.user;
const hf = join(W, `h-${who}.txt`);
writeFileSync(hf, Object.entries(H).map(([k, v]) => `${k}: ${v}`).join("\n") + "\n", { mode: 0o600 }); chmodSync(hf, 0o600);
const state = { cookies: [], origins: [{ origin: ORIGIN, localStorage: [
  { name: "procol_access_token", value: JSON.stringify(access) },
  { name: "procol_user_profile", value: JSON.stringify(user) },
  { name: "procol_login_validity", value: JSON.stringify(Math.floor(Date.now() / 1000)) },
  { name: "procol_app_version", value: JSON.stringify(APP_VERSION) },
  { name: "procol_current_selected_api", value: API },
] }] };
const sf = join(W, `state-${who}.json`);
writeFileSync(sf, JSON.stringify(state), { mode: 0o600 }); chmodSync(sf, 0o600);
console.log(`signed in: user ${user?.id ?? "?"} (${user?.first_name ?? ""} ${user?.last_name ?? ""}) on ${user?.company?.name ?? "?"} (${user?.company?.id ?? user?.company_id ?? "?"}); dashboard_configuration HTTP ${d.status}; wrote h-${who}.txt + state-${who}.json`);
