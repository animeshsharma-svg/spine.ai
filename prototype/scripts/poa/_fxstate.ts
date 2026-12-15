// read-only: the state of OUR PO page record — every version with its Status / Approval Status and whether it is current,
// plus the buttons the record allows. Used for B01 / DSC-* (discard) and B05 (View Order Details).
//   npx tsx scripts/poa/_fxstate.ts <fx response uuid>
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const [uuid] = process.argv.slice(2);
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
const show = async (u: string) => {
  const r = await api.raw("GET", `/fx_responses/${u}`);
  if (!r.ok) return console.log(`  ${u}: HTTP ${r.status} ${r.code ?? ""} ${r.message ?? ""}`);
  const d: any = r.data; const hs: any[] = d.headers ?? []; const rec: any[] = (d.records ?? [])[0] ?? [];
  const col = (id: string) => rec[hs.findIndex((h: any) => (typeof h === "string" ? h : h.field_id) === id)];
  const opts = ["Draft", "In Approval", "Submitted", "Released", "Acknowledged", "On Hold", "On Hold for Revision", "Closed", "Short Closed", "Cancelled", "Under Amendment", "Superseded", "Under Sourcing Amendment"];
  const st = col("ZFFkRFpk");
  console.log(`  ${u} ${col("title") ?? ""}: Status ${st} (${opts[Number(st)] ?? "?"}), Approval ${col("UVpRRFpk") ?? "-"}, edit ${d.allowed_permissions?.is_allowed_to_edit}`);
  console.log(`    versions: ${(d.versions ?? []).map((v: any) => `v${v.version} ${v.record_uuid} ${v.status?.label}${v.is_current_version ? " (current)" : ""}`).join(" | ")}`);
  return d;
};
const d: any = await show(uuid);
for (const v of d?.versions ?? []) if (v.record_uuid !== uuid) await show(v.record_uuid);
await c.dispose(); process.exit(0);
