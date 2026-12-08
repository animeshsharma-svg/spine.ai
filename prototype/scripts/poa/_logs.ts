// SUR-001/002/003: read an event round's detailed report (bidding logs + ranked L1/L2/L3 per line) as the M3M buyer, and
// print each line's on-behalf (surrogate) tag.  npx tsx scripts/poa/_logs.ts <round id> ...
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const c: any = await openClientContext(43569);
for (const tr of process.argv.slice(2)) {
  for (const prefix of ["/trade", "/v1/trade"]) {
    const r = await c.ctx.buyerApi.raw("GET", `${prefix}/${encodeProcolId(Number(tr))}/detailed_report`);
    if (r.status === 404) continue;
    console.log(`== round ${tr} ${prefix} → ${r.status} ${r.code ?? ""} ${r.message ?? ""}`);
    const d: any = r.data ?? {};
    console.log("keys:", Object.keys(d).join(", ").slice(0, 400));
    for (const l of d.bidding_logs ?? []) console.log("  log:", l.vendor_name, "|", l.product_name, "| price", l.price, "| surrogate", l.is_surrogate_bid);
    const agg = d.trade_products_aggregate ?? d.trade_product_aggregate ?? [];
    for (const a of Array.isArray(agg) ? agg : []) {
      const ls = Object.keys(a).filter((k) => /^l\d+$/.test(k));
      console.log("  rank:", a.product_name ?? a.name ?? "", ls.map((k) => `${k}=${a[k]?.value ?? ""} surrogate ${a[k]?.is_surrogate_bid}`).join(" ; "));
    }
    break;
  }
}
await c.dispose?.(); process.exit(0);
