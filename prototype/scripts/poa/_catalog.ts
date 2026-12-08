// what spine's client resolves as M3M NOIDA's catalogue / templates (read-only)
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const c: any = await openClientContext(43569);
console.log(JSON.stringify({ catalog: c.ctx.catalog, evaluator: c.ctx.evaluatorUuid ? "found" : "none" }, null, 1));
const api = c.ctx.buyerApi;
for (const p of ["/templates?template_type=pricing", "/buyer_hubs", "/v1/currencies"]) {
  const r = await api.raw("GET", p);
  console.log(p, r.ok ? JSON.stringify(r.data).slice(0, 600) : `${r.status} ${r.message?.slice(0, 100)}`);
}
await c.dispose(); process.exit(0);
