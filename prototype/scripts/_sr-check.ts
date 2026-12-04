// Is the GPT-6 key in, and which GPT-6 Sol model name answers? One tiny call per candidate; prints status only, never the key.
import "dotenv/config";
const base = process.env.SLINGRING_BASE_URL ?? "http://slingring.procol.tech";
const key = process.env.SLINGRING_CHAT_API_KEY;
if (!key) { console.log("SLINGRING_CHAT_API_KEY is not in prototype/.env yet"); process.exit(2); }
const m = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` } }).catch(() => null);
const ids: string[] = m?.ok ? (((await m.json()) as any).data ?? []).map((x: any) => x.id) : [];
console.log("models the key sees:", m?.status, ids.filter((x) => /GPT|EMBED/i.test(x)).join(", ") || "(none listed)");
const cands = [...new Set([process.env.SLINGRING_GPT6_MODEL, ...ids.filter((x) => /6_1_SOL|GPT_6.*SOL/i.test(x)), "HACK26_GPT_6_1_SOL", "GPT_6_1_SOL"].filter(Boolean) as string[])];
for (const model of cands) {
  const r = await fetch(`${base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify({ model, messages: [{ role: "user", content: "Reply with the single word: ready" }], max_completion_tokens: 400 }) }).catch((e) => ({ ok: false, status: String(e), text: async () => "" }) as any);
  const body = await r.text();
  let said = ""; try { said = JSON.parse(body).choices?.[0]?.message?.content ?? ""; } catch { said = body.slice(0, 160); }
  console.log(`${model}: ${r.status} ${String(said).replace(/\s+/g, " ").slice(0, 160)}`);
  if (r.ok) { console.log(`USE ${model}`); break; }
}
