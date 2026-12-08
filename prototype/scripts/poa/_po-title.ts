// the PO page number (PO/2026/NNN) of an order: its Flexi record's title, read through the API (read-only)
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const [orderId] = process.argv.slice(2);
const c: any = await openClientContext(43569);
const o = await c.ctx.buyerApi.raw("GET", `/orders/${encodeProcolId(Number(orderId))}`);
const meta: any = (o.data as any)?.meta_data ?? (o.data as any)?.order?.meta_data ?? {};
const fr = meta?.flexi_details?.flexi_response_uuid;
let title = "";
if (fr) { const r = await c.ctx.buyerApi.raw("GET", `/fx_responses/${fr}`); title = JSON.stringify(r.data ?? {}).match(/"title":"(PO\/\d{4}\/\d+)"/)?.[1] ?? ""; }
if (!title) { const r = await c.ctx.buyerApi.raw("GET", `/orders/${encodeProcolId(Number(orderId))}?additional_fields=purchase_order`); title = JSON.stringify(r.data ?? {}).match(/PO\/\d{4}\/\d+/)?.[0] ?? ""; }
console.log(title || "UNKNOWN");
await c.dispose(); process.exit(0);
