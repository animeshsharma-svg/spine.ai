// One-off: read / switch is_tie_bid_allowed on PROCOL DEMO's template 2804 through the app (approved by the tester 24 Nov 2026).
import { appendFileSync } from "node:fs";
import { openClientContext } from "../src/executor.js";
import { encodeProcolId } from "../src/checks/biddingMatrix.js";
const TPL = encodeProcolId(2804);
const [mode, val] = process.argv.slice(2);
const client = await openClientContext(198678);
try {
  const api = client.ctx.buyerApi;
  const read = async () => {
    const all: any[] = await api.get("/custom_configuration/fetch_configs", { params: { item_type: "Template", uuid: TPL } });
    const c = (all ?? []).find((x: any) => x.config_key === "is_tie_bid_allowed");
    return c ? { value: c.value, name: c.name, locked: c.locked } : "not listed";
  };
  console.log("before:", JSON.stringify(await read()));
  if (mode === "set") {
    const value = val === "true";
    const r: any = await api.post("/custom_configuration/update_or_create", { body: { config_key: "is_tie_bid_allowed", item_type: "Template", uuid: TPL, modifications: { value } } });
    console.log("saved:", JSON.stringify({ id: r?.id, key: r?.config_key, mod: r?.modifications }));
    appendFileSync("data/setting-changes.jsonl", JSON.stringify({ at: new Date().toISOString(), companyId: 198678, template: 2804, key: "is_tie_bid_allowed", to: value, caseId: "PB-61 live repro" }) + "\n");
    console.log("after:", JSON.stringify(await read()));
  }
} finally {
  await client.dispose().catch(() => {});
}
