// PO amendment testing: three QA vendors on M3M NOIDA (43569) — approved by the tester 30 Nov 2026 (A, B, C = V1, V2, V3)
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
import { ensureQaVendors } from "../../src/checks/matrixVendors.js";
const c: any = await openClientContext(43569);
const r = await ensureQaVendors(43569, 3, { buyerApi: c.ctx.buyerApi, onLine: (l) => console.log(l) });
console.log(JSON.stringify(r.vendors.map((v) => ({ n: v.n, name: v.name, email: v.email, vendorCompanyId: v.vendorCompanyId, uuid: v.vendorCompanyUuid, loginOk: v.loginOk })), null, 1), "created", r.created);
await c.dispose();
process.exit(0);
