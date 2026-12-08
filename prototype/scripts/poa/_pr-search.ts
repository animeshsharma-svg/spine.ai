// PR-line search used by the amendment drawer (PR #17977): GET /purchase_requests/searchable_items, timed. Read-only.
//   npx tsx scripts/poa/_pr-search.ts <company id> <key: material_name|material_no|pr_no> <value> [page]
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
import { decodeProcolId } from "../../src/checks/biddingMatrix.js";
const [companyArg, key, value, page] = process.argv.slice(2);
const c: any = await openClientContext(Number(companyArg));
const q = encodeURIComponent(JSON.stringify({ key, value }));
const t0 = Date.now();
const r = await c.ctx.buyerApi.raw("GET", `/purchase_requests/searchable_items?query=${q}&page_number=${page ?? 1}`);
const ms = Date.now() - t0;
const items: any[] = (r.data as any)?.purchase_request_items ?? (r.data as any)?.data?.purchase_request_items ?? [];
console.log(JSON.stringify({ key, value, status: r.status, code: r.code, message: r.message, ms, count: items.length, has_more: (r.data as any)?.has_more ?? (r.data as any)?.data?.has_more }));
for (const it of items.slice(0, 25)) {
  const id = it.uuid ?? it.id ?? it.purchase_request_item_uuid;
  console.log(" ", JSON.stringify({ id, dec: typeof id === "string" ? decodeProcolId(id) : id, pr: it.pr_no ?? it.rfq_no ?? it.purchase_request?.rfq_no, product: it.product_name ?? it.material_name ?? it.product?.name, open: it.open_quantity ?? it.quantity }));
}
if (!items.length) console.log("  keys:", Object.keys((r.data as any) ?? {}).join(","), JSON.stringify(r.data).slice(0, 300));
await c.dispose(); process.exit(0);
