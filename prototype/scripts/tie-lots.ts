/**
 * Stage-based tie ranking (#18139) multi-lot edge — split a CLOSED QA TIE RFQ into lots, one line item per lot, as the
 * round's "split line items" drawer does (POST /trade/create_new_lot {lots:{<lot no>:{lot_title, old_trade_product_uuids,
 * status:"active"}}, trade_request_uuid}). Each lot becomes its own round and the bids move there. Refuses anything that
 * is not a QA TIE project on DLF.
 *
 *   npx tsx scripts/tie-lots.ts --trade <closed RFQ trade id>
 */
import "dotenv/config";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { openClientContext, PROCOL_TEST } from "../src/executor.js";
import { encodeId } from "../src/checks/procolIds.js";
const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);

const args = process.argv.slice(2);
const tradeId = Number(args[args.indexOf("--trade") + 1]);
const [t] = await query(
  `select eg.title, tr.company_id from trade_requests tr join event_groups eg on eg.id = tr.event_group_id where tr.id = $1`,
  [tradeId],
);
if (!t || Number(t.company_id) !== 43386 || !/^QA TIE /.test(String(t.title))) throw new Error(`trade ${tradeId} is not a QA TIE event on DLF`);
const tps: any[] = await query(`select id from trade_products where trade_request_id = $1 and status = 1 order by id`, [tradeId]);
if (tps.length < 2) throw new Error(`trade ${tradeId} has ${tps.length} line item(s) — need 2`);
const client: any = await openClientContext(43386);
const [g] = await query(`select event_group_id from trade_requests where id = $1`, [tradeId]);
try {
  // the drawer first saves the lots as a draft (PATCH /event_groups/:uuid/save_draft_lots) — without it the event
  // group's lot_config stays NULL, create_new_lot's jsonb_set writes nothing and answers 500 (7 Dec 2026, RFX-2647)
  const draft: Record<string, any> = {};
  tps.forEach((tp, i) => (draft[String(i + 1)] = { lot_title: `Lot ${i + 1}`, old_trade_product_uuids: [encodeId(Number(tp.id))], description: "" }));
  const d = await client.ctx.buyerApi.attempt("PATCH", `/event_groups/${encodeId(Number(g.event_group_id))}/save_draft_lots`, { body: { lots: draft } });
  console.log(`draft lots: ${d?.status} ${d?.ok ? "" : `${d?.errorCode ?? ""} ${String(d?.errorMessage ?? "").slice(0, 200)}`}`);
  if (!d?.ok) throw new Error("draft lots refused — not splitting");
  for (const [i, tp] of tps.entries()) {
    const lotNo = String(i + 1);
    const body = { trade_request_uuid: encodeId(tradeId), lots: { [lotNo]: { lot_title: `Lot ${lotNo}`, old_trade_product_uuids: [encodeId(Number(tp.id))], status: "active" } } };
    const r = await client.ctx.buyerApi.attempt("POST", "/trade/create_new_lot", { body });
    console.log(`lot ${lotNo} (line item ${tp.id}): ${r?.status} ${r?.ok ? "" : `${r?.errorCode ?? ""} ${String(r?.errorMessage ?? "").slice(0, 200)}`}`);
  }
} finally {
  await client.dispose?.().catch(() => {});
}
const lots: any[] = await query(
  `select id, misc->>'lot_no' as lot, status from trade_requests where event_group_id = (select event_group_id from trade_requests where id = $1) order by id`,
  [tradeId],
);
console.log("rounds now:", lots.map((l) => `${l.id} lot ${l.lot ?? "-"} status ${l.status}`).join(" | "));
process.exit(0);
