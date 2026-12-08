// PO amendment testing on M3M NOIDA (tester approved QA products 30 Nov 2026): create the QA products the cases need.
// Creates each product once (by name); prints uuid + variant uuids. Never touches a product it did not create.
import "dotenv/config";
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { openClientContext } from "../../src/executor.js";
const NOS = process.argv[2];            // the NOS unit uuid
const CATEGORY = 77977;            // the "Paper" family A-4 Size Paper sits in (any family works for a test product)
const FILE = "data/evidence/poa-ti/built/qa-products.json";
const want = [
  { key: "gear", name: "QA POA-TI Gear", variants: ["Standard"] },
  { key: "shaft", name: "QA POA-TI Shaft", variants: ["Standard"] },
  { key: "bolt", name: "QA POA-TI Bolt", variants: ["M10", "M12", "M16"] },
  { key: "allInactive", name: "QA POA-TI Inactive Variants", variants: ["Only variant"] },
  { key: "mixed", name: "QA POA-TI Mixed Variants", variants: ["Active variant", "Inactive variant"] },
  { key: "inactiveProduct", name: "QA POA-TI Inactive Product", variants: ["Standard"] },
];
const have: Record<string, any> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
for (const p of want) {
  if (have[p.key]?.uuid) { console.log(p.name, "exists", have[p.key].uuid); continue; }
  const body = { name: p.name, category_id: CATEGORY, unit_ids: [/^\d+$/.test(NOS) ? Number(NOS) : NOS], quality_params: [{ name: "Description", value: "QA POA-TI test product" }], variants: p.variants.map((v) => ({ name: v, quality_params: [{ name: "Description", value: v }] })) };
  const r = await api.raw("POST", "/products", { body });
  const d: any = r.data ?? {};
  console.log(p.name, r.ok ? "CREATED" : `HTTP ${r.status} ${r.code ?? ""} ${(r.message ?? "").slice(0, 200)}`);
  if (r.ok) {
    const uuid = d.uuid ?? d.product?.uuid;
    const g = await api.raw("GET", `/products/${uuid}`);
    have[p.key] = { name: p.name, uuid, variants: ((g.data as any)?.variants ?? []).map((v: any) => ({ name: v.name, uuid: v.uuid })) };
    writeFileSync(FILE, JSON.stringify(have, null, 1));
  }
}
console.log(JSON.stringify(have, null, 1));
await c.dispose(); process.exit(0);
