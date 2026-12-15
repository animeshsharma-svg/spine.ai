/**
 * FIND A COMPANY — by a few letters of its name, or by its number.
 *
 * The Home screen's first step is one box: type a name or a number. Companies used before come first (their
 * settings are already read); the rest come from Procol's UAT database, read-only. A company that was never
 * used is added by picking it: the platform signs in as its buyer, reads its settings and finds its test
 * vendors (session/environment.ts) — the tester types nothing else.
 */
import pg from "pg";
import "../executor.js"; // loads the API suite's .env (DATABASE_URL) as every other reader of Procol's database does
import { listProfiles } from "./environment.js";
import { TOKEN_CLIENTS } from "../../config/tokenClients.js";

export interface CompanyHit { id: number; name: string; /** used before: its settings are saved */ saved: boolean; profileId?: string; vendors?: number | null; users?: number; /** it has created events: a company that buys */ buys?: boolean }

let pool: pg.Pool | null = null;
async function read<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (!/^\s*(select|with)\b/i.test(sql)) throw new Error("read-only: only SELECT / WITH");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 2, statement_timeout: 8000, connectionTimeoutMillis: 5000 });
  return (await pool.query(sql, params)).rows as T[];
}

/** Buyer companies whose name has these letters (or whose number this is). Saved ones first. */
export async function searchCompanies(q: string, limit = 8): Promise<{ hits: CompanyHit[]; note?: string }> {
  const text = String(q ?? "").trim();
  const saved: CompanyHit[] = [];
  const seen = new Set<number>();
  for (const p of listProfiles()) {
    if (p.kind !== "uat" || seen.has(p.companyId)) continue;
    seen.add(p.companyId);
    saved.push({ id: p.companyId, name: p.companyName ?? p.label ?? `Company ${p.companyId}`, saved: true, profileId: p.id, vendors: p.snapshot?.vendors?.count ?? null });
  }
  // accounts on their own deployment (config/tokenClients.ts: Decathlon, Jindal Redesign…) are not in UAT's
  // company table, so they are offered from the config — picking one signs in through its own login (10 Dec)
  for (const c of TOKEN_CLIENTS) {
    if (c.hidden || seen.has(c.id)) continue;
    seen.add(c.id);
    saved.unshift({ id: c.id, name: c.name, saved: false, buys: true });
  }
  const fits = (h: CompanyHit) => !text || h.name.toLowerCase().includes(text.toLowerCase()) || String(h.id).startsWith(text);
  const hits = saved.filter(fits);
  if (!text) return { hits: hits.slice(0, limit) };
  try {
    // a company that buys: it has people on the console (user_company_mappings) — vendors-only companies rank last,
    // and a company that has created events ranks first
    const cols = `c.id, c.name, (select count(*) from user_company_mappings m where m.company_id = c.id and m.status = 1) users, exists (select 1 from event_groups eg where eg.company_id = c.id) buys`;
    const rows = /^\d+$/.test(text)
      ? await read<{ id: number; name: string; users: string; buys: boolean }>(`select ${cols} from companies c where c.id = $1`, [Number(text)])
      : await read<{ id: number; name: string; users: string; buys: boolean }>(
          `select * from (select ${cols} from companies c where c.name ilike $1 order by (c.name ilike $2) desc, c.id limit 300) x
           order by buys desc, users desc, name limit $3`,
          [`%${text}%`, `${text}%`, limit * 2],
        );
    for (const r of rows) if (!seen.has(Number(r.id))) { seen.add(Number(r.id)); hits.push({ id: Number(r.id), name: String(r.name ?? "").trim() || `Company ${r.id}`, saved: false, users: Number(r.users), buys: !!r.buys }); }
    return { hits: hits.slice(0, limit) };
  } catch (e) {
    const m = String((e as Error).message);
    return { hits: hits.slice(0, limit), note: /ENETUNREACH|ENOTFOUND|ECONN|timeout|DATABASE_URL/i.test(m) ? "I can't reach Procol's list of companies right now (is the VPN on?). Companies used before still work." : "I couldn't search the companies just now." };
  }
}
