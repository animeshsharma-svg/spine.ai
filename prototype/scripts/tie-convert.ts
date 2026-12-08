/**
 * Stage-based tie ranking (#18139) convert edge — convert a QA TIE RFQ round into a rank auction the way the console's
 * "Convert to Auction" ends up calling the backend (POST /trade/move_to_auction, body from the journey's
 * buildAuctionBody), with the RFQ quotes carried in as the auction's bids (use_rfq_quotes_as_bids) and every vendor
 * who quoted invited. Auctions are always closed tenders. Refuses anything that is not a QA TIE project on DLF.
 *
 *   npx tsx scripts/tie-convert.ts --trade <RFQ trade id> [--minutes 5] [--eval 3]
 */
import "dotenv/config";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { openClientContext, PROCOL_TEST } from "../src/executor.js";
import { encodeId } from "../src/checks/procolIds.js";
const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);
const { buildAuctionBody } = await import(pathToFileURL(join(PROCOL_TEST, "src", "flows/bodies.ts")).href);

const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const tradeId = Number(arg("trade"));
const [t] = await query(
  `select eg.title, tr.company_id from trade_requests tr join event_groups eg on eg.id = tr.event_group_id where tr.id = $1`,
  [tradeId],
);
if (!t || Number(t.company_id) !== 43386 || !/^QA TIE /.test(String(t.title))) throw new Error(`trade ${tradeId} is not a QA TIE event on DLF`);
const [tp] = await query(
  `select tp.product_id, tp.product_quality_id, tp.buyer_hub_id, tp.quantity, tr.template_id, m.event_group_line_item_id as egli
     from trade_products tp join trade_requests tr on tr.id = tp.trade_request_id
     left join event_group_line_item_trade_mappings m on m.reference_id = tp.id and m.reference_type = 'TradeProduct'
    where tp.trade_request_id = $1 and tp.status = 1 order by tp.id limit 1`,
  [tradeId],
);
const vendors: any[] = await query(
  `select distinct b.company_id from bid_trades bt join bids b on b.id = bt.bid_id where bt.trade_request_id = $1`,
  [tradeId],
);
const now = Math.floor(Date.now() / 1000);
const bst = now + 60;
const bet = bst + Number(arg("minutes") ?? 5) * 60;
const body: any = buildAuctionBody({
  pricingTradeUuid: encodeId(tradeId),
  vendorCompanyUuid: encodeId(Number(vendors[0].company_id)),
  productUuid: encodeId(Number(tp.product_id)),
  productQualityUuid: encodeId(Number(tp.product_quality_id)),
  locationUuid: encodeId(Number(tp.buyer_hub_id)),
  lineItemUuid: encodeId(Number(tp.egli)),
  pricingTemplateUuid: encodeId(Number(tp.template_id)),
  quantityValue: Number(tp.quantity),
  quantityUnit: "KG",
  useRfqQuotes: true,
  timing: { bst, bet, ect: bet + Number(arg("eval") ?? 3) * 60 },
});
body.audience_company_uuids = vendors.map((v) => encodeId(Number(v.company_id)));
const client: any = await openClientContext(43386);
try {
  const r = await client.ctx.buyerApi.attempt("POST", "/trade/move_to_auction", { body });
  console.log(`convert RFQ ${tradeId} → auction: ${r?.status} ${r?.ok ? `auction ${r?.data?.uuid ?? ""}` : `${r?.errorCode ?? ""} ${String(r?.errorMessage ?? "").slice(0, 200)}`}`);
} finally {
  await client.dispose?.().catch(() => {});
}
const rounds: any[] = await query(
  `select id, rfx_mode, status, ref_id, parent_id, tender from trade_requests where event_group_id = (select event_group_id from trade_requests where id = $1) order by id`,
  [tradeId],
);
console.log("rounds:", rounds.map((x) => `${x.id} ${x.ref_id} mode ${x.rfx_mode} status ${x.status} parent ${x.parent_id ?? "-"} tender ${x.tender}`).join(" | "));
process.exit(0);
