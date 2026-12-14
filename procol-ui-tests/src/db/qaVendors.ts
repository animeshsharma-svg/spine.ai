import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The client's own QA TEST vendors — the only vendors a browser run may invite.
 *
 * Inviting a vendor mails its people (the invitation, later one-time codes).
 * The invite step used to type "a" into the vendor search and take the first
 * match, or keep whatever audience the product pre-filled — real suppliers.
 * QA vendors are companies with an ACTIVE buyer link whose active member is a
 * verified qa_…@example.com user (a reserved domain: nothing is delivered).
 * Same rule as the API framework (procol test/src/flows/vendors.ts).
 *
 * Read-only (SELECT). [] when the client has none or the database is unreachable.
 */
let pool: Pool | null = null;
function db(): Pool | null {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) return null;
  if (!pool) {
    pool = new Pool({ connectionString, ssl: { rejectUnauthorized: false }, max: 2, connectionTimeoutMillis: 10_000, query_timeout: 30_000 });
    // a dropped idle connection must not crash the browser run (Node kills the process on an unhandled 'error')
    pool.on("error", (e) => console.warn(`[qa-vendors-db] idle connection dropped: ${e.message}`));
  }
  return pool;
}

/**
 * Whether a browser run uses the vendors already on the event.
 *
 * On by default since 2026-10-08, Aanya's call ("use the vendors in the
 * event"), made knowing what it means: the vendors on the event get the
 * invitation emails, and a bid step asks the portal for a one-time code (an
 * email to that vendor) and signs in and bids as that vendor. The QA-only
 * mode below — only qa_…@example.com vendors, everything pre-filled removed —
 * comes back with SPINE_QA_VENDORS_ONLY=1.
 */
export function allowRealVendors(): boolean {
  if (process.env.SPINE_QA_VENDORS_ONLY === "1") return false;
  // A company the tester approved for QA vendors only (prototype/config/qa-workspaces.json) never uses real ones
  // (18 Nov 2026, Amity University 55379).
  const cid = Number(process.env.COMPANY_ID) || 0;
  if (!cid) return true;
  try {
    const file = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "prototype", "config", "qa-workspaces.json");
    const j = JSON.parse(readFileSync(file, "utf8"));
    return !(j.approved ?? []).some((a: any) => Number(a.companyId) === cid && a.qaVendorsOnly !== false);
  } catch {
    return true;
  }
}

/**
 * REAL VENDORS THE TESTER NAMED FOR THIS ONE RUN (Aanya + Animesh, 13 Dec 2026): a "Build your own flow" case may
 * invite a few vendors mapped to its PR's product, ticked by name in the builder. The server hands their exact names
 * in SPINE_ALLOWED_VENDORS (one per line). They may be invited and may be on the published event; nobody ever signs
 * in as them (allowRealVendors() stays false on a QA-only company, so the bids stay on QA vendors).
 */
export function allowedRealVendors(): string[] {
  return (process.env.SPINE_ALLOWED_VENDORS ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
}

/** The exact name (case and spaces aside) — never a part of it: "ABC" must not let "ABC Traders" through. */
export function isAllowedRealVendor(name: string, allowed: string[] = allowedRealVendors()): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const n = norm(name);
  return !!n && allowed.some((a) => norm(a) === n);
}

const vendorLoginCache = new Map<number, Array<{ name: string; email: string }>>();

/**
 * Every vendor of this client that has someone to sign in as, with that
 * person's email: the companies with an active buyer link and an active
 * user. The bid step matches these against the names on the event's
 * participant chips. Read-only (SELECT). [] when the database is unreachable.
 */
export async function vendorLogins(companyId?: number): Promise<Array<{ name: string; email: string }>> {
  const id = companyId ?? Number(process.env.COMPANY_ID);
  if (!id) return [];
  if (vendorLoginCache.has(id)) return vendorLoginCache.get(id)!;
  const pg = db();
  if (!pg) return [];
  const sql = `select distinct on (c.id) c.name, u.email
                 from companies c
                 join buyer_seller_company_mappings b on b.dealing_with_company_id = c.id and b.client_company_id = $1 and b.status = 1
                 join user_company_mappings m on m.company_id = c.id and m.status = 1
                 join users u on u.id = m.user_id and u.status = 1 and coalesce(u.email, '') <> ''
                where c.status = 1
                order by c.id, u.email_verified desc nulls last, u.id`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const rows = (await pg.query<{ name: string; email: string }>(sql, [id])).rows.map((r) => ({ name: r.name, email: r.email }));
      vendorLoginCache.set(id, rows);
      return rows;
    } catch {
      /* one retry: a dropped idle connection must not read as "no vendor" */
    }
  }
  return [];
}

const cache = new Map<number, string[]>();

