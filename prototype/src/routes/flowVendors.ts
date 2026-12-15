/**
 * BUILD YOUR OWN FLOW — the open PRs and the real vendors mapped to their products (public/regression.js).
 *
 *   GET /api/flow/prs?c=<company>            the newest open PRs: number, open lines, products, mapped vendor count
 *   GET /api/flow/vendors?c=<company>&pr=<id> the real vendors mapped to that PR's products (QA vendors left out)
 *   GET /api/flow/vendors?c=<company>         no PR: the client's real vendors someone can sign in as
 *
 * Every vendor carries canSignIn — an active user linked to that vendor company, the same rule as procol-ui-tests'
 * vendorLogins — because only those can bid in a run (Aanya, 15 Dec: "now i want real vendors not qa vendors").
 *
 * Aanya + Animesh, 13 Dec 2026: a flow the tester builds may invite a FEW real vendors mapped to the product,
 * ticked by name (never Procol's whole suggested list: 67 vendors for DEMO's busiest PR products). "Mapped" is
 * Procol's own rule (common_controller_helper#get_all_audience_for_product): an active vendor of the client whose
 * active team covers the product's category or one of its parents. Read from Procol's database, SELECT only.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { RouteHandler } from "./index.js";
import { PROCOL_TEST } from "../executor.js";

/** at most this many real vendors per flow */
export const MAX_REAL_VENDORS = 5;
export const FLOW_SHEET = "your-own-flows";

const db = async () => (await import(pathToFileURL(join(PROCOL_TEST, "src", "db", "pool.ts")).href)).query as (sql: string, p?: unknown[]) => Promise<any[]>;

const OPEN_LINE = `i.status = 1 and i.product_id is not null
  and (i.quantity_requested - coalesce(i.quantity_closed, 0) - coalesce(i.quantity_in_progress, 0)) > 0`;

export interface FlowPr { id: number; prNo: string; createdOn: string; openLines: number; products: string[]; mapped: number; bidders: number }
export interface MappedVendor { name: string; code: string | null; canSignIn: boolean }

/** a vendor company someone can sign in as: an active user on an active link (procol-ui-tests vendorLogins) */
const SIGNS_IN = (v: string) => `exists (select 1 from user_company_mappings m join users u on u.id = m.user_id and u.status = 1 and coalesce(u.email, '') <> ''
                    where m.company_id = ${v}.id and m.status = 1)`;

export async function openPrsForFlows(companyId: number, limit = 20): Promise<FlowPr[]> {
  const query = await db();
  const rows = await query(
    `with prs as (
       select pr.id, coalesce(pr.data->>'prNo', pr.id::text) pr_no, to_char(pr.created_at, 'YYYY-MM-DD') created_on,
              count(distinct i.id) open_lines, array_agg(distinct p.name) products,
              array_agg(distinct c) cats
         from purchase_requests pr
         join purchase_request_items i on i.purchase_request_id = pr.id and ${OPEN_LINE}
         join products p on p.id = i.product_id
         left join product_categories pc on pc.id = p.category_id
         cross join lateral unnest(array_append(coalesce(string_to_array(pc.ancestry, '/')::int[], '{}'), p.category_id)) c
        where pr.company_id = $1 and pr.status = 1
        group by pr.id order by pr.created_at desc limit $2)
     select prs.*, (select count(distinct t.company_id)
                      from teams t
                      join buyer_seller_company_mappings b on b.dealing_with_company_id = t.company_id and b.client_company_id = $1 and b.status = 1
                      join companies v on v.id = t.company_id and v.status = 1 and v.name not like 'QA\\_Platform Vendor %'
                     where t.status = 1 and t.product_category_ids && prs.cats) mapped,
            (select count(distinct t.company_id)
                      from teams t
                      join buyer_seller_company_mappings b on b.dealing_with_company_id = t.company_id and b.client_company_id = $1 and b.status = 1
                      join companies v on v.id = t.company_id and v.status = 1 and v.name not like 'QA\\_Platform Vendor %'
                     where t.status = 1 and t.product_category_ids && prs.cats and ${SIGNS_IN("v")}) bidders
       from prs`,
    [companyId, limit],
  );
  return rows.map((r) => ({ id: Number(r.id), prNo: String(r.pr_no), createdOn: String(r.created_on), openLines: Number(r.open_lines), products: (r.products ?? []).filter(Boolean), mapped: Number(r.mapped), bidders: Number(r.bidders) }));
}

