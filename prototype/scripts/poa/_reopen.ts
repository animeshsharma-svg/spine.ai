// The PO page's Amend → "Add new products" → Reopen RFX, sent exactly as the screen sends it, on OUR PO only.
//   npx tsx scripts/poa/_reopen.ts <fx response uuid> '<line_items json>'
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
const [fr, linesJson] = process.argv.slice(2);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const o = (await db.query(`select o.id from orders o where o.meta_data->'flexi_details'->>'flexi_response_uuid'=$1 and o.buyer_company_id=43569`, [fr])).rows[0];
// a later PO page version points at the same order through its parent; allow records whose order is ours
if (!o || !(Number(o.id) > 24703)) { console.log("REFUSED: not a PO page record of an order from this run (or a later version — pass the order's own record)"); process.exit(1); }
const c: any = await openClientContext(43569);
const r = await c.ctx.buyerApi.raw("POST", `/flexi_response/ZFpEWk4=/${fr}/reopen_rfx`, { body: { line_items: JSON.parse(linesJson) } });
console.log(JSON.stringify({ order: o.id, status: r.status, code: r.code, message: r.message, data: r.data }).slice(0, 1200));
await db.end(); await c.dispose(); process.exit(0);