export async function qaVendorNames(companyId?: number): Promise<string[]> {
  const id = companyId ?? Number(process.env.COMPANY_ID);
  if (!id) return [];
  if (cache.has(id)) return cache.get(id)!;
  const pg = db();
  if (!pg) return [];
  const sql = `select distinct on (c.id) c.name
                 from companies c
                 join buyer_seller_company_mappings b on b.dealing_with_company_id = c.id and b.client_company_id = $1 and b.status = 1
                 join user_company_mappings m on m.company_id = c.id and m.status = 1
                 join users u on u.id = m.user_id and u.status = 1 and u.email_verified = 1
                where c.status = 1 and u.email ilike 'qa\\_%@example.com'
                order by c.id`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const names = (await pg.query<{ name: string }>(sql, [id])).rows.map((r) => r.name);
      cache.set(id, names);
      return names;
    } catch {
      /* one retry: a dropped idle connection must not read as "no QA vendor" */
    }
  }
  return [];
}

const logins = new Map<number, Array<{ name: string; email: string }>>();

/**
 * The client's QA vendors with the address each one signs in with
 * (qa_…@example.com), in the same order as qaVendorNames — so the vendor a bid
 * step signs in as is one the invite step put on the event. Read-only (SELECT).
 * [] when the client has none or the database is unreachable.
 */
export async function qaVendorLogins(companyId?: number): Promise<Array<{ name: string; email: string }>> {
  const id = companyId ?? Number(process.env.COMPANY_ID);
  if (!id) return [];
  if (logins.has(id)) return logins.get(id)!;
  const pg = db();
  if (!pg) return [];
  const sql = `select distinct on (c.id) c.name, u.email
                 from companies c
                 join buyer_seller_company_mappings b on b.dealing_with_company_id = c.id and b.client_company_id = $1 and (b.status = 1 or c.name = any($2))
                 join user_company_mappings m on m.company_id = c.id and m.status = 1
                 join users u on u.id = m.user_id and u.status = 1 and (u.email_verified = 1 or c.name = any($2))
                where c.status = 1 and (u.email ilike 'qa\\_%@example.com' or (c.name = any($2) and u.email ilike '%@procol.in'))
                order by c.id, (u.email ilike 'qa\\_%') desc, u.email`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const rows = (await pg.query<{ name: string; email: string }>(sql, [id, namedTestVendors(id)])).rows.map((r) => ({ name: r.name, email: r.email }));
      logins.set(id, rows);
      return rows;
    } catch {
      /* one retry: a dropped idle connection must not read as "no QA vendor" */
    }
  }
  return [];
}

/**
 * The shared Procol test vendors a tester named for a company that has no qa_…@example.com vendor
 * (qa-workspaces.json "testVendors" — DLF Hospitality's Demo1…Demo11, 24 Nov 2026): signed in with their
 * procol.in login, never a real supplier of that company. Exact names only.
 */
export function namedTestVendors(cid: number): string[] {
  try {
    const file = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "prototype", "config", "qa-workspaces.json");
    const j = JSON.parse(readFileSync(file, "utf8"));
    const a = (j.approved ?? []).find((x: any) => Number(x.companyId) === cid);
    return Array.isArray(a?.testVendors) ? a.testVendors.map(String) : [];
  } catch {
    return [];
  }
}

/** The same vendor, as the case names it and as Procol shows it: Procol adds the vendor's number after the name
 *  ("QA_Platform Vendor 1" is shown as "QA_Platform Vendor 1 1790820862139"). The tail must be that number alone, so
 *  "Vendor 1" never matches "Vendor 10" (14 Dec, FLOW-M3WWET: both vendors on the event, the run said "could not be added"). */
export function sameVendorName(a: string, b: string): boolean {
  const x = a.trim().replace(/\s+/g, " ").toLowerCase();
  const y = b.trim().replace(/\s+/g, " ").toLowerCase();
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  return long.startsWith(short + " ") && /^\d{6,}$/.test(long.slice(short.length + 1));
}

/** True when this participant name is one of the client's QA vendors. */
export function isQaVendorName(name: string, qaNames: string[]): boolean {
  const n = name.trim().toLowerCase();
  // A blank name is "included" in every string; it must match nothing, or a
  // vendor company with no name would stand in for any vendor on the event.
  if (!n) return false;
  return qaNames.some((raw) => {
    const q = raw.trim().toLowerCase();
    return !!q && (n.includes(q) || q.includes(n));
  });
}

export class NoQaVendorError extends Error {
  constructor(companyId?: number) {
    super(
      `No QA test vendor for this client${companyId ? ` (${companyId})` : ""} — real suppliers are never invited. ` +
        `Create QA vendors for it first, or leave SPINE_QA_VENDORS_ONLY unset to use the event's own vendors.`,
    );
    this.name = "NoQaVendorError";
  }
}

export async function closeQaVendorDb(): Promise<void> {
  await pool?.end().catch(() => {});
  pool = null;
}
