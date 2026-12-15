// PO amendment retest: several Amend requests (refusal checks) in a row, each printed as  label → status code message (+details).
// Any probe answered 200 made a draft: it is printed loudly so the caller discards it.
//   npx tsx scripts/poa/_chk.ts '<json [{"label","company"?,"order","body"}]>'
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const probes: any[] = JSON.parse(process.argv[2]);
const clients: Record<number, any> = {};
for (const p of probes) {
  const company = Number(p.company ?? 43569);
  if (company === 43569 && !(Number(p.order) > 24513)) { console.log(`${p.label}: REFUSED (order not ours)`); continue; }
  if (company === 198678 && Number(p.order) !== 21227) { console.log(`${p.label}: REFUSED (only the approved DEMO order 21227)`); continue; }
  try { clients[company] ??= await openClientContext(company); } catch (e: any) { console.log(`${p.label}: could not sign in to company ${company} — ${String(e?.message ?? e).split("\n")[0].slice(0, 120)}`); continue; }
  const r = await clients[company].ctx.buyerApi.raw("POST", `/orders/${encodeProcolId(Number(p.order))}/sourcing_amendment`, { body: p.body });
  const e: any = (r.data as any)?.error ?? {};
  const extra = Object.fromEntries(Object.entries(e).filter(([k]) => !["code", "message"].includes(k)));
  console.log(`${p.label}: ${r.status} ${r.code ?? ""} ${r.message ?? ""}${Object.keys(extra).length ? " | " + JSON.stringify(extra).slice(0, 220) : ""}${r.ok ? `  <<< DRAFT MADE: ${(r.data as any)?.uuid}` : ""}`);
}
for (const c of Object.values(clients)) await c.dispose();
process.exit(0);
