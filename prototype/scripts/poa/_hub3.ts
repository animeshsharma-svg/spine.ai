// HUB-003 on M3M NOIDA (tester's yes, 2 Dec 2026): switch the PO's hub (Noida 7245) off for a few seconds, amend OUR PO
// RFX-742 (order 24521) with QA POA-TI Gear and no hub, read the new line's hub, switch Noida back on (always).
import "dotenv/config";
import { config as loadEnv } from "dotenv";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const HUB = 7245, ORDER = 24521, GEAR = 794155;
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
const hubs = async () => { const r = await api.raw("GET", "/buyer_hubs/all"); const list = r.data?.buyer_hubs ?? r.data?.data ?? r.data ?? []; return Array.isArray(list) ? list.map((h: any) => `${h.name}:${h.status ?? h.is_active ?? "?"}`).join(", ") : JSON.stringify(r.data).slice(0, 300); };
const setHub = async (status: string) => {
  const r = await api.raw("PATCH", "/buyer_hubs/edit", { body: { id: encodeProcolId(HUB), status } });
  console.log(`hub ${HUB} → ${status}:`, r.status, r.code ?? "", r.message ?? "", JSON.stringify(r.data ?? "").slice(0, 160));
  return r.ok;
};
let off = false;
try {
  off = await setHub("in_active");
  if (!off) throw new Error("could not switch the hub off");
  const t0 = Date.now();
  const r = await api.raw("POST", `/orders/${encodeProcolId(ORDER)}/sourcing_amendment`, { body: { line_items: [{ product_id: encodeProcolId(GEAR), quantity_requested: 25 }] } });
  console.log("amend →", r.status, r.code ?? "", r.message ?? "", "uuid", r.data?.uuid, `${Date.now() - t0} ms`);
  console.log("new_item_data:", JSON.stringify(r.data?.new_item_data ?? "").slice(0, 600));
} finally {
  if (off) { await setHub("active"); }
  await c.dispose();
}
process.exit(0);
