// Same as _vbid.ts but the quote is sent in the currency named by CUR (USD or INR) — CUR-001..003 on our multi-currency rounds.
// RUP-002 / RUP-003 (M3M NOIDA, OUR amendment rounds only): a QA vendor sends ITS OWN quote through the vendor app's
// requests (open bid → price the new line → submit), N times in a row, then the DB shows how many bid lines each
// carried line has. The vendor is signed in by spine's vendorClient (qa_…@example.com only); nothing secret is printed.
//   npx tsx scripts/poa/_vbid.ts <round id> <vendor company id> "<new line product name>" <price> <times>
import "dotenv/config";
import pg from "pg";
import { config as loadEnv } from "dotenv";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import "../../src/executor.js";
import { vendorClient } from "../../src/checks/matrixVendors.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const [roundArg, vcArg, lineName, priceArg, timesArg] = process.argv.slice(2);
const round = Number(roundArg), vc = Number(vcArg), price = Number(priceArg), times = Number(timesArg ?? 1);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const tr = (await db.query(`select id, company_id, event_group_id, status from trade_requests where id=$1`, [round])).rows[0];
if (!tr || Number(tr.company_id) !== 43569 || !(Number(tr.event_group_id) > 102296)) { console.log("refused: not our round"); process.exit(1); }
const email = (await db.query(`select u.email from users u join user_company_mappings m on m.user_id=u.id where m.company_id=$1 and u.email ~* '^qa_.*@example\\.com$' order by u.id limit 1`, [vc])).rows[0]?.email;
if (!email) { console.log("refused: no QA vendor login for that company"); process.exit(1); }
const v = await vendorClient(43569, email);
if (!v.api) { console.log("vendor sign-in failed:", v.error); process.exit(1); }
const api = v.api;
const CURP: any = process.env.CUR === "USD" ? { name: "United States Dollar (USD)", code: "USD", symbol: "$", rateInBase: 95.659, adjustedPrecision: 3, defaultPrecision: 2, numberSystem: "INTERNATIONAL", currencyLabel: "$" } : { name: "Indian Rupees (INR)", code: "INR", symbol: "₹", rateInBase: 1, adjustedPrecision: 2, defaultPrecision: 2, numberSystem: "INDIAN", currencyLabel: "₹" };
console.log("quoting in", CURP.code);
const tradeUuid = encodeProcolId(round), vendorUuid = encodeProcolId(vc);
const td = await api.raw("GET", `/trade/${tradeUuid}?response_type=template&additional_fields=order_details`);
const rows: any[] = td.data?.order_details ?? [];
console.log("vendor reads the round:", td.status, "lines:", rows.length, rows.map((r: any) => r?.product?.name ?? r?.product?.value).join(" | "));
const row = process.env.ROW_INDEX ? rows[Number(process.env.ROW_INDEX)] : rows.find((r: any) => String(r?.product?.name ?? r?.product?.value ?? "").toLowerCase().includes(lineName.toLowerCase()));
if (!row) { console.log("the new line was not found"); process.exit(1); }
const p = row.product, unit = String(p.unit_type ?? row?.quantity?.unit ?? "nos"), qty = Number(row?.quantity?.value ?? row?.creator_quantity?.value ?? row?.quantity_requested ?? 1);
for (let i = 1; i <= times; i++) {
  const open = await api.raw("POST", "/v1/bids", { body: { trade_request_uuid: tradeUuid, company_uuid: vendorUuid, currency_preference: CURP, broker_company_uuid: false } });
  const bidUuid = String(open.data?.bid_uuid ?? open.data?.uuid ?? "");
  console.log(`#${i} open bid →`, open.status, open.code ?? "", open.message ?? "", bidUuid ? "bid " + bidUuid : "");
  if (!bidUuid) continue;
  const ALL = process.env.ALL_LINES === "1"; // send every line of the round (carried ones too), as the vendor's bid sheet does
  const use = process.env.ROWS ? process.env.ROWS.split(",").map((i) => rows[Number(i)]) : ALL ? rows : [row];
  let total = 0;
  const lines = use.map((r: any, k: number) => {
    const pr = r.product ?? {}, u = String(pr.unit_type ?? unit), q = Number(r?.quantity?.value ?? r?.creator_quantity?.value ?? r?.quantity_requested ?? qty);
    const isNew = process.env.ROWS ? true : r === row;
    const pv = isNew ? price : Number(r?.price?.value ?? price);
    total += pv * q;
    return {
      serial_number: { value: k + 1, key: "serial_number" },
      creator_quantity: { value: String(q), configuration: { unit_type: u, suffix: u }, key: "creator_quantity", postfix: u },
      participant_quantity: { value: String(q), validations: [], configuration: { unit_type: u, suffix: u }, key: "participant_quantity", postfix: u },
      price: { validations: [], configuration: { unit_type: u, prefix: CURP.symbol, suffix: "/" + u }, key: "price", postfix: "/" + u, prefix: CURP.symbol, value: pv, precision: 2 },
      total_amount: { configuration: { prefix: CURP.symbol }, key: "total_amount", prefix: CURP.symbol, value: pv * q, precision: 2 },
      product: { ...pr, value: "product", key: "product" },
      variant: { ...(r.variant ?? {}), key: "variant" },
      buyer_hub: { ...(r.buyer_hub ?? {}), key: "buyer_hub" },
    };
  });
  const prod = await api.raw("POST", `/v1/bids/${bidUuid}/create_bid_products`, { body: { company_uuid: vendorUuid, trade_request_uuid: tradeUuid, sheets: { inline_components: { data: { [vendorUuid]: lines } } } } });
  console.log(`#${i} price ${lines.length} line(s), new line ${price} × ${qty} →`, prod.status, prod.code ?? "", prod.message ?? "");
  const sub = await api.raw("PATCH", `/v1/bids/${bidUuid}`, { body: { company_uuid: vendorUuid, bill_to_broker: false, trade_request_uuid: tradeUuid, currency_preference: { code: CURP.code }, sheets: { global_price_components: { global_data: { [vendorUuid]: { gross_total: { value: String(total) } } } } }, status: "active", fast_bid_enabled: false } });
  console.log(`#${i} submit →`, sub.status, sub.code ?? "", sub.message ?? "");
}
const bids = (await db.query(`select b.id, b.status, b.bid_product_ids from bids b join bid_trades bt on bt.bid_id=b.id where bt.trade_request_id=$1 and b.company_id=$2 order by b.id`, [round, vc])).rows;
console.log("bids of this vendor on the round:", JSON.stringify(bids.map((b) => ({ id: b.id, status: b.status, lines: (b.bid_product_ids ?? []).length }))));
const last = bids[bids.length - 1];
if (last?.bid_product_ids?.length) {
  const blines = (await db.query(`select tp.id tp, p.name, count(*) n from bid_trade_products btp join trade_products tp on tp.id=btp.trade_product_id join products p on p.id=tp.product_id where btp.id = any($1::int[]) group by 1,2 order by 1`, [last.bid_product_ids])).rows;
  console.log("latest bid's lines (round line → how many bid lines):", JSON.stringify(blines));
}
await db.end(); process.exit(0);
