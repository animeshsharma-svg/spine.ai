// discard one of OUR draft award proposals (left empty by a failed API award) — refuses anything not a draft
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const [uuid] = process.argv.slice(2);
const c: any = await openClientContext(43569);
const r = await c.ctx.buyerApi.raw("POST", "/proposal/discard_draft_proposal", { body: { proposal_id: /^\d+$/.test(uuid) ? Number(uuid) : uuid } });
console.log("discard draft proposal", uuid, r.ok ? "OK" : `HTTP ${r.status} ${r.code ?? ""} ${r.message ?? ""}`);
await c.dispose(); process.exit(0);
