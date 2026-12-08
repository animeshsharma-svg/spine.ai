// RUP-001 read-only: the round's line items in full (status, pr/po links) to explain two Bolt rows.
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
const round = Number(process.argv[2]);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const tr = (await db.query(`select id, company_id, event_group_id, created_at from trade_requests where id=$1`, [round])).rows[0];
if (!tr || Number(tr.company_id) !== 43569 || !(Number(tr.event_group_id) > 102296)) { console.log("refused"); process.exit(1); }
console.log("round", JSON.stringify(tr));
const cols = (await db.query(`select column_name from information_schema.columns where table_name='trade_products' order by ordinal_position`)).rows.map((r: any) => r.column_name);
console.log("tp cols:", cols.join(","));
const rows = (await db.query(`select * from trade_products where trade_request_id=$1 order by id`, [round])).rows;
for (const r of rows) { const o: any = {}; for (const k of Object.keys(r)) if (r[k] !== null && !(Array.isArray(r[k]) && !r[k].length) && !(typeof r[k] === 'object' && r[k] && !Array.isArray(r[k]) && !(r[k] instanceof Date) && !Object.keys(r[k]).length)) o[k] = r[k]; console.log(JSON.stringify(o).slice(0, 900)); }
const egl = (await db.query(`select column_name from information_schema.columns where table_name='event_group_line_items' order by ordinal_position`)).rows.map((r: any) => r.column_name);
console.log("egli cols:", egl.join(","));
await db.end();
