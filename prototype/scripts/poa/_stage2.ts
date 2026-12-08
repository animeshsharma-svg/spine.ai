// STG-002 / CLN-004: call add-stage through the API the way the screen does ({event_group_uuid, rfx_mode}) as the M3M buyer.
//   npx tsx scripts/poa/_stage2.ts <label>:<event group id>:<round id> ...   (is_add_new_stage_allowed must already be ON)
import "dotenv/config";
import { config as loadEnv } from "dotenv";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
import { currentValue } from "../../src/checks/companySettings.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
console.log("is_add_new_stage_allowed:", JSON.stringify(await currentValue(43569, "is_add_new_stage_allowed")));
for (const arg of process.argv.slice(2)) {
  const [label, eg, tr] = arg.split(":");
  const r = await api.raw("POST", `/v1/trade/${encodeProcolId(Number(tr))}/add_new_stage_in_live_event`, { body: { event_group_uuid: encodeProcolId(Number(eg)), rfx_mode: "rfq" } });
  console.log(`${label} → status ${r.status} code ${r.code ?? ""} message ${JSON.stringify(r.message ?? "")} data ${JSON.stringify(r.data ?? "").slice(0, 200)}`);
}
await c.dispose?.();
process.exit(0);
