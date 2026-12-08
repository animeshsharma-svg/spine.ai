// RUP-001 read-only check: Vendor A's quotes on one of OUR rounds and the lines each holds.
//   npx tsx scripts/poa/_rup1check.ts <round id>
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
const round = Number(process.argv[2]);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const tr = (await db.query(`select id, company_id, event_group_id, status, bid_end_time from trade_requests where id=$1`, [round])).rows[0];
if (!tr || Number(tr.company_id) !== 43569 || !(Number(tr.event_group_id) > 102296)) { console.log("refused: not our round"); process.exit(1); }
const cols = (await db.query(`select column_name from information_schema.columns where table_name='bid_trade_products' order by ordinal_position`)).rows.map((r: any) => r.column_name);
console.log("btp cols:", cols.join(","));
const bids = (await db.query(`select b.id, b.status, b.company_id, c.name co, b.bid_product_ids, b.created_at, b.updated_at from bids b join bid_trades bt on bt.bid_id=b.id join companies c on c.id=b.company_id where bt.trade_request_id=$1 order by b.id`, [round])).rows;
for (const b of bids) {
  console.log(`bid ${b.id} ${b.co} status=${b.status} created=${b.created_at?.toISOString?.()} updated=${b.updated_at?.toISOString?.()} lines=${(b.bid_product_ids ?? []).length}`);
  const ids = b.bid_product_ids ?? [];
  if (!ids.length) continue;
  const pick = ["id", "trade_product_id", "price", "quantity", "participant_quantity", "status", "is_carried", "carried", "sourcing_amendment_carried", "data", "inline_data"].filter(c => cols.includes(c));
  const rows = (await db.query(`select ${pick.map(c => "btp." + c).join(",")}, p.name from bid_trade_products btp join trade_products tp on tp.id=btp.trade_product_id join products p on p.id=tp.product_id where btp.id = any($1::int[]) order by btp.trade_product_id`, [ids])).rows;
  for (const r of rows) console.log("   ", JSON.stringify(r).slice(0, 400));
}
await db.end();
