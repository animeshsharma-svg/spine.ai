/**
 * JOURNEY DEFAULTS — the client's own products and templates, for the journey
 * builder's "fill it in for me" values and its item / template pickers.
 *
 *   GET /api/journey-defaults?c=<company id>[&fresh=1]
 *     → { client: {id, name}, products: [{name, units}], templates: {rfq, auction, rfp},
 *         from: "live" | "model" | "none", at, problems }
 *
 * The builder used to offer made-up items ("Office chair", "Steel pipe 2 inch")
 * that no client sells, so the browser's product search found nothing and the
 * run stalled at "Please add line items to proceed" (Aanya, 5 Nov). Now the
 * names come from the client itself: the same product search and template
 * lists the create screen reads, through the client's buyer session, cached
 * ten minutes per client. When the session cannot open (VPN down, UAT busy)
 * the client's product model snapshot answers instead, and the builder says
 * where the names came from.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { RouteHandler } from "./index.js";
import { PROCOL_TEST, openClientContext } from "../executor.js";
import { loadLatestModel } from "../model/store.js";
import { DEFAULT_CLIENT } from "../../config/settings.js";

interface Product {
  name: string;
  units: string[];
}
interface Defaults {
  client: { id: number; name: string | null };
  products: Product[];
  templates: { rfq: string[]; auction: string[]; rfp: string[] };
  from: "live" | "model" | "none";
  at: string;
  problems: string[];
}

const TTL = 10 * 60_000;
const cache = new Map<number, { at: number; value: Defaults }>();
const pending = new Map<number, Promise<Defaults>>();

const imp = (rel: string) => import(pathToFileURL(join(PROCOL_TEST, "src", rel)).href);

/** Unique, non-empty names in the order the search gave them. */
function uniqueProducts(list: Array<{ name?: unknown; units?: unknown }>): Product[] {
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const p of list) {
    const name = String(p?.name ?? "").trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, units: Array.isArray(p.units) ? p.units.map(String) : [] });
  }
  return out;
}

const names = (list: Array<{ name?: unknown }>): string[] => {
  const seen = new Set<string>();
  return list.map((t) => String(t?.name ?? "").trim()).filter((n) => n && !seen.has(n) && seen.add(n));
};

async function fromLive(c: number): Promise<Defaults> {
  const problems: string[] = [];
  const client: any = await openClientContext(c);
  try {
    const resolve = await imp("catalog/resolve.ts");
    // The create screen's own search with an empty query lists the catalogue;
    // some clients answer nothing to that, so "a" (the run's own fallback) is tried next.
    let alts: any = await resolve.resolveCatalogAlternatives(client.ctx.buyerApi, "");
    if (!alts?.products?.length) alts = await resolve.resolveCatalogAlternatives(client.ctx.buyerApi, "a");
    problems.push(...(alts?.problems ?? []));
    // One search answers a page of about twenty, all from the top of the
    // alphabet. A few more letters give the picker a real spread of the catalogue.
    const more = await Promise.all(
      ["b", "c", "m", "p", "s", "t"].map((q) =>
        client.ctx.buyerApi
          .attempt("GET", `/products/search?query=${q}`)
          .then((r: any) => (r?.ok && Array.isArray(r.data?.products) ? r.data.products : []))
          .catch(() => []),
      ),
    );
    const pricing = names(alts?.pricingTemplates ?? []);
    return {
      client: { id: c, name: client.companyName ?? null },
      products: uniqueProducts([...(alts?.products ?? []), ...more.flat().map((p: any) => ({ name: p?.name, units: (Array.isArray(p?.units) ? p.units : []).filter((u: any) => u?.symbol).map((u: any) => u.symbol) }))]).slice(0, 300),
      templates: { rfq: pricing, auction: pricing, rfp: names(alts?.technicalTemplates ?? []) },
      from: "live",
      at: new Date().toISOString(),
      problems,
    };
  } finally {
    await client.dispose?.().catch(() => {});
  }
}

async function fromModel(c: number, why: string): Promise<Defaults> {
  const { model } = await loadLatestModel(c).catch(() => ({ model: null }));
  const byUse = (use: string) => names((model?.templates ?? []).filter((t) => t.useFor?.includes(use as never)));
  return {
    client: { id: c, name: model?.companyName ?? null },
    products: uniqueProducts((model?.products?.sample ?? []).filter((p) => p.usable !== false)),
    templates: { rfq: byUse("rfq"), auction: byUse("auction"), rfp: byUse("rfp") },
    from: model ? "model" : "none",
    at: model?.fetchedAt ?? new Date().toISOString(),
    problems: [why],
  };
}

async function defaultsFor(c: number, fresh: boolean): Promise<Defaults> {
  const hit = cache.get(c);
  if (!fresh && hit && Date.now() - hit.at < TTL) return hit.value;
  let p = pending.get(c);
  if (!p) {
    p = (async () => {
      const value = await fromLive(c).catch((e: Error) => fromModel(c, `could not read ${c}'s catalogue live: ${e.message}`));
      // A snapshot answer is not kept: the next ask tries the client again.
      if (value.from === "live" && value.products.length) cache.set(c, { at: Date.now(), value });
      return value;
    })().finally(() => pending.delete(c));
    pending.set(c, p);
  }
  return p;
}

export const handle: RouteHandler = async (ctx) => {
  if (ctx.path !== "/api/journey-defaults") return false;
  const c = Number(ctx.url.searchParams.get("c")) || DEFAULT_CLIENT.companyId;
  ctx.json(await defaultsFor(c, ctx.url.searchParams.get("fresh") === "1"));
  return true;
};
