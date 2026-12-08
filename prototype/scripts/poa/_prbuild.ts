// PR-based cases on M3M NOIDA: build OUR event from SVC-DUMMY service PR activity lines the way the create screen does
// (draft project linked to the PR → RFQ round on Project Purchase Template with the PR columns filled exactly as
// client-dashboard eventCreation/helpers.js fills them: PR Number, Item Code, Line Item No = serviceLno, Parent Item Number
// = parent service's prLno, description = long text, delivery date = service's date) → publish to the QA vendors only.
//   npx tsx scripts/poa/_prbuild.ts "<title>" <prItemId>[,<prItemId>…] [window seconds]
import "dotenv/config";
import pg from "pg";
import { readFileSync } from "node:fs";
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId as enc } from "../../src/checks/biddingMatrix.js";
const [title, idsArg, winArg] = process.argv.slice(2);
const ids = idsArg.split(",").map(Number);
const WINDOW = Number(winArg ?? 300);
const W = JSON.parse(readFileSync("/private/tmp/claude-501/-Users-animesh-Desktop-procol/f9cb15d1-0780-4694-8954-a5a5bc10390e/scratchpad/widgets-3134-svcpr.json", "utf8"));
const VENDORS = [73922, 75245].map(enc); // Vendor A (QA_Platform VOE 653131 T2D) + Vendor B (QA_Platform Vendor 3)
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const rows = (await db.query(`select i.id, i.purchase_request_id pr, pr.company_id, pr.data->>'prNo' prno, i.product_id, p.name, i.product_code, i.quantity_requested q,
  u.symbol unit, i.buyer_hub_id hub, h.name hub_name, h.location_code, i.data->>'serviceLno' slno, i.data->>'longText' lt,
  par.data->>'prLno' parent_lno, par.delivery_date, (select pq.id from product_qualities pq where pq.product_id=i.product_id and pq.status=1 order by pq.id desc limit 1) pq
  from purchase_request_items i join purchase_requests pr on pr.id=i.purchase_request_id join products p on p.id=i.product_id
  left join units u on u.id=i.unit_id left join buyer_hubs h on h.id=i.buyer_hub_id
  left join purchase_request_items par on par.id::text = i.ancestry where i.id = any($1::int[]) order by i.id`, [ids])).rows;
