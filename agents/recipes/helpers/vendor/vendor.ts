// SIGN A QA VENDOR UP AND IN: first sign-in (creates the user) → vendor_signup (accepts the company's invitation) →
// second sign-in → writes <W>/h-<key>.txt (curl headers) + <W>/state-<key>.json (vendor app storage). Nothing secret
// printed. ONLY test vendors: email qa_…@example.com and a name starting "QA ".
//   TENANT=<buyer company id> tsx vendor.ts <key> <email> "<QA name>"      (SKIP_SIGNUP=1 when already signed up)
// Run with the prototype's tsx (prototype/node_modules/.bin/tsx). CITY_ID sets the vendor's city (default 8).
import { writeFileSync, chmodSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { ROOT, W } from "../_lib.mjs";

const [key, email, name] = process.argv.slice(2);
const TENANT = Number(process.env.TENANT);
if (!TENANT) { console.log("set TENANT=<the buyer company id that invited the vendor>"); process.exit(1); }
if (!/^qa_[a-z0-9_.-]+@example\.com$/i.test(email ?? "") || !/^QA /.test(name ?? "") || !key) { console.log('REFUSED: usage tsx vendor.ts <key> qa_…@example.com "QA …"'); process.exit(1); }
const loadEnv = createRequire(join(ROOT, "prototype", "package.json"))("dotenv").config;
for (const f of [join(ROOT, "procol-ui-tests", ".env"), join(ROOT, "..", "procol", "procol-ui-tests", ".env")]) if (existsSync(f)) { loadEnv({ path: f, override: false }); break; }
await import(pathToFileURL(join(ROOT, "prototype", "src", "executor.ts")).href);
const { vendorClient } = await import(pathToFileURL(join(ROOT, "prototype", "src", "checks", "matrixVendors.ts")).href);
const first: any = await vendorClient(TENANT, email);
if (!first.api) { console.log("first sign-in failed:", first.error); process.exit(2); }
if (process.env.SKIP_SIGNUP !== "1") {
  const su = await first.api.attempt("POST", "/v1/vendor_signup", { body: { email, name, firm_name: `${name} Home`, city_id: Number(process.env.CITY_ID ?? 8), address: `${name} Street`, terms_and_policy_accepted: true } });
  console.log("vendor_signup", su.ok ? `HTTP ${su.status}` : `HTTP ${su.status} ${su.errorCode ?? ""} ${su.errorMessage ?? ""}`.trim());
}
await Promise.resolve(first.api.dispose?.()).catch(() => {});
const v: any = await vendorClient(TENANT, email);
if (!v.api) { console.log("second sign-in failed:", v.error); process.exit(3); }
const cfg = await v.api.raw("GET", "/v1/users/get_configurations");
const user = (cfg.data as any)?.config?.user ?? (cfg.data as any)?.user ?? null;
const H = { "access-token": v.login.accessToken, "lightspeed-token": v.login.lightspeedToken, "app-version": v.login.appVersion, "Content-Type": "application/json" };
const hf = join(W, `h-${key}.txt`); writeFileSync(hf, Object.entries(H).map(([k, x]) => `${k}: ${x}`).join("\n") + "\n", { mode: 0o600 }); chmodSync(hf, 0o600);
writeFileSync(join(W, `profile-${key}.json`), JSON.stringify(user ?? {}), { mode: 0o600 });
const st = { cookies: [], origins: [{ origin: process.env.VENDOR_ORIGIN ?? "https://quotes.ag-ri.in", localStorage: [
  { name: "procol_web_token", value: JSON.stringify(String(v.login.accessToken)) },
  { name: "procol_access_token", value: String(v.login.accessToken) },
  { name: "procol_web_user_profile", value: JSON.stringify(user ?? {}) },
  { name: "procol_login_validity", value: JSON.stringify(Math.floor(Date.now() / 1000)) },
] }] };
const sf = join(W, `state-${key}.json`); writeFileSync(sf, JSON.stringify(st), { mode: 0o600 }); chmodSync(sf, 0o600);
console.log(`signed in as ${user?.first_name ?? "?"} of ${user?.company?.name ?? "?"} (user ${user?.id ?? "?"}); wrote h-${key}.txt + state-${key}.json`);
await Promise.resolve(v.api.dispose?.()).catch(() => {});
process.exit(0);
