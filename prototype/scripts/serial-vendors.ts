/**
 * Serial bidding run (Blue Star Indirect 68835) — sign up the three QA vendors
 * the buyer invited from Vendor Management (QA SER V1/V2/V3,
 * qa_ser_v1..3@example.com), the way a new supplier would:
 *
 *   1. first sign-in by email (verify_otp creates the user)
 *   2. POST /v1/vendor_signup accepts the open invitation
 *   3. read back link / membership / invitation (SELECT), sign in again
 *
 *   npx tsx scripts/serial-vendors.ts            (all three)
 *   npx tsx scripts/serial-vendors.ts --only 2   (just V2)
 *
 * Same steps as ensureQaVendors (checks/matrixVendors.ts), which is fenced to
 * the two demo workspaces; this one is fenced to the three serial-run
 * addresses on Blue Star only.
 */
import { readVendorState, vendorClient } from "../src/checks/matrixVendors.js";

const COMPANY = 68835;
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const only = arg("only");
const ns = only ? [Number(only)] : [1, 2, 3];

for (const n of ns) {
  const email = `qa_ser_v${n}@example.com`;
  const name = `QA SER V${n}`;
  let st = await readVendorState(COMPANY, email, name);
  console.log(`${name}: before — link ${st.link}, invitation ${st.invitation}, user ${st.userId ? "exists" : "none"}`);
  const first = await vendorClient(COMPANY, email);
  if (!first.api) { console.log(`✗ ${name}: sign-in failed — ${first.error}`); continue; }
  console.log(`✓ ${name}: signed in${first.login?.otpSource ? ` (code from ${first.login.otpSource})` : ""}`);
  if (st.member !== "active") {
    const su = await first.api.attempt("POST", "/v1/vendor_signup", {
      body: { email, name, firm_name: name, city_id: 8, address: `QA test address, Sector ${n}`, terms_and_policy_accepted: true },
    });
    console.log(`${su.ok ? "✓" : "✗"} ${name}: vendor_signup HTTP ${su.status} ${su.ok ? "" : `${su.errorCode ?? ""} ${su.errorMessage ?? ""}`}`);
  }
  await Promise.resolve(first.api.dispose?.()).catch(() => {});
  st = await readVendorState(COMPANY, email, name);
  console.log(`${name}: after — link ${st.link}, member ${st.member ?? "no"}, invitation ${st.invitation}, user ${st.userId ?? "none"}, home company ${st.homeCompanyId ?? "-"}`);
  const again = await vendorClient(COMPANY, email);
  console.log(`${again.api ? "✓" : "✗"} ${name}: second sign-in ${again.api ? "ok" : again.error}`);
  if (again.api) await Promise.resolve(again.api.dispose?.()).catch(() => {});
}
process.exit(0);
