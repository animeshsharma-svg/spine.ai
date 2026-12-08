// RUP-001 read-only: every bid line any company holds on the round's line items + the bid's stored sheets/totals.
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
const round = Number(process.argv[2]);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const tr = (await db.query(`select id, company_id, event_group_id from trade_requests where id=$1`, [round])).rows[0];
if (!tr || Number(tr.company_id) !== 43569 || !(Number(tr.event_group_id) > 102296)) { console.log("refused"); process.exit(1); }
const tps = (await db.query(`select tp.id, p.name, tp.quantity from trade_products tp join products p on p.id=tp.product_id where tp.trade_request_id=$1 order by tp.id`, [round])).rows;
console.log("round lines:", JSON.stringify(tps));
const rows = (await db.query(`select btp.id, btp.trade_product_id, btp.company_id, btp.status, btp.price, btp.quantity, btp.created_at from bid_trade_products btp where btp.trade_product_id = any($1::int[]) order by btp.id`, [tps.map((t: any) => t.id)])).rows;
for (const r of rows) console.log("btp", JSON.stringify(r));
const bcols = (await db.query(`select column_name from information_schema.columns where table_name='bids' order by ordinal_position`)).rows.map((r: any) => r.column_name);
console.log("bids cols:", bcols.join(","));
const want = ["id", "status", "total_amount", "gross_total", "sheets", "global_data", "meta_data", "currency_preference", "remarks", "other_details"].filter(c => bcols.includes(c));
const b = (await db.query(`select ${want.map(c => "b." + c).join(",")} from bids b join bid_trades bt on bt.bid_id=b.id where bt.trade_request_id=$1 order by b.id`, [round])).rows;
for (const x of b) console.log("bid", JSON.stringify(x).slice(0, 1500));
await db.end();
