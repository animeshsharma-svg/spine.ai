// how much of the gateway allowance is used? prints spend / limit / reset only — never a key. Both keys when both are set.
import "dotenv/config";
import { AI } from "../config/settings.js";
// the gateway address: env first, then the app's own settings, then the default
const base = (process.env.SLINGRING_BASE_URL ?? String((AI as any).slingring?.baseUrl ?? (AI as any).slingring?.baseURL ?? "") ?? "").replace(/\/+$/, "").replace(/\/v1$/, "") || "http://slingring.procol.tech";
for (const v of ["SLINGRING_CHAT_API_KEY", "SLINGRING_API_KEY"]) {
  const key = process.env[v];
  if (!key) { console.log(v, "— not set"); continue; }
  for (const p of ["/key/info"]) {
    try {
      const r = await fetch(base + p, { headers: { Authorization: `Bearer ${key}` } });
      const j: any = await r.json().catch(() => ({}));
      const i = j.info ?? j;
      console.log(v, p, r.status, JSON.stringify({ spend: i.spend, max_budget: i.max_budget, budget_duration: i.budget_duration, budget_reset_at: i.budget_reset_at, models: i.models, error: j.error?.message?.slice?.(0, 160) ?? (typeof j.error === "string" ? j.error.slice(0, 160) : undefined) }));
    } catch (e) { console.log(v, p, "unreachable:", (e as Error).message); }
  }
}
