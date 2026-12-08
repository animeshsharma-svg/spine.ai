// read a Flexi record (PO page record) and print its status-like fields (read-only)
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const c: any = await openClientContext(43569);
for (const id of process.argv.slice(2)) {
  const r = await c.ctx.buyerApi.raw("GET", `/fx_responses/${id}`);
  const d: any = r.data ?? {};
  const fr: any[] = d.field_responses ?? d.response?.field_responses ?? [];
  console.log(id, r.status, "title", d.response?.title ?? d.title, "| record status", d.response?.status ?? d.status, "| fields", fr.length);
  for (const f of fr) if (f.fx_datasource_field_uuid === "ZFFkRFpk" || /status/i.test(JSON.stringify(f.field ?? f.fx_datasource_field ?? {}))) console.log("   ", f.fx_datasource_field_uuid, "=", JSON.stringify(f.value).slice(0, 80), f.status);
}
await c.dispose(); process.exit(0);
