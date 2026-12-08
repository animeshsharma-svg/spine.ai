// spine control: "Update PO Status" (what the support console's Admin Controls → Update PO Status does, and what the
// client's SAP sends back when it accepts a PO): POST /orders/update_po_status {agribid_id: <sourcing order id>,
// status: "success", po_number}. Until it runs, an M3M-style ERP company's PO stays purchase_order_status = declined (3)
// and the PO amendment flow is not valid (tester's fixed rule, 1 Dec 2026).
//
//   npx tsx scripts/poa/po-confirm.ts <company id> <order id | sourcing order id> […] [--po-number <n>] [--allow-existing]
//
// Safety (the backend finds the order by its 6-character sourcing order id ACROSS ALL COMPANIES — bug PB-55):
//   - the order must belong to <company id>;
//   - its sourcing order id must belong to exactly one order in the whole database;
//   - the order must be one we made (id above the run's baseline) unless --allow-existing is given (tester's approval);
//   - it reads the order back and says whether it is now generated.
// The PO number written is the sourcing order id unless --po-number is given (the tester's instruction: "enter the
// sourcing order in the invoice number and po number").
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
// the read-only UAT database the QA tools use (procol-ui-tests/.env DATABASE_URL), opened in a read-only transaction
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";

const args = process.argv.slice(2);
const flag = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const poNumberArg = flag("--po-number");
const allowExisting = args.includes("--allow-existing");
const [companyArg, ...refs] = args.filter((a) => a !== "--allow-existing");
const companyId = Number(companyArg);
const BASELINE: Record<number, number> = { 43569: 24513 }; // SET-002: orders at or below are not ours (M3M NOIDA, 30 Nov 2026)

const url = process.env.DATABASE_URL;
if (!url) { console.log("no read-only database URL in the environment"); process.exit(1); }
const db = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on", connectionTimeoutMillis: 10_000 });
await db.connect();

async function resolve(ref: string) {
  // an order id (24525) or a sourcing order id (A5E35C)
  const r = await db.query(
    `select o.id, o.buyer_company_id, o.invoice_no, o.purchase_order_status, o.po_number from orders o where ${/^\d+$/.test(ref) ? "o.id = $1::int" : "o.invoice_no = $1 and o.buyer_company_id = $2"}`,
    /^\d+$/.test(ref) ? [ref] : [ref, companyId],
  );
  return r.rows[0];
}

const c: any = await openClientContext(companyId);
const api = c.ctx.buyerApi;
let failed = 0;
for (const ref of refs) {
  const o = await resolve(ref);
  if (!o) { console.log(`${ref}: order not found (give the order id)`); failed++; continue; }
  if (Number(o.buyer_company_id) !== companyId) { console.log(`${ref}: order ${o.id} belongs to company ${o.buyer_company_id}, not ${companyId} — refused`); failed++; continue; }
  if (!allowExisting && !(Number(o.id) > (BASELINE[companyId] ?? Infinity))) { console.log(`${ref}: order ${o.id} is not one we made (baseline ${BASELINE[companyId]}) — refused without --allow-existing`); failed++; continue; }
  const dup = await db.query(`select count(*)::int n from orders where invoice_no = $1`, [o.invoice_no]);
  if (dup.rows[0].n !== 1) { console.log(`${ref}: sourcing order id ${o.invoice_no} is on ${dup.rows[0].n} orders across companies — refused (the backend would pick the last one)`); failed++; continue; }
  if (Number(o.purchase_order_status) === 2) { console.log(`${ref}: order ${o.id} (${o.invoice_no}) is already generated, PO number ${o.po_number}`); continue; }
  const poNumber = poNumberArg ?? o.invoice_no;
  const r = await api.raw("POST", "/orders/update_po_status", { body: { agribid_id: o.invoice_no, status: "success", po_number: poNumber, contents: { source: "QA POA-TI: spine confirmed the PO (Update PO Status)" } } });
  const after = (await db.query(`select purchase_order_status, po_number from orders where id = $1`, [o.id])).rows[0];
  const ok = r.ok && Number(after?.purchase_order_status) === 2;
  if (!ok) failed++;
  console.log(`${ref}: order ${o.id}, sourcing order ${o.invoice_no} → ${r.ok ? "accepted" : `HTTP ${r.status} ${r.message ?? ""}`}; now PO status ${after?.purchase_order_status} (2 = generated), PO number ${after?.po_number}`);
}
await c.dispose(); await db.end();
process.exit(failed ? 1 : 0);
