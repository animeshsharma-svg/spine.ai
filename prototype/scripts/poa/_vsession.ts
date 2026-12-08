// Vendor portal (quotes.ag-ri.in) for one of OUR QA test vendors (qa_…@example.com only): sign the vendor in through
// spine's vendorClient (the same sign-in its API quotes use), read the vendor's profile, and write the session to a
// private scratch file (mode 600) that poa-do's --vendor mode puts into the portal's storage. Nothing secret is printed.
//   npx tsx scripts/poa/_vsession.ts <qa vendor email> <out file>
import "dotenv/config";
import { writeFileSync, chmodSync } from "node:fs";
import { config as loadEnv } from "dotenv";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import "../../src/executor.js";
import { vendorClient } from "../../src/checks/matrixVendors.js";
const [email, out] = process.argv.slice(2);
if (!/^qa_[a-z0-9_.-]+@example\.com$/i.test(email ?? "")) { console.log("REFUSED: only qa_…@example.com test vendors"); process.exit(1); }
const v: any = await vendorClient(43569, email);
if (!v.api || !v.login) { console.log("sign-in failed:", v.error); process.exit(1); }
const cfg = await v.api.raw("GET", "/v1/users/get_configurations");
const user = (cfg.data as any)?.config?.user ?? (cfg.data as any)?.user ?? null;
const keys = Object.keys(v.login);
writeFileSync(out, JSON.stringify({ session: v.login.accessToken, lightspeed: v.login.lightspeedToken ?? null, appVersion: v.login.appVersion ?? null, user, api: process.env.API_URL ?? "https://sec-api.ag-ri.in/api" }));
chmodSync(out, 0o600);
console.log("ok: session saved for", email, "| profile:", user ? `${user.first_name ?? user.name ?? "?"} (${user.company?.name ?? "?"})` : "none", "| get_configurations", cfg.status, "| top keys:", Object.keys((cfg.data as any) ?? {}).slice(0, 12).join(","), "| login fields:", keys.join(","));
process.exit(0);
