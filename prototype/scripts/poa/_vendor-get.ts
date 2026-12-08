// What does a QA vendor itself receive? Signs the QA vendor in (qa_…@example.com only — vendorClient refuses others),
// GETs each path and reports where `carried_total` / `contract_total` (amendment totals that include OTHER vendors'
// PO prices) appear in the answer. Read-only.
//   npx tsx scripts/poa/_vendor-get.ts <buyer company id> <vendor email> <path> [<path> …]
import "dotenv/config";
import { vendorClient } from "../../src/checks/matrixVendors.js";

const [companyArg, email, ...paths] = process.argv.slice(2);
const v = await vendorClient(Number(companyArg), email);
if (!v.api) { console.log("vendor sign-in failed:", v.error); process.exit(1); }
const KEYS = /^(carried_total|contract_total)$/;
function walk(o: any, at: string, hits: string[]) {
  if (o && typeof o === "object") {
    for (const [k, val] of Object.entries(o)) {
      const p = `${at}.${k}`;
      if (KEYS.test(k)) hits.push(`${p} = ${JSON.stringify(val)}`);
      walk(val, p, hits);
    }
  }
}
for (const path of paths) {
  const r = await v.api.raw("GET", path);
  const hits: string[] = [];
  walk(r.data, "$", hits);
  const text = JSON.stringify(r.data ?? "");
  console.log(`${path} → ${r.status}${r.ok ? "" : ` ${r.code ?? ""} ${r.message ?? ""}`} | ${text.length} chars | totals found: ${hits.length}`);
  for (const h of hits.slice(0, 12)) console.log("   ", h);
  if (!r.ok) console.log("   ", text.slice(0, 300));
}
process.exit(0);
