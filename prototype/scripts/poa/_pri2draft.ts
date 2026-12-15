// XTR (fix 025f014cbf): the PR screen's "Add to Draft Project" onto OUR amendment draft — expect refusal 1172.
//   npx tsx scripts/poa/_pri2draft.ts <draft event group uuid> <pr item id> <qty>
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId as enc } from "../../src/checks/biddingMatrix.js";
const [draft, itemArg, qtyArg] = process.argv.slice(2);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const r = (await db.query(`select i.id, i.product_id, pr.data->>'prNo' prno, (select pq.id from product_qualities pq where pq.product_id=i.product_id and pq.status=1 order by pq.id desc limit 1) pq from purchase_request_items i join purchase_requests pr on pr.id=i.purchase_request_id where i.id=$1`, [Number(itemArg)])).rows[0];
if (!r || !/^SVC-DUMMY-/.test(r.prno)) { console.log("REFUSED: SVC-DUMMY test PR lines only"); process.exit(1); }
const c: any = await openClientContext(43569);
const body = { line_items: [{ status: "active", uuid: enc(r.id), quantity: Number(qtyArg), product_uuid: enc(r.product_id), product_quality_uuid: enc(r.pq), pr_line_item_uuid: enc(r.id) }] };
const res = await c.ctx.buyerApi.raw("POST", `/event_groups/${draft}/pri_to_draft_project`, { body });
console.log(JSON.stringify({ status: res.status, code: res.code, message: res.message, data: res.data }).slice(0, 600));
await db.end(); await c.dispose(); process.exit(0);
