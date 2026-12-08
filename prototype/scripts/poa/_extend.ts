// spine control: "Extend Submission Time" on one of OUR rounds (what the buyer's Extend Submission Time does):
// PATCH /trade/<round uuid> {increase_auction_time: <new end, epoch seconds>, remarks}.
//   npx tsx scripts/poa/_extend.ts <round id> <minutes from now> ["remarks"]
// Safety: the round must belong to M3M NOIDA (43569) and to an event made in this run (event group above the
// SET-002 baseline 102296); it reads the round back and prints the new end time.
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";

const [idArg, minArg, remarks] = process.argv.slice(2);
const id = Number(idArg), minutes = Number(minArg);
if (!(id > 0) || !(minutes > 0)) { console.log("usage: _extend.ts <round id> <minutes> [remarks]"); process.exit(1); }
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const row = (await db.query(`select tr.id, tr.company_id, tr.event_group_id, tr.status, tr.bid_end_time from trade_requests tr where tr.id = $1`, [id])).rows[0];
if (!row || Number(row.company_id) !== 43569 || !(Number(row.event_group_id) > 102296)) { console.log(`refused: round ${id} is not one of ours`, row); await db.end(); process.exit(1); }
const c: any = await openClientContext(43569);
const end = Math.floor(Date.now() / 1000) + minutes * 60;
const r = await c.ctx.buyerApi.raw("PATCH", `/trade/${encodeProcolId(id)}`, { body: { increase_auction_time: end, remarks: remarks ?? "QA POA-TI: extend submission time (test data)" } });
const after = (await db.query(`select status, bid_end_time from trade_requests where id = $1`, [id])).rows[0];
console.log(JSON.stringify({ round: id, before: row.bid_end_time, asked_end: new Date(end * 1000).toISOString(), ok: r.ok, status: r.status, code: r.code, message: r.message, after }));
await c.dispose(); await db.end(); process.exit(r.ok ? 0 : 1);