if (rows.length !== ids.length || rows.some((r: any) => Number(r.company_id) !== 43569 || !/^SVC-DUMMY-/.test(r.prno))) { console.log("REFUSED: only SVC-DUMMY test PR lines of M3M NOIDA"); process.exit(1); }
if (new Set(rows.map((r: any) => r.pr)).size !== 1) { console.log("REFUSED: lines of one PR only"); process.exit(1); }
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
// QTY_OVERRIDE="<prItemId>:<qty>,…" orders only part of a PR line (partial quantity)
const OV: Record<string, number> = Object.fromEntries(String(process.env.QTY_OVERRIDE ?? "").split(",").filter(Boolean).map((p) => p.split(":")).map(([a, b]) => [a, Number(b)]));
for (const r of rows as any[]) if (OV[String(r.id)]) r.q = OV[String(r.id)];
const trim = (s: any) => String(s ?? "").replace(/^0+/, "") || "";
const g = await api.raw("POST", "/event_groups", { body: { status: "draft", title, purchase_request_uuid: enc(rows[0].pr), line_items: rows.map((r: any, k: number) => ({ product_uuid: enc(r.product_id), product_quality_uuid: enc(r.pq), quantity: { unitSymbol: r.unit, value: Number(r.q) }, serial_number: k + 1, pr_line_item_uuid: enc(r.id) })) } });
const egUuid = (g.data as any)?.uuid; const egliUuids: string[] = (g.data as any)?.event_group_line_item_ids ?? [];
console.log("draft project:", g.status, g.code ?? "", g.message ?? "", egUuid, egliUuids.join(","));
if (!egUuid) process.exit(1);
const data = rows.map((r: any, k: number) => ({
  action: { key: "action", value: null, configuration: { mode_type: "hidden" } }, status: { key: "status", value: null, label: null }, serial_number: { key: "serial_number", value: k + 1 },
  product: { key: "product", value: r.name, uuid: enc(r.product_id), id: Number(r.product_id), product_code: r.product_code, pr_line_item_uuid: enc(r.id), event_group_line_item_uuid: egliUuids[k], unit_type: r.unit, is_rate_only: false, meta: { qualityParams: [] }, configuration: {} },
  description_custom: { key: "description_custom", value: r.lt ?? r.name },
  creator_quantity: { key: "creator_quantity", value: Number(r.q), postfix: r.unit, configuration: { unit_type: r.unit, suffix: r.unit } },
  buyer_hub: { key: "buyer_hub", value: r.hub_name, uuid: enc(r.hub), id: Number(r.hub), location_code: r.location_code, configuration: {} },
  participant_quantity: { key: "participant_quantity", postfix: r.unit, configuration: { unit_type: r.unit, suffix: r.unit } },
  delivery_date_custom: { key: "delivery_date_custom", value: r.delivery_date ? Math.floor(new Date(r.delivery_date).getTime() / 1000) : null },
  price: { key: "price", prefix: "₹", postfix: "/" + r.unit, configuration: { prefix: "₹", suffix: "/" + r.unit, unit_type: r.unit } },
  variant: { key: "variant", uuid: enc(r.pq), value: "Variant 1", quality_params: [], configuration: {} },
  pr_number: { key: "pr_number", value: r.prno, uuid: enc(r.pr) }, material_code: { key: "material_code", value: r.product_code },
  item_no: { key: "item_no", value: trim(r.slno) }, parent_item_no: { key: "parent_item_no", value: trim(r.parent_lno) },
  order: k + 1,
}));
const now = Math.floor(Date.now() / 1000), bst = now, bet = now + WINDOW, ect = now + WINDOW + 5;
const body = { widgets: W, data, configurations: { stage_no: 1, event_group_uuid: egUuid, is_tnc_mandatory: false, currency_configuration: null, is_english_auction_enabled: false, is_alternate_bidding_allowed: false, order_type: "buy", rfx_mode: "rfq", auction_closing_mode: "line_item_based", rfp_evaluation_mode: "lot_based", pickup_schedules: false, bid_start_time: bst, bid_end_time: bet, extra_closing_time: ect, title: "RFQ", terms_and_conditions: [], attachments: [{ type: "t_and_c", value: [] }], template_uuid: enc(3134), savings_configuration: null, bulk_price: null, time_extension_value: null, last_n_minutes_for_time_extension: null, rank_limit_for_time_extension: null, dynamic_closing_time_strategy: "price_based", price_difference: null, time_difference: null, end_price: 0, is_auction_on_base_price: false, closing_mode: "single", is_basket_auction: false }, tabs: [], status: "draft", audience_company_uuids: VENDORS, creation_flow_type: "quick_flow", use_rfq_quotes_as_bids: false };
const t = await api.raw("POST", "/trade/template_input?template_name=trade&additional_fields=order_details", { body });
const tradeUuid = (t.data as any)?.uuid;
console.log("round:", t.status, t.code ?? "", t.message ?? "", tradeUuid);
if (!tradeUuid) process.exit(1);
const p = await api.raw("PATCH", `/event_groups/${egUuid}`, { body: { attachments: [], title, status: "active", draft_trade_request_uuids: [tradeUuid], audience_company_uuids: VENDORS, line_items: [], terms_and_conditions: { clauses: [], attachments: [] }, show_under_open_events: false, delete_draft_stage_uuids: [], amendment_remarks: { remarks: "" } } });
console.log("publish:", p.status, p.code ?? "", p.message ?? "", JSON.stringify({ status: (p.data as any)?.status, ref: (p.data as any)?.ref_uuid }));
console.log(JSON.stringify({ egUuid, tradeUuid, egliUuids, bidEnd: bet }));
await db.end(); await c.dispose(); process.exit(0);