export async function mappedVendorsForPr(companyId: number, prId: number): Promise<MappedVendor[]> {
  const query = await db();
  const rows = await query(
    `with cats as (
       select distinct c
         from purchase_requests pr
         join purchase_request_items i on i.purchase_request_id = pr.id and ${OPEN_LINE}
         join products p on p.id = i.product_id
         left join product_categories pc on pc.id = p.category_id
         cross join lateral unnest(array_append(coalesce(string_to_array(pc.ancestry, '/')::int[], '{}'), p.category_id)) c
        where pr.id = $2 and pr.company_id = $1)
     select distinct v.name, b.vendor_code code, ${SIGNS_IN("v")} can_sign_in
       from teams t
       join buyer_seller_company_mappings b on b.dealing_with_company_id = t.company_id and b.client_company_id = $1 and b.status = 1
       join companies v on v.id = t.company_id and v.status = 1 and v.name not like 'QA\\_Platform Vendor %'
      where t.status = 1 and t.product_category_ids && (select array_agg(c) from cats)
      order by can_sign_in desc, v.name`,
    [companyId, prId],
  );
  return rows.map((r) => ({ name: String(r.name ?? "").trim(), code: r.code ? String(r.code) : null, canSignIn: !!r.can_sign_in })).filter((v) => v.name);
}

/** No PR chosen (any open PR, or a new event): the client's real vendors someone can sign in as, newest link first. */
export async function vendorsWithLogin(companyId: number, limit = 40): Promise<MappedVendor[]> {
  const query = await db();
  const rows = await query(
    `select v.name, max(b.vendor_code) code
       from buyer_seller_company_mappings b
       join companies v on v.id = b.dealing_with_company_id and v.status = 1 and v.name not like 'QA\\_Platform Vendor %'
      where b.client_company_id = $1 and b.status = 1 and ${SIGNS_IN("v")}
      group by v.id, v.name order by max(b.updated_at) desc nulls last limit $2`,
    [companyId, limit],
  );
  return rows.map((r) => ({ name: String(r.name ?? "").trim(), code: r.code ? String(r.code) : null, canSignIn: true })).filter((v) => v.name);
}

/**
 * The real vendors a saved flow may carry: only on the tester's own-flow sheet, at most MAX_REAL_VENDORS, and each
 * one mapped to the chosen PR's products right now. Anything else is refused with the reason (never trimmed quietly).
 */
export async function checkFlowVendors(companyId: number, prId: number, names: string[]): Promise<{ ok: string[] } | { why: string }> {
  const want = [...new Set(names.map((n) => String(n).trim()).filter(Boolean))];
  if (!want.length) return { ok: [] };
  if (want.length > MAX_REAL_VENDORS) return { why: `At most ${MAX_REAL_VENDORS} real vendors per flow — ${want.length} were ticked.` };
  // with a PR: mapped to its products; without one: a real vendor of this client someone can sign in as
  const mapped = prId ? await mappedVendorsForPr(companyId, prId) : await vendorsWithLogin(companyId, 500);
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const known = new Map(mapped.map((v) => [norm(v.name), v.name]));
  const bad = want.filter((n) => !known.has(norm(n)));
  if (bad.length) return { why: prId ? `Not mapped to this PR's products: ${bad.join(", ")}.` : `Not a vendor of this company that anyone can sign in as: ${bad.join(", ")}.` };
  return { ok: want.map((n) => known.get(norm(n))!) };
}

export const handle: RouteHandler = async (ctx) => {
  if (!ctx.path.startsWith("/api/flow/")) return false;
  const sp = ctx.url.searchParams;
  const companyId = Number(sp.get("c")) || 198678;
  try {
    if (ctx.path === "/api/flow/prs") return ctx.json({ prs: await openPrsForFlows(companyId), max: MAX_REAL_VENDORS }), true;
    if (ctx.path === "/api/flow/vendors") {
      const pr = Number(sp.get("pr"));
      return ctx.json({ vendors: pr ? await mappedVendorsForPr(companyId, pr) : await vendorsWithLogin(companyId), max: MAX_REAL_VENDORS }), true;
    }
  } catch (e) {
    // the VPN, or the database: said, never filled with a guess
    return ctx.json({ why: `Procol's database did not answer (${(e as Error).message.slice(0, 120)}). Is the VPN on?` }, 503), true;
  }
  return false;
};
