// read a round as the buyer: its line items (event line uuids) and who bid (read-only)
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const [round] = process.argv.slice(2);
const c: any = await openClientContext(43569);
const r = await c.ctx.buyerApi.raw("GET", `/trade/${round}`);
const d: any = r.data ?? {};
const od: any[] = d.order_details ?? d.trade?.order_details ?? [];
console.log("times", JSON.stringify({ starting_from: d.starting_from, ending_at: d.ending_at, extra_closing_time: d.extra_closing_time, current_status: d.current_status, status: d.status, now: Math.floor(Date.now()/1000) }));
console.log("status", r.status, "| order_details", od.length);
for (const o of od.slice(0, 5)) console.log(" line", o.event_group_line_item_uuid ?? o.egli_uuid, "| product", o.product?.name ?? o.product_name, "| qty", o.quantity ?? o.creator_quantity);
const bids: any[] = d.bids ?? d.trade?.bids ?? [];
console.log("bids:", bids.map((b: any) => `${b.company?.name ?? b.company_name}=${b.company?.uuid ?? b.company_uuid}`).join(" | "));
const tps: any[] = d.trade_products ?? [];
for (const t of tps) console.log(" trade product", t.uuid, "| egli", t.event_group_line_item_uuid ?? t.egli_uuid ?? JSON.stringify(t).match(/event_group_line_item[a-z_]*"?:"?([A-Za-z0-9=]+)/)?.[1], "|", t.product?.name ?? t.name, "|", t.quantity);
console.log("keys:", Object.keys(d).slice(0, 60).join(","));
await c.dispose(); process.exit(0);
