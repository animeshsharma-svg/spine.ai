import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const c: any = await openClientContext(43569);
for (const tr of process.argv.slice(2).map(Number)) { const r = await c.ctx.buyerApi.raw("GET", `/trade/${encodeProcolId(tr)}/event_summary?rank_limit=3`);
console.log(r.status, Object.keys((r.data as any) ?? {}).join(",")); const a: any = (r.data as any)?.line_data ?? (r.data as any)?.trade_products_aggregate ?? r.data;

const inl = a?.data?.inline_data ?? {}; for (const [k, v] of Object.entries<any>(inl)) console.log(" ", tr, k, ["l1","l2","l3"].map((l) => v[l]?.vendor ? `${l} ${v[l].vendor} ${v[l].value} surrogate=${v[l].is_surrogate_bid}` : "").filter(Boolean).join(" ; ")); }
await c.dispose?.(); process.exit(0);
