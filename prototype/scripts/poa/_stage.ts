// STG-002 / STG-003 / CLN-004 on M3M NOIDA: switch "Add new stage" (is_add_new_stage_allowed) ON, try add-stage on
// the given rounds, switch it back to what it was. Tester's yes: 2 Dec 2026 ("you can switch the settings").
//   npx tsx scripts/poa/_stage.ts <label>:<event group id>:<round id> ...
import "dotenv/config";
import { config as loadEnv } from "dotenv";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
import { currentValue } from "../../src/checks/companySettings.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const KEY = "is_add_new_stage_allowed";
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
const before = await currentValue(43569, KEY);
console.log("before:", JSON.stringify(before));
const set = async (value: unknown) => {
  const r = await api.raw("POST", "/custom_configuration/update_or_create", { body: { config_key: KEY, item_type: "Company", modifications: { value } } });
  console.log(`set ${KEY}=${JSON.stringify(value)} →`, r.status, r.code ?? "", r.message ?? "", JSON.stringify(r.data?.modifications ?? ""));
};
try {
  await set(true);
  for (let i = 0; i < 15 && (await currentValue(43569, KEY)).value !== true; i++) await new Promise((r) => setTimeout(r, 2000));
  console.log("now:", JSON.stringify(await currentValue(43569, KEY)));
  for (const arg of process.argv.slice(2)) {
    const [label, eg, tr] = arg.split(":");
    for (const prefix of ["/trade", "/v1/trade"]) {
      const r = await api.raw("POST", `${prefix}/${encodeProcolId(Number(tr))}/add_new_stage_in_live_event`, { body: { event_group_id: encodeProcolId(Number(eg)) } });
      console.log(`${label} ${prefix} → status ${r.status} code ${r.code ?? ""} message ${JSON.stringify(r.message ?? "")} data ${JSON.stringify(r.data ?? "").slice(0, 200)}`);
      if (r.status !== 404) break;
    }
  }
} finally {
  await set(before.value ?? false);
  for (let i = 0; i < 15 && JSON.stringify((await currentValue(43569, KEY)).value) !== JSON.stringify(before.value ?? false); i++) await new Promise((r) => setTimeout(r, 2000));
  console.log("restored:", JSON.stringify(await currentValue(43569, KEY)));
  await c.dispose();
}
process.exit(0);
