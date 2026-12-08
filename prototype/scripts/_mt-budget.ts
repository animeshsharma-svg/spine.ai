// how much of the gateway allowance is used? prints spend / limit / reset only — never the key
import "dotenv/config";
import { AI } from "../config/settings.js";
const base = String((AI as any).slingring.baseUrl ?? (AI as any).slingring.baseURL ?? "").replace(/\/+$/, "").replace(/\/v1$/, "");
const key = process.env[(AI as any).slingring.apiKeyEnvVar] ?? "";
for (const p of ["/key/info", "/user/info"]) {
  try {
    const r = await fetch(base + p, { headers: { Authorization: `Bearer ${key}` } });
    const j: any = await r.json().catch(() => ({}));
    const i = j.info ?? j.user_info ?? j;
    console.log(p, r.status, JSON.stringify({ spend: i.spend, max_budget: i.max_budget, budget_duration: i.budget_duration, budget_reset_at: i.budget_reset_at, error: j.error?.message?.slice?.(0, 120) }));
  } catch (e) { console.log(p, "failed", (e as Error).message.slice(0, 120)); }
}
process.exit(0);
