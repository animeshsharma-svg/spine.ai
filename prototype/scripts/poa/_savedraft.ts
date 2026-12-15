// B06 retest: "Save as draft" on OUR amendment draft round, the way the edit screen saves it:
// PATCH /trade/<round>/template_input {widgets (the round's own), data (the rows the edit screen loads), configurations…}.
// Prints the answer; the caller compares PR quantities and the round's line items before/after.
//   npx tsx scripts/poa/_savedraft.ts <round id>
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId as enc } from "../../src/checks/biddingMatrix.js";
const tr = Number(process.argv[2]);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const t = (await db.query(`select tr.id, tr.status, tr.template_id, tr.widgets, tr.event_group_id eg, eg.company_id from trade_requests tr join event_groups eg on eg.id=tr.event_group_id where tr.id=$1`, [tr])).rows[0];
if (!t || Number(t.company_id) !== 43569 || Number(t.eg) <= 103919 || Number(t.status) !== 7) { console.log("REFUSED: only a DRAFT round of ours"); process.exit(1); }
const aud = (await db.query(`select audience_id from audiences where item_type='TradeRequest' and item_id=$1 and status=1`, [tr])).rows.map((r: any) => enc(Number(r.audience_id)));
const c: any = await openClientContext(43569); const api = c.ctx.buyerApi;
const s = await api.raw("GET", `/v1/trade/${enc(tr)}/schema?response_type=template&additional_fields=order_details`);
const rows: any[] = ((s.data as any)?.order_details ?? []).map((r: any, k: number) => { const x = { ...r, order: k + 1 }; for (const key of ["prior_price", "prior_vendor_uuid", "prior_fields", "prior_bids", "prior_participant_quantity", "rfp_status", "service_name", "is_item_blocked_from_bidding", "meta_data"]) delete (x as any)[key]; return x; });
// SET_QTY="<row index>:<qty>" changes one row's quantity before saving (PRQ-011: the buyer edits a PR row's quantity in the draft)
if (process.env.SET_QTY) { const [i, q] = process.env.SET_QTY.split(":").map(Number); const row: any = rows[i]; console.log(`row ${i} (${row?.product?.value}) quantity ${row?.creator_quantity?.value} → ${q}`); if (row?.creator_quantity) row.creator_quantity.value = q; }
const now = Math.floor(Date.now() / 1000);
const W = typeof t.widgets === "string" ? JSON.parse(t.widgets) : t.widgets;
const body = { widgets: W, data: rows, configurations: { stage_no: 1, event_group_uuid: enc(Number(t.eg)), is_tnc_mandatory: false, currency_configuration: null, is_english_auction_enabled: false, is_alternate_bidding_allowed: false, order_type: "buy", rfx_mode: "rfq", auction_closing_mode: "line_item_based", rfp_evaluation_mode: "lot_based", pickup_schedules: false, bid_start_time: now, bid_end_time: now + 600, extra_closing_time: now + 605, title: "RFQ", terms_and_conditions: [], attachments: [{ type: "t_and_c", value: [] }], template_uuid: enc(Number(t.template_id)), savings_configuration: null, bulk_price: null, dynamic_closing_time_strategy: "price_based", end_price: 0, is_auction_on_base_price: false, closing_mode: "single", is_basket_auction: false }, tabs: [], status: "draft", audience_company_uuids: aud, creation_flow_type: "quick_flow", use_rfq_quotes_as_bids: false };
const r = await api.raw("PATCH", `/trade/${enc(tr)}/template_input?template_name=trade&additional_fields=order_details`, { body });
console.log(JSON.stringify({ rows: rows.length, status: r.status, code: r.code, message: r.message }));
await db.end(); await c.dispose(); process.exit(0);
