// set one of OUR QA POA-TI products to a status (in_active / active) — refuses any product not named "QA POA-TI …"
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const [uuid, status, realName] = process.argv.slice(2);
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
const g = await api.raw("GET", `/products/${uuid}`);
const p: any = g.data;
if (!g.ok || !/^qa poa-ti/i.test(String(p?.name ?? ""))) { console.log("refusing: not a QA POA-TI product", p?.name); process.exit(1); }
const r = await api.raw("PATCH", `/products/${uuid}`, { body: { name: realName ?? p.name, category_id: 77977, unit_ids: [14218], status } });
const after = await api.raw("GET", `/products/${uuid}`);
console.log(p.name, "→", r.ok ? "OK" : `HTTP ${r.status} ${r.code ?? ""} ${r.message ?? ""}`, "| now:", (after.data as any)?.status, "| variants:", JSON.stringify(((after.data as any)?.variants ?? []).map((v: any) => v.name)));
await c.dispose(); process.exit(0);
