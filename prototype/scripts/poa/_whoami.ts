// PO amendment testing (M3M NOIDA 43569): sign in through spine's client and say who we are — never prints a token
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const companyId = Number(process.argv[2] ?? 43569);
const c: any = await openClientContext(companyId);
const api = c.ctx.buyerApi;
console.log("company:", c.companyName, "| buyer user id:", c.ctx.buyerUserId, "| QA vendor:", c.ctx.vendor?.name, c.ctx.noQaVendor ?? "");
for (const p of ["/v1/user", "/users/me", "/user"]) {
  const r = await api.raw("GET", p);
  if (r.ok) { const d: any = r.data; const u = d.user ?? d.data ?? d; console.log(p, "→", u.first_name ?? u.name, "| company:", u.company?.name ?? u.company_name ?? "", "| role:", u.role ?? ""); break; }
  else console.log(p, r.status, (r.message ?? "").slice(0, 80));
}
await c.dispose();
process.exit(0);
