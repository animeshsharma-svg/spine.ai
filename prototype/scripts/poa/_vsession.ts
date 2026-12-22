// Vendor portal (quotes.ag-ri.in) for one of OUR QA test vendors (qa_…@example.com only): sign the vendor in through
// spine's vendorClient (the same sign-in its API quotes use), read the vendor's profile, and write the session to a
// private scratch file (mode 600) that poa-do's --vendor mode puts into the portal's storage. Nothing secret is printed.
//   npx tsx scripts/poa/_vsession.ts <qa vendor email> <out file>
import "dotenv/config";
import { writeFileSync, chmodSync } from "node:fs";
import { config as loadEnv } from "dotenv";
loadEnv({ path: new URL("../../../procol-ui-tests/.env", import.meta.url).pathname, override: false });
import "../../src/executor.js";
import { vendorClient } from "../../src/checks/matrixVendors.js";
const [email, out, buyerArg] = process.argv.slice(2);
// a real vendor only when agents/approved-vendors.json lists it for this buyer (19 Dec 2026, Aanya: real vendors every run)
let realFor = 0;
if (!/^qa_[a-z0-9_.-]+@example\.com$/i.test(email ?? "")) {
  const { readFileSync } = await import("node:fs");
  let list: any[] = [];
  try { list = JSON.parse(readFileSync(new URL("../../../agents/approved-vendors.json", import.meta.url), "utf8")).approved ?? []; } catch { /* none */ }
  const hit = list.find((a) => Number(a.buyer) === Number(buyerArg) && String(a.email).toLowerCase() === String(email).toLowerCase());
  if (!hit) { console.log("REFUSED: not a QA vendor and not listed for this buyer in agents/approved-vendors.json"); process.exit(1); }
  realFor = Number(hit.buyer);
}
const v: any = await vendorClient(realFor || 43569, email, undefined, { allowReal: !!realFor });
if (!v.api || !v.login) { console.log("sign-in failed:", v.error); process.exit(1); }
const cfg = await v.api.raw("GET", "/v1/users/get_configurations");
const user = (cfg.data as any)?.config?.user ?? (cfg.data as any)?.user ?? null;
const keys = Object.keys(v.login);
writeFileSync(out, JSON.stringify({ session: v.login.accessToken, lightspeed: v.login.lightspeedToken ?? null, appVersion: v.login.appVersion ?? null, user, api: process.env.API_URL ?? "https://sec-api.ag-ri.in/api" }));
chmodSync(out, 0o600);
console.log("ok: session saved for", email, "| profile:", user ? `${user.first_name ?? user.name ?? "?"} (${user.company?.name ?? "?"})` : "none", "| get_configurations", cfg.status, "| top keys:", Object.keys((cfg.data as any) ?? {}).slice(0, 12).join(","), "| login fields:", keys.join(","));
process.exit(0);
