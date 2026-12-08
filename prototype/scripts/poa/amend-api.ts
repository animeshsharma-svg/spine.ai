// PO amendment testing (M3M NOIDA): send the amendment / discard requests exactly as the screen would, on OUR OWN PO only.
//   npx tsx scripts/poa/amend-api.ts amend <orderId> '<json body>'     POST /orders/<uuid>/sourcing_amendment
//   npx tsx scripts/poa/amend-api.ts discard <orderId>                POST /orders/<uuid>/discard_sourcing_amendment
// Refuses any order id at or below the SET-002 baseline (24513) — those are not ours.
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const argv = process.argv.slice(2);
const allowExisting = argv.includes("--allow-existing"); // tester's approval (1 Dec 2026): amend an existing event-sourced PO, then discard at once
const [what, idArg, bodyJson] = argv.filter((a) => a !== "--allow-existing");
const id = Number(idArg);
if (!(id > 24513) && !allowExisting) { console.log(`refusing: order ${id} is not ours (baseline 24513) — pass --allow-existing only with the tester's approval`); process.exit(1); }
const company = Number(process.env.POA_COMPANY ?? 43569); // POA_COMPANY=198678 only for the setting-OFF check on PROCOL DEMO (tester approved)
const c: any = await openClientContext(company);
const uuid = encodeProcolId(id);
const path = what === "discard" ? `/orders/${uuid}/discard_sourcing_amendment` : `/orders/${uuid}/sourcing_amendment`;
const body = bodyJson ? JSON.parse(bodyJson) : {};
const r = await c.ctx.buyerApi.raw("POST", path, { body });
console.log(JSON.stringify({ request: { path, body }, ok: r.ok, status: r.status, code: r.code, message: r.message, data: r.ok ? r.data : (r.data as any) }, null, 1).slice(0, 2500));
await c.dispose(); process.exit(0);
