// Publish OUR draft (amendment) event the way spine's amendEvent / the screen's final Publish does:
// PATCH /event_groups/<draft> {status: active, draft_trade_request_uuids, audience, amendment_remarks}. Reads it back.
//   npx tsx scripts/poa/_publish.ts <draft event group id> <vendor company id,…> "<addendum remark>"
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId as enc } from "../../src/checks/biddingMatrix.js";
const [egArg, vendorsArg, remark] = process.argv.slice(2);
const eg = Number(egArg);
if (!(eg > 103919)) { console.log("REFUSED: not from this run"); process.exit(1); }
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const e = (await db.query(`select id, ref_id, title, status, company_id from event_groups where id=$1`, [eg])).rows[0];
if (!e || Number(e.company_id) !== 43569) { console.log("REFUSED"); process.exit(1); }
const rounds = (await db.query(`select id from trade_requests where event_group_id=$1 and status=7 order by id`, [eg])).rows.map((r: any) => enc(Number(r.id)));
const vendors = vendorsArg.split(",").map((v) => enc(Number(v)));
const c: any = await openClientContext(43569);
const r = await c.ctx.buyerApi.raw("PATCH", `/event_groups/${enc(eg)}`, { body: { attachments: [], title: e.title, status: "active", draft_trade_request_uuids: rounds, audience_company_uuids: vendors, line_items: [], terms_and_conditions: { clauses: [], attachments: [{ type: "t_and_c", value: [] }] }, show_under_open_events: false, delete_draft_stage_uuids: [], amendment_remarks: { remarks: remark ?? "QA POA-TI retest: amendment publish (test data)" } } });
console.log(JSON.stringify({ ref: e.ref_id, status: r.status, code: r.code, message: r.message, eventStatus: (r.data as any)?.status }));
await new Promise((s) => setTimeout(s, 3000));
for (const x of (await db.query(`select tr.id, tr.status, tr.current_status, tr.bid_start_time, tr.bid_end_time, tr.extra_closing_time, now() at time zone 'utc' now_utc from trade_requests tr where tr.event_group_id=$1 order by tr.id`, [eg])).rows) console.log(JSON.stringify(x));
await db.end(); await c.dispose(); process.exit(0);
