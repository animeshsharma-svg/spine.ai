// PO amendment retest (M3M NOIDA): "Submit PO" on OUR PO page record (status field → 2), then approve the PO workflow's
// steps as the support login. Reads the record from the order's flexi link (read-only DB).
//   npx tsx scripts/poa/_po-submit.ts <order id>
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
const id = Number(process.argv[2]);
if (!(id > 24703)) { console.log("REFUSED: order not from this run"); process.exit(1); }
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const o = (await db.query(`select o.buyer_company_id b, o.meta_data->'flexi_details'->>'flexi_response_uuid' fr from orders o where o.id=$1`, [id])).rows[0];
if (!o || Number(o.b) !== 43569 || !o.fr) { console.log("REFUSED: no M3M PO page record"); process.exit(1); }
const c: any = await openClientContext(43569); const api = c.ctx.buyerApi;
// the PO number comes from the record itself; matching approvals is by the record's own uuid ONLY (10 Dec 2026: a
// substring match on an unparsed title approved another user's PO/2026/280 — never match loosely again)

const s = process.env.APPROVE_ONLY ? { ok: true, status: 0 } as any : await api.raw("PATCH", `/fx_responses/${o.fr}`, { body: { datasource_uuid: "ZFpEWk4=", responses: [{ field_uuid: "ZFFkRFpk", value: 2 }] } });
console.log(`${o.fr}: Submit PO → ${s.ok ? "OK" : `HTTP ${s.status} ${s.code ?? ""} ${s.message ?? ""}`}`);
await new Promise((r) => setTimeout(r, 6000));
for (let i = 0; i < 3; i++) {
  const pend = await api.raw("GET", `/approval_workflow/approval_requests/get_pending_approvals`);
  const t = ((pend.data as any)?.pending_tasks ?? []).find((x: any) => x.item_uuid === o.fr);
  if (!t) { console.log(`  approvals left for ${o.fr}: none`); break; }
  const r = await api.raw("POST", "/approval_workflow/approval_requests/resolve_approval", { body: { approver_uuid: t.uuid, resolution: "accepted", remarks: "QA POA-TI retest: PO approved (test data)", attachments: [] } });
  console.log(`  approve step ${i + 1}: ${r.ok ? "OK" : `HTTP ${r.status} ${r.code ?? ""} ${r.message ?? ""}`}`);
  await new Promise((r2) => setTimeout(r2, 6000));
}
await db.end(); await c.dispose(); process.exit(0);
