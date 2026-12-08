/**
 * Stage-based tie ranking (#18139) rows 15–16 — raise ONE bid-selection approval on a QA TIE event, routed ONLY
 * through the QA workflow "QA_Platform TIE rank rule" (approver shivlok dubey procol, Animesh's yes 7 Dec 2026).
 * Refuses if the event is not a "QA TIE" one, or if the approval check would route the bid to any other workflow
 * (DLF has a real bid-close rule that goes to a DLF person — it must never be used).
 *
 *   npx tsx scripts/tie-select.ts --trade <trade id> --vendor Demo1 [--go]     (without --go: only shows what would apply)
 */
import "dotenv/config";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { openClientContext, PROCOL_TEST } from "../src/executor.js";
import { encodeId } from "../src/checks/procolIds.js";
const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);

const QA_FLOW = "WGNja2s=";
const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const tradeId = Number(arg("trade"));
const vendor = arg("vendor") ?? "Demo1";
const [t] = await query(`select eg.title, tr.company_id from trade_requests tr join event_groups eg on eg.id = tr.event_group_id where tr.id = $1`, [tradeId]);
if (!t || Number(t.company_id) !== 43386 || !/^QA TIE /.test(String(t.title))) throw new Error(`trade ${tradeId} is not a QA TIE event on DLF`);
const [b] = await query(
  `select b.id from bid_trades bt join bids b on b.id = bt.bid_id join companies c on c.id = b.company_id
    where bt.trade_request_id = $1 and c.name = $2 order by b.id desc limit 1`,
  [tradeId, vendor],
);
if (!b) throw new Error(`${vendor} has no bid on ${tradeId}`);

const client: any = await openClientContext(43386);
const api = client.ctx.buyerApi;
const uuid = encodeId(tradeId);
const base = { bid_uuid: encodeId(Number(b.id)), remarks: "QA tie test - rank approval (rows 15-16)", po_details: { lot: [], line: [] }, all_line_items_selected: true };
try {
  const f = await api.attempt("POST", `/v1/trade/${uuid}/close_bid/approval_workflows`, { body: base });
  const flows: any[] = Array.isArray(f?.data) ? f.data : [];
  console.log(`workflows that apply to ${vendor}: ${f?.status} ${flows.map((x) => `${x.uuid} ${x.name}`).join(", ") || "(none)"}`);
  if (!flows.length || flows.some((x) => x.uuid !== QA_FLOW)) throw new Error("not exactly the QA workflow — stopping, nothing sent");
  if (!args.includes("--go")) process.exit(0);
  const r = await api.attempt("POST", `/v1/trade/${uuid}/close_bid`, { body: { ...base, approval_flow_uuid: QA_FLOW } });
  console.log(`close_bid with the QA workflow: ${r?.status} ${r?.ok ? "" : `${r?.errorCode ?? ""} ${String(r?.errorMessage ?? "").slice(0, 200)}`}`);
} finally {
  await client.dispose?.().catch(() => {});
}
process.exit(0);
