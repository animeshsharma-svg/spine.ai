/**
 * Add a UAT company to the Home screen's saved places: signs in as the company's buyer (saved console session, no
 * OTP), reads its settings, feature gates and QA vendors, and saves the place (data/env-profiles.json). Read-only.
 *   npx tsx scripts/_env-add.ts <companyId>
 */
import "dotenv/config";
import { createSession, deleteSession } from "../src/session/store.js";
import { runEnvironmentStep } from "../src/session/environment.js";
const companyId = Number(process.argv[2]);
if (!companyId) throw new Error("give the company id");
const s = createSession(`add company ${companyId}`);
let failed = "";
try {
  await runEnvironmentStep(s, { url: "https://cpanel.ag-ri.in", companyId, signIn: "otp" }, (e: any) => {
    if (e.type === "error") failed = String(e.why ?? "");
    console.log(e.type, e.ok === false ? "✗" : "", e.line ?? e.why ?? "");
  });
} finally {
  deleteSession(s.id);
}
process.exit(failed ? 1 : 0);
