// read-only: what the buyer's Master QCS shows per vendor (the sheet details the screen reads), every line item
//   npx tsx scripts/poa/_mqcs.ts <event group uuid> <vendor company uuid>[,<…>] [proposal uuid]
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const [eg, vendorsArg, proposal] = process.argv.slice(2);
const c: any = await openClientContext(43569);
const val = (x: any) => (x && typeof x === "object" && "value" in x ? x.value : x);
for (const v of vendorsArg.split(",")) {
  const q = `view_type=summary_view&layer_uuid=${v}&event_group_uuid=${eg}&show_selected_products=false${proposal ? `&proposal_uuid=${proposal}` : ""}`;
  const r = await c.ctx.buyerApi.raw("GET", `/sheets/details?${q}`);
  const d: any = r.data ?? {};
  const rows: any[] = (Object.values(d.inline_data ?? {})[0] as any[]) ?? [];
  console.log(`vendor ${v}: HTTP ${r.status}, ${rows.length} row(s)`);
  for (const row of rows) {
    const keys = Object.keys(row).filter((k) => /price|amount|quantity|rank|status|prior|award/i.test(k));
    console.log("   " + String(val(row.product) ?? val(row.product_name) ?? "?").slice(0, 30) + " | " + keys.map((k) => `${k}=${JSON.stringify(val(row[k]))}`).join(" ").slice(0, 400));
  }
}
await c.dispose(); process.exit(0);
