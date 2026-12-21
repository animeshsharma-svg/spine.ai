import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PROCOL_TEST } from "../executor.js";
import { encodeId } from "./procolIds.js";

/**
 * THE VENDORS PROCOL ITSELF INVITES TO AN EVENT, AND WHICH OF THEM BID.
 *
 * Aanya, 2026-10-09: an API journey bids as the vendors invited to its event,
 * never as QA test vendors — and the invite is Procol's own suggestion for the
 * product, the list the create screen pre-fills (`/companies/audience_for_product`).
 * That list can be long (160 vendors for one product on PROCOL DEMO), and
 * every vendor on it gets Procol's invitation email. The bidders are the first
 * of them with a user who can sign in, found read-only in Procol's database.
 * SPINE_QA_VENDORS_ONLY=1 keeps the QA-only journey.
 */
const imp = (rel: string) => import(pathToFileURL(join(PROCOL_TEST, "src", rel)).href);

/**
 * QA-only: SPINE_QA_VENDORS_ONLY=1, or a company the tester approved for QA vendors only (config/qa-workspaces.json
 * "qaVendorsOnly": true). 18 Nov 2026: an Amity University build without the env went to 8 of Amity's own vendors and
 * bid as two of them — a company approved for QA vendors never gets the suggested (real) audience, whatever the env.
 */
export function qaVendorsOnly(companyId?: number | null): boolean {
  if (process.env.SPINE_QA_VENDORS_ONLY === "1") return true;
  return !!companyId && qaOnlyCompanies().includes(Number(companyId));
}

export function qaOnlyCompanies(): number[] {
  try {
    const j = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "config", "qa-workspaces.json"), "utf8"));
    return (j.approved ?? []).filter((a: any) => a.qaVendorsOnly !== false).map((a: any) => Number(a.companyId)).filter(Boolean);
  } catch {
    return [];
  }
}

/** A QA test vendor's login: these never bid in event-vendor mode. */
export const QA_LOGIN = /^qa_[a-z0-9_.-]+@example\.(com|org|net)$/i;

export interface SuggestedVendor {
  uuid: string;
  name: string;
}

/** Procol's suggested audience for these products — what the create screen pre-fills. */
export async function suggestedAudience(buyerApi: any, productUuids: string[]): Promise<SuggestedVendor[]> {
  const ids = [...new Set(productUuids.filter(Boolean))];
  if (!ids.length) return [];
  const r: any = await buyerApi.get(`/companies/audience_for_product?product_uuids=[${ids.join(",")}]`);
  const list: any[] = r?.companies ?? r?.data?.companies ?? [];
  return list.filter((c) => c?.uuid).map((c) => ({ uuid: String(c.uuid), name: String(c.name ?? "").trim() }));
}

/** This client's vendors that have an active user with an email, by lower-cased company name (read-only). */
export async function vendorLoginsByName(companyId: number): Promise<Map<string, string>> {
  const { query } = await imp("db/pool.ts");
  const rows: Array<{ name: string; email: string }> = await query(
    `select distinct on (c.id) c.name, u.email
       from companies c
       join buyer_seller_company_mappings b on b.dealing_with_company_id = c.id and b.client_company_id = $1 and b.status = 1
       join user_company_mappings m on m.company_id = c.id and m.status = 1
       join users u on u.id = m.user_id and u.status = 1 and coalesce(u.email, '') <> ''
      where c.status = 1
      order by c.id, u.email_verified desc nulls last, u.id`,
    [companyId],
  );
  const out = new Map<string, string>();
  for (const r of rows) {
    const k = String(r.name ?? "").trim().toLowerCase();
    if (k && !out.has(k)) out.set(k, r.email);
  }
  return out;
}

/** One vendor company of this client, with ITS OWN login (null when it has no active user). */
export interface ClientVendor {
  id: number;
  uuid: string;
  name: string;
  email: string | null;
}

/**
 * This client's vendors with these names, each company with its own login (read-only). "Search and add by name"
 * on the create screen searches every vendor the client deals with, not only Procol's suggestion for the
 * product. Matching by company, not by name: 15 Dec, PROCOL DEMO has six companies called m3m/M3M; the
 * suggestion offered one (mapping not active) and the name-keyed login belonged to another, so the bid was
 * refused "You are not allowed to view this event".
 */
export async function clientVendorsNamed(companyId: number, names: string[]): Promise<ClientVendor[]> {
  const wanted = [...new Set(names.map((n) => n.trim().toLowerCase()).filter(Boolean))];
  if (!wanted.length) return [];
  const { query } = await imp("db/pool.ts");
  const rows: Array<{ id: number; name: string; email: string | null }> = await query(
    `select c.id, c.name,
            (select u.email from user_company_mappings m join users u on u.id = m.user_id and u.status = 1 and coalesce(u.email, '') <> ''
              where m.company_id = c.id and m.status = 1 order by u.email_verified desc nulls last, u.id limit 1) as email
       from companies c
       join buyer_seller_company_mappings b on b.dealing_with_company_id = c.id and b.client_company_id = $1 and b.status = 1
      where c.status = 1 and lower(trim(c.name)) = any($2::text[])
      order by c.id`,
    [companyId, wanted],
  );
  return rows.map((r) => ({ id: Number(r.id), uuid: encodeId(Number(r.id)), name: String(r.name).trim(), email: r.email ?? null }));
}
