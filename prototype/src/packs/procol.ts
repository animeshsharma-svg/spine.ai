/**
 * What the feature packs do on Procol, each as the console does it (the same requests the screens send), in words.
 * Buyer side through the pack's buyer session; vendor side as the named test vendor; SELECT only on Procol's database.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import * as XLSX from "xlsx";
import { PROCOL_TEST } from "../executor.js";
import { runEventJourney } from "../checks/eventJourney.js";
import { journeyPlan } from "../checks/journeyModel.js";
import { decodeId, encodeId } from "../checks/procolIds.js";
import { qaVendorsFor } from "../checks/matrixVendors.js";
import { PackNotRun, type PackCtx, type Reply } from "./core.js";

const imp = (rel: string) => import(pathToFileURL(join(PROCOL_TEST, "src", rel)).href);
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const nowSec = () => Math.floor(Date.now() / 1000);
export async function dbQuery(sql: string, params: unknown[] = []): Promise<any[]> {
  if (!/^\s*select\b/i.test(sql)) throw new Error("SELECT only");
  const { query } = await imp("db/pool.ts");
  return query(sql, params);
}

export interface Vendor { name: string; companyUuid: string; companyId: number; email: string; price?: number }
export interface Line { lineItemUuid: string; productUuid: string; qualityUuid: string; locationUuid: string; unit: string; qty: number; tradeProduct: { trade_product_uuid: string; trade_product_id: number; trade_product_category_uuid: string; product_id: number; product_code: string } }
export interface Built {
  key: string;
  title: string;
  ref: string;
  eventGroupUuid: string;
  egId: number;
  stageUuid: string;
  tradeId: number;
  vendors: Vendor[];
  line?: Line;
  /** the stage's clock as built */
  bidEnd: number;
  evalEnd: number;
  prices: number[];
}

export interface BuildSpec {
  key: string;
  title: string;
  /** the vendors by name, in bidding order; each quotes its price per unit (a missing price = invited, no quote) */
  vendors: string[];
  prices: number[];
  quantity?: number;
  /** bidding window in minutes (the pack ends it early by API) */
  minutes?: number;
  /** evaluation time in minutes after the bid end */
  evalMinutes?: number;
  type?: "rfq" | "auction";
  sell?: boolean;
  /** the product to buy (the catalog's first otherwise) */
  productUuid?: string; productQualityUuid?: string;
  /** the company to build on (the pack's by default) */
  companyId?: number;
  templateUuid?: string;
  lockQuote?: boolean;
}

/** DLF's shared test vendors by name (procol.in logins), or a company's own QA_Platform vendors (qa_…@example.com). */
export async function vendorsByName(companyId: number, names: string[], buyerApi?: any): Promise<Vendor[]> {
  if (companyId === 43386) {
    const ALLOWED = /^Demo(1|2|3|4|6|10|11)$/;
    for (const n of names) if (!ALLOWED.test(n)) throw new PackNotRun(`${n} is not one of DLF's shared test vendors (Demo1/2/3/4/6/10/11) — the pack never invites a real vendor.`);
    const rows = await dbQuery(
      `select c.id, c.name, min(u.email) as email from companies c
         join buyer_seller_company_mappings b on b.dealing_with_company_id = c.id and b.client_company_id = $1
         join user_company_mappings m on m.company_id = c.id and m.status = 1
         join users u on u.id = m.user_id and u.status = 1 and u.email like '%@procol.in'
        where c.name = any($2) group by c.id, c.name`,
      [companyId, names],
    );
    return names.map((n) => {
      const r = rows.find((x) => x.name === n);
      if (!r) throw new PackNotRun(`${n}: no active procol.in login on DLF's vendor list.`);
      return { name: n, companyUuid: encodeId(Number(r.id)), companyId: Number(r.id), email: String(r.email) };
    });
  }
  // spine's own record of the company's QA vendors, else the ones on Procol's vendor list (qa_…@example.com logins)
  const qa: any[] = await qaVendorsFor(companyId, buyerApi, Math.max(4, names.length)).catch(() => []);
  const usable = qa.filter((v) => /^qa_.*@example\.com$/i.test(String(v.email ?? "")));
  if (usable.length < names.length) throw new PackNotRun(`${companyId} has ${usable.length} QA test vendor(s) that can sign in; this case needs ${names.length}.`);
  return names.map((n, i) => ({ name: String(usable[i].name ?? usable[i].vendorName ?? `QA vendor ${i + 1}`), companyUuid: String(usable[i].vendorCompanyUuid), companyId: Number(usable[i].vendorCompanyId) || (decodeId(String(usable[i].vendorCompanyUuid)) ?? 0), email: String(usable[i].email) }));
}

/** A vendor's own API session (the supplier app's login), for the named test vendor only. */
export async function vendorSession(ctx: PackCtx, v: Vendor, companyId = ctx.companyId): Promise<any> {
  const ok = companyId === 43386 ? /^Demo(1|2|3|4|6|10|11)$/.test(v.name) && /@procol\.in$/.test(v.email) : /^qa_.*@example\.com$/i.test(v.email);
  if (!ok) throw new PackNotRun(`refusing to sign in as ${v.name}: only the company's test vendors.`);
  const key = `vendorApi:${companyId}:${v.email}`;
  const have = ctx.state.values[key];
  if (have && Date.now() - have.at < 40 * 60_000) return have.api;
  const [{ authenticate }, { CONFIG }, { ApiClient }] = await Promise.all([imp("auth/login.ts"), imp("config.ts"), imp("api/client.ts")]);
  // a sign-in that fails once (the OTP service, the login limit) is tried again after 20 s; a second failure is Not run, never a product fail
  let login: any;
  for (let i = 0; i < 2 && !login; i++) { login = await authenticate({ ...CONFIG.identities.vendor, email: v.email, tenantCompanyId: companyId }).catch((e: Error) => { if (i === 0) { ctx.line(`  … ${v.name}'s sign-in failed (${e.message.slice(0, 80)}); trying again in 20 s`); return undefined; } throw new PackNotRun(`${v.name} could not sign in to the supplier app (${e.message.slice(0, 120)}) — the case could not be judged; run it again`); }); if (!login) await sleep(20_000); }
  const api = await ApiClient.create(login, { baseURL: CONFIG.baseURL, appVersion: login.appVersion, identity: "vendor", companyId });
  ctx.state.values[key] = { api, at: Date.now() };
  ctx.line(`  signed in to the supplier app as ${v.name} (${v.email.replace(/^(..).*(@.*)$/, "$1…$2")}).`);
  return api;
}

/**
 * Build the event the way a tester would set it up: an RFQ (or auction) sent ONLY to the named test vendors, each
 * of whom signs in and quotes its own price. Through the event journey (the console's own requests), recorded as
 * one step with the journey's lines; the built event is kept in the pack's state under spec.key.
 */
export async function buildEvent(ctx: PackCtx, spec: BuildSpec): Promise<Built> {
  const companyId = spec.companyId ?? ctx.companyId;
  const client = companyId === ctx.companyId ? ctx.client : await (await import("./core.js")).buyerClient(companyId);
  const vendors = await vendorsByName(companyId, spec.vendors, client.ctx.buyerApi);
  const bidders = vendors.filter((_, i) => spec.prices[i] !== undefined && spec.prices[i] !== null);
  const idle = vendors.filter((_, i) => spec.prices[i] === undefined || spec.prices[i] === null);
  const prices = spec.prices.filter((p) => p !== undefined && p !== null) as number[];
  ctx.note(`Build “${spec.title}” on ${companyId === ctx.companyId ? ctx.companyName : companyId}: ${spec.type === "auction" ? "an auction" : "an RFQ"} to ${vendors.map((v) => v.name).join(", ")}${bidders.length ? `; quotes ${bidders.map((v, i) => `${v.name} ₹${prices[i]}`).join(", ")}` : ""}`, "");
  const [first, ...rest] = bidders.length ? bidders : vendors;
  client.ctx.vendor = { uuid: first.companyUuid, email: first.email, name: first.name };
  client.ctx.catalog.vendorBidCompanyUuid = first.companyUuid;
  delete client.ctx.noQaVendor;
  const plan = journeyPlan([spec.type === "auction" ? "events.auction_only" : "events.rfq_only"], { bidders: Math.max(1, bidders.length) });
  const stopAt = bidders.length ? plan.steps.lastIndexOf("bid_submit" as any) : plan.steps.indexOf("read_back" as any);
  if (stopAt < 0) throw new PackNotRun("the event journey has no step to stop at for this build");
  plan.steps = plan.steps.slice(0, stopAt + 1);
  const minutes = spec.minutes ?? 20;
  const evalMinutes = spec.evalMinutes ?? 2;
  let bidEnd = 0; let evalEnd = 0;
  const lines: string[] = [];
  const r: any = await runEventJourney(client, plan, {
    stageSeconds: minutes * 60,
    title: spec.title,
    eventVendors: false,
    extraBidders: rest.filter((v) => bidders.includes(v)).map((v) => ({ companyUuid: v.companyUuid, email: v.email, name: v.name })),
    ...(idle.length ? { alsoInvite: idle.map((v) => v.companyUuid) } : {}),
    ...(prices.length ? { bidPrices: prices } : {}),
    quantity: spec.quantity ?? 10,
    ...(spec.productUuid || spec.templateUuid ? { choose: { ...(spec.productUuid ? { productUuid: spec.productUuid, ...(spec.productQualityUuid ? { productQualityUuid: spec.productQualityUuid } : {}) } : {}), ...(spec.templateUuid ? { pricingTemplateUuid: spec.templateUuid } : {}) } } : {}),
    stageBody: (body: Record<string, any>) => {
      const c = body.configurations ?? body;
      if (spec.sell) c.order_type = "sell";
      const bet = Number(c.bid_end_time);
      if (bet) { c.extra_closing_time = bet + evalMinutes * 60; bidEnd = bet; evalEnd = c.extra_closing_time; }
      c.lock_quote_after_submission = spec.lockQuote ?? false;
    },
    journeyBudgetMs: 20 * 60_000,
    onLine: (l: string) => { lines.push(l); ctx.line(`    · ${l.slice(0, 180)}`); },
  });
  const j = r?.journey;
  const failed = (j?.steps ?? []).find((s: any) => s.verdict !== "worked");
  const made = j?.made ?? {};
  if (failed || !made.eventGroupUuid || !made.pricingTradeUuid) {
    const why = failed ? `stopped at “${failed.title ?? failed.kind}”: ${String(failed.actual ?? failed.why ?? "").slice(0, 240)}` : "the journey made no event";
    ctx.state.failed[spec.key] = why;
    ctx.check(`the event is built with ${vendors.length} vendor(s) and ${bidders.length} quote(s)`, false, why);
    throw new PackNotRun(`The event could not be built: ${why}`);
  }
  const egId = decodeId(String(made.eventGroupUuid)) ?? 0;
  const tradeId = decodeId(String(made.pricingTradeUuid)) ?? 0;
  const [eg] = await dbQuery(`select ref_id, title from event_groups where id = $1`, [egId]).catch(() => [] as any[]);
  const bidRows = await dbQuery(`select b.id, b.company_id from bid_trades bt join bids b on b.id = bt.bid_id where bt.trade_request_id = $1 order by b.id`, [tradeId]).catch(() => [] as any[]);
  const built: Built = {
    key: spec.key, title: String(eg?.title ?? spec.title), ref: String(eg?.ref_id ?? "?"), eventGroupUuid: String(made.eventGroupUuid), egId, stageUuid: String(made.pricingTradeUuid), tradeId,
    vendors: vendors.map((v, i) => ({ ...v, price: spec.prices[i] ?? undefined })), bidEnd, evalEnd, prices,
  };
  ctx.state.events[spec.key] = built;
  ctx.check(`the event is built: ${built.ref} “${built.title}” with ${vendors.length} vendor(s) invited`, true);
  ctx.check(`${bidders.length} quote(s) are on the round`, bidRows.length === bidders.length, `${bidRows.length} bid(s) on the round`);
  built.line = await readLine(ctx, built).catch(() => undefined);
  // a vendor's bid id travels with it (reject, counter offer)
  for (const v of built.vendors) { const b = bidRows.find((x) => Number(x.company_id) === v.companyId); if (b) (v as any).bidUuid = encodeId(Number(b.id)); }
  return built;
}

/** The round's line item as the console reads it: ids a counter offer or surrogate bid needs. */
export async function readLine(ctx: PackCtx, b: Built): Promise<Line> {
  const api = await apiFor(ctx, b);
  const r = await api.attempt("GET", `/trade/${b.stageUuid}?response_type=template&additional_fields=order_details`, {});
  const od = r?.data?.order_details?.[0];
  if (!r?.ok || !od?.product?.trade_product_uuid) throw new Error("the round's line item could not be read");
  const p = od.product;
  return {
    lineItemUuid: String(p.event_group_line_item_uuid), productUuid: String(p.uuid), qualityUuid: String(od.variant?.uuid ?? ""), locationUuid: String(od.buyer_hub?.uuid ?? ""),
    unit: String(p.unit_type ?? od.creator_quantity?.configuration?.unit_type ?? "KG"), qty: Number(od.creator_quantity?.value ?? 10),
    tradeProduct: { trade_product_uuid: p.trade_product_uuid, trade_product_id: p.trade_product_id, trade_product_category_uuid: p.trade_product_category_uuid, product_id: p.id, product_code: p.product_code },
  };
}

/** the buyer session of the company an event was built on (the pack's company, or the control company) */
export async function apiFor(ctx: PackCtx, b: Built & { companyId?: number }): Promise<any> {
  const cid = (b as any).companyId ?? ctx.companyId;
  if (cid === ctx.companyId) return ctx.api;
  const { buyerClient } = await import("./core.js");
  return (await buyerClient(cid)).ctx.buyerApi;
}

export interface RankRow { name: string; rank: number | null; overall: number | null; status: string; rate: number | null; amount: number | null }

/** The ranks the Master QCS shows (the sheet details the screen reads per vendor): Rank and Overall Ranking. */
export async function readRanks(ctx: PackCtx, b: Built, opts: { proposalUuid?: string; title?: string; api?: any; as?: string; /** vendors that may rightly read no rank (rejected, no quote) */ mayBeEmpty?: string[] } = {}): Promise<RankRow[]> {
  const api = opts.api ?? (await apiFor(ctx, b));
  let out: RankRow[] = [];
  const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
  const walk = (node: any, key: string, hit: (x: any) => void) => { if (Array.isArray(node)) node.forEach((x) => walk(x, key, hit)); else if (node && typeof node === "object") { if (node[key] !== undefined) hit(node[key]); for (const v of Object.values(node)) walk(v, key, hit); } };
  // the ranks of a round that just closed (or just went into awarding) are worked out by the app a few seconds later:
  // read again, up to 90 s, while every vendor still reads no rank
  for (let attempt = 0; attempt < 9; attempt++) {
  out = [];
  for (const v of b.vendors) {
    const q = `view_type=summary_view&layer_uuid=${v.companyUuid}&event_group_uuid=${b.eventGroupUuid}&show_selected_products=false${opts.proposalUuid ? `&proposal_uuid=${opts.proposalUuid}` : ""}`;
    const r = await api.attempt("GET", `/sheets/details?${q}`, {});
    const d = r?.data ?? {};
    const rows: any[] = (Object.values(d.inline_data ?? {})[0] as any[]) ?? [];
    const first = rows[0] ?? {};
    let overall: number | null = null;
    walk(d.global_data ?? {}, "overall_rank", (x) => { if (overall === null) overall = num(x?.value ?? x); });
    if (overall === null) walk(d, "overall_rank", (x) => { if (overall === null) overall = num(x?.value ?? x); });
    out.push({ name: v.name, rank: num(first.ra_rank?.value ?? first.rank?.value), overall, status: String(first.status?.value ?? (r?.status === 204 ? "no row" : "")), rate: num(first.rfq_final_rate?.value ?? first.price?.value), amount: num(first.rfq_final_amount?.value ?? first.total_amount?.value) });
  }
  // the app works ranks out a few seconds after a quote or a close: read again while a vendor who quoted still has none
  const empty = out.filter((r) => r.rank === null && !(opts.mayBeEmpty ?? []).includes(r.name) && b.vendors.find((v) => v.name === r.name)?.price !== undefined);
  if (!empty.length) break;
  if (attempt === 0) ctx.line(`  … ${empty.map((r) => r.name).join(", ")} read no rank yet on Master QCS — the app is still working the round out; reading again`);
  if (attempt >= 5 && out.some((r) => r.rank !== null)) break;
  await sleep(10_000);
  }
  ctx.note(opts.title ?? "Read the ranks the buyer's Master QCS shows", `${ranksLine(out)} (as ${opts.as ?? "the buyer"})`);
  return out;
}
export const ranksLine = (rows: RankRow[]) => rows.map((r) => `${r.name} ${r.rank === null ? "–" : r.rank}${r.overall !== null && r.overall !== r.rank ? ` (overall ${r.overall})` : ""}${r.status && r.status !== "active" ? ` [${r.status}]` : ""}`).join(", ");

/** Check every vendor's Rank against the rule's expected ranks, in one check per vendor. */
export function expectRanks(ctx: PackCtx, rows: RankRow[], expected: Record<string, number>, what: string): boolean {
  let all = true;
  for (const [name, want] of Object.entries(expected)) {
    const row = rows.find((r) => r.name === name);
    const got = row?.rank ?? null;
    const ok = got === want;
    if (!ok) all = false;
    ctx.check(`${name} reads rank ${want} ${what}`, ok, ok ? undefined : `it reads ${got === null ? "no rank" : got}${row?.status && row.status !== "active" ? ` (${row.status})` : ""}`);
  }
  return all;
}

export interface StageClock { status: string; current: string; endingAt: number; extra: number; now: number; inSubmission: boolean; inEvaluation: boolean; over: boolean }
/** The round's clock and state as the app has it now. */
export async function stageClock(ctx: PackCtx, b: Built, api?: any): Promise<StageClock> {
  const a = api ?? (await apiFor(ctx, b));
  // a reply that never came (the network) must not read as "the round is over": read again, then give up as Not run
  let r: any;
  for (let i = 0; i < 3; i++) { r = await a.attempt("GET", `/trade/${b.stageUuid}?response_type=template&additional_fields=order_details`, {}).catch(() => undefined); if (r?.ok && r?.data?.ending_at) break; await sleep(4000); }
  if (!r?.ok || !r?.data?.ending_at) throw new PackNotRun(`the round's clock could not be read (${r?.status ?? "no reply"} ${r?.errorMessage ?? ""}) — run the case again`);
  const d = r?.data ?? {};
  const now = nowSec();
  const endingAt = Number(d.ending_at ?? 0); const extra = Number(d.extra_closing_time ?? endingAt);
  return { status: String(d.status ?? ""), current: String(d.current_status ?? ""), endingAt, extra, now, inSubmission: now < endingAt, inEvaluation: now >= endingAt && now < extra, over: now >= extra };
}

/** End Submission Time / End Evaluation Time, as the settings menu does (force end with a remark). */
export async function forceEnd(ctx: PackCtx, b: Built, what: "submission" | "evaluation"): Promise<Reply> {
  const api = await apiFor(ctx, b);
  return ctx.call(`${what === "submission" ? "End Submission Time" : "End Evaluation Time"} on the round (Settings menu), with a remark`, "PATCH", `/trade/${b.stageUuid}`, { force_end: true, remarks: `QA feature pack — end ${what} early` }, { api });
}

/** Wait until the round is past bidding and evaluation: end each phase early where the company allows it, else wait for the clock. */
export async function closeRound(ctx: PackCtx, b: Built): Promise<StageClock> {
  let c = await stageClock(ctx, b);
  if (c.inSubmission) {
    const r = await forceEnd(ctx, b, "submission");
    if (!r.ok) { ctx.note("The company does not allow ending the submission early — waiting for the clock", `${Math.max(0, c.endingAt - nowSec())} s`); await waitUntil(c.endingAt + 5, 8 * 60_000, ctx); }
    await sleep(3000);
    c = await stageClock(ctx, b);
  }
  if (c.inEvaluation) {
    const r = await forceEnd(ctx, b, "evaluation");
    if (!r.ok) ctx.note("The evaluation could not be ended early — waiting for it to pass", `${Math.max(0, c.extra - nowSec())} s`);
    await sleep(3000);
    c = await stageClock(ctx, b);
    if (!c.over) { await waitUntil(c.extra + 5, 8 * 60_000, ctx); c = await stageClock(ctx, b); }
  }
  if (!c.over) { await waitUntil(c.extra + 5, 8 * 60_000, ctx); c = await stageClock(ctx, b); }
  return c;
}
export async function waitUntil(sec: number, capMs: number, ctx: PackCtx): Promise<void> {
  const due = sec * 1000 - Date.now();
  if (due <= 0) return;
  const total = Math.min(due, capMs);
  ctx.line(`  … waiting ${Math.round(total / 1000)} s for the round's clock`);
  const t0 = Date.now();
  while (Date.now() - t0 < total) await sleep(Math.min(10_000, total - (Date.now() - t0)));
}

// ── awarding ────────────────────────────────────────────────────────────────
export async function startAwarding(ctx: PackCtx, b: Built, opts: { expect?: "accept" | "reject"; expectCode?: string; title?: string } = {}): Promise<{ reply: Reply; proposalUuid?: string }> {
  const api = await apiFor(ctx, b);
  const { buildProposalBody } = await imp("flows/bodies.ts");
  const reply = await ctx.call(opts.title ?? "Start Awarding on the event (an awarding proposal opens as a draft)", "POST", "/proposal", buildProposalBody({ eventGroupUuid: b.eventGroupUuid }), { api, expect: opts.expect ?? "accept", expectCode: opts.expectCode, decisive: true });
  const proposalUuid = reply.ok && reply.data?.uuid ? String(reply.data.uuid) : undefined;
  if (proposalUuid) ctx.state.values[`proposal:${b.key}`] = proposalUuid;
  return { reply, proposalUuid };
}
export async function readProposal(ctx: PackCtx, b: Built, proposalUuid: string): Promise<Reply> {
  const api = await apiFor(ctx, b);
  return ctx.call("Read the awarding proposal (its L1 / non-L1 values)", "GET", `/proposal/${proposalUuid}`, undefined, { api });
}
export async function discardProposal(ctx: PackCtx, b: Built, proposalUuid: string): Promise<Reply> {
  const api = await apiFor(ctx, b);
  const r = await ctx.call("Cancel awarding: discard the draft proposal", "POST", "/proposal/discard_draft_proposal", { proposal_uuid: proposalUuid }, { api });
  if (r.ok) delete ctx.state.values[`proposal:${b.key}`];
  return r;
}
export async function awardLine(ctx: PackCtx, b: Built, proposalUuid: string, v: Vendor, qty: number): Promise<Reply> {
  const api = await apiFor(ctx, b);
  const { buildAwardResponseBody } = await imp("flows/bodies.ts");
  if (!b.line) throw new PackNotRun("the round's line item ids were not read, so nothing can be awarded");
  const body = buildAwardResponseBody({ vendorCompanyUuid: v.companyUuid, lineItemUuid: b.line.lineItemUuid, quantityValue: qty });
  return ctx.call(`Award ${qty} ${b.line.unit} of the line item to ${v.name} on the proposal`, "POST", `/proposal/${proposalUuid}/add_response?lot_no=`, body, { api });
}
export async function proposalWorkflows(ctx: PackCtx, b: Built, proposalUuid: string): Promise<{ reply: Reply; flows: any[] }> {
  const api = await apiFor(ctx, b);
  const reply = await ctx.call("Read which approval workflow would take this award", "GET", `/proposal/${proposalUuid}/approval_workflows`, undefined, { api });
  const d = reply.data;
  const flows: any[] = Array.isArray(d) ? d : Array.isArray(d?.approval_workflows) ? d.approval_workflows : Array.isArray(d?.data) ? d.data : [];
  return { reply, flows };
}

// ── bids: counter offer, surrogate, reject ───────────────────────────────────
export async function counterOffer(ctx: PackCtx, b: Built, v: Vendor, price: number, opts: { expect?: "accept" | "reject" | "any" } = {}): Promise<{ reply: Reply; requestUuid?: string }> {
  const api = await apiFor(ctx, b);
  const { buildCounterOfferBody } = await imp("flows/bodies.ts");
  const bidUuid = (v as any).bidUuid;
  if (!b.line || !bidUuid) throw new PackNotRun(`${v.name}'s bid or the line item ids are not known — a counter offer cannot be sent`);
  const body = buildCounterOfferBody({ bidUuid, productUuid: b.line.productUuid, productQualityUuid: b.line.qualityUuid, locationUuid: b.line.locationUuid, lineItemUuid: b.line.lineItemUuid, quantityValue: b.line.qty, quantityUnit: b.line.unit, counterPrice: price, tradeProduct: b.line.tradeProduct });
  const reply = await ctx.call(`Send ${v.name} a counter offer of ₹${price} per ${b.line.unit}`, "POST", "/additional_request/raise_additional_request", body, { api, expect: opts.expect ?? "accept", decisive: opts.expect === "reject" });
  if (!reply.ok) return { reply };
  // the reply carries no id: the counter offer is the newest request on the vendor's bid (SELECT)
  let row: any;
  // the app stores a counter offer against the vendor's priced line (BidTradeProduct: the vendor's company + the round's line), one request per line
  for (let i = 0; i < 5 && !row; i++) { row = (await dbQuery(`select ar.id from additional_requests ar join bid_trade_products btp on btp.id = ar.item_id and ar.item_type = 'BidTradeProduct' where btp.company_id = $1 and btp.trade_product_id in (select id from trade_products where trade_request_id = $2) order by ar.id desc limit 1`, [v.companyId, b.tradeId]).catch(() => []))[0]; if (!row) await sleep(1500); }
  return { reply, requestUuid: row ? String(Number(row.id)) : undefined };
}
/** the vendor answers the counter offer as the supplier app does: the request's id, the answer and a remark */
export async function vendorAnswersCounterOffer(ctx: PackCtx, b: Built, v: Vendor, requestId: string, resolution: "accepted" | "rejected"): Promise<Reply> {
  const api = await vendorSession(ctx, v, (b as any).companyId ?? ctx.companyId);
  return ctx.call(`${v.name} ${resolution === "accepted" ? "accepts" : "rejects"} the counter offer on the supplier app`, "PATCH", "/additional_request/resolve_additional_request", { item_type: "counter_offer_for_bid", request_ids: [Number(requestId)], requests: [{ id: Number(requestId), resolution }], resolution, resolution_remarks: "QA feature pack" }, { api, as: v.name });
}
export async function surrogateBid(ctx: PackCtx, b: Built, v: Vendor, price: number, gst = 0): Promise<Reply> {
  const api = await apiFor(ctx, b);
  const { buildSurrogateRfqBody } = await imp("flows/bodies.ts");
  if (!b.line) throw new PackNotRun("the round's line item ids are not known — a surrogate bid cannot be entered");
  const body = buildSurrogateRfqBody({ pricingTradeUuid: b.stageUuid, vendorCompanyUuid: v.companyUuid, productUuid: b.line.productUuid, productQualityUuid: b.line.qualityUuid, locationUuid: b.line.locationUuid, lineItemUuid: b.line.lineItemUuid, quantityValue: b.line.qty, quantityUnit: b.line.unit, price, tradeProduct: b.line.tradeProduct, gst });
  const r = await ctx.call(`Enter a surrogate bid of ₹${price} per ${b.line.unit} on behalf of ${v.name}`, "POST", "/bids/template_input", body, { api });
  if (r.ok) { const rows = await dbQuery(`select b.id from bid_trades bt join bids b on b.id = bt.bid_id where bt.trade_request_id = $1 and b.company_id = $2 order by b.id desc limit 1`, [b.tradeId, v.companyId]).catch(() => []); if (rows[0]) (v as any).bidUuid = encodeId(Number(rows[0].id)); v.price = price; }
  return r;
}
export async function rejectBid(ctx: PackCtx, b: Built, v: Vendor, allowRebidding = false): Promise<Reply> {
  const api = await apiFor(ctx, b);
  const bidUuid = (v as any).bidUuid;
  if (!bidUuid) throw new PackNotRun(`${v.name} has no bid on the round to reject`);
  return ctx.call(`Reject ${v.name}'s bid (Reject Bid, with a remark${allowRebidding ? ", vendor may bid again" : ""})`, "PATCH", `/bids/${bidUuid}/reject`, { rejection_remarks: "QA feature pack — rejected midway", allow_rebidding: allowRebidding, trade_request_uuid: b.stageUuid }, { api });
}

// ── reports ─────────────────────────────────────────────────────────────────
export interface ReportRead { category: string; ok: boolean; why?: string; rows: any[][]; file?: string }
/** Download one of the event's reports as the Download Reports drawer does (every column ticked) and read its cells. */
export async function downloadReport(ctx: PackCtx, b: Built, category: string, itemType: "auction" | "event_group" = "auction", lot?: number): Promise<ReportRead> {
  const api = await apiFor(ctx, b);
  const uuid = itemType === "auction" ? b.stageUuid : b.eventGroupUuid;
  const q = new URLSearchParams({ item_uuid: uuid, item_type: itemType === "auction" ? "auction" : "EventGroup", report_category: category, include_revised_bids: "false" });
  const c = await api.attempt("GET", `/reports/available_columns?${q}`, {});
  const cols: any[] = [];
  const walk = (x: any) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") { if (typeof x.key === "string" && typeof x.label === "string") cols.push({ key: x.key, label: x.label }); else Object.values(x).forEach(walk); } };
  walk(c?.data?.columns ?? c?.data ?? {});
  const body: any = { item_uuid: uuid, item_type: itemType === "auction" ? "auction" : "EventGroup", report_category: category, include_revised_bids: false, column_selection: cols.length ? cols : false };
  if (lot) body.lot_no = lot;
  const r = await ctx.call(`Download the ${reportName(category)} (every column ticked)`, "POST", "/reports/download_report", body, { api, expect: "any" });
  const url = r.data?.report_url;
  if (!r.ok || !url) { ctx.check(`the ${reportName(category)} is produced`, false, `${r.status} ${r.code ?? ""} ${r.message ?? ""}`.trim()); return { category, ok: false, why: r.message ?? `HTTP ${r.status}`, rows: [] }; }
  const res = await fetch(url);
  const buf = Buffer.from(await res.arrayBuffer());
  const ext = (String(url).split("?")[0].match(/\.(xlsx|pdf|csv|xls)$/i)?.[1] ?? "bin").toLowerCase();
  if (!/xlsx|xls|csv/.test(ext)) { ctx.check(`the ${reportName(category)} is a sheet that can be read`, null, `it is a ${ext} file (${buf.length} bytes) — not read here`); return { category, ok: true, rows: [] }; }
  const wb = XLSX.read(buf, { type: "buffer" });
  const rows: any[][] = [];
  for (const name of wb.SheetNames) { const sh = wb.Sheets[name]; rows.push(...(XLSX.utils.sheet_to_json(sh, { header: 1, raw: true }) as any[][])); }
  ctx.check(`the ${reportName(category)} is produced and read (${rows.length} rows)`, rows.length > 0, rows.length ? undefined : "the file has no rows");
  return { category, ok: true, rows };
}
export const reportName = (c: string) => ({ auction_report: "Event Detailed report", auction_summary: "Event Summary report", auction_bids_comparison_report: "Comparison report (horizontal)", auction_bids_comparison_report_beta: "Comparison report (vertical)", approved_quotation_report: "Approved Quotation report", negotiation_report: "Negotiation report", transactional_summary_report: "Transactional Summary report", master_qcs_report: "Master QCS report", awarding_proposal_report: "Awarding proposal report" } as Record<string, string>)[c] ?? `${c.replace(/_/g, " ")} report`;

/**
 * The rank a report shows for each vendor: the cell under a header that says Rank / Overall Ranking / L1 in the
 * vendor's row, or in the vendor's column of a "Rank" row (the horizontal layout). "L1" counts as 1.
 */
export function rankInReport(rows: any[][], vendors: string[]): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  const asRank = (v: unknown): number | null => { const s = String(v ?? "").trim(); const m = s.match(/^L\s*(\d+)$/i) ?? s.match(/^(\d+)$/); return m ? Number(m[1]) : null; };
  const isRankHead = (v: unknown) => /^(overall\s+)?rank(ing)?(\s*\(.*\))?$/i.test(String(v ?? "").trim()) || /^rank with loading factor$/i.test(String(v ?? "").trim());
  for (const name of vendors) {
    let found: number | null = null;
    // the vertical layout: the vendor's row, the Rank column
    for (let i = 0; i < rows.length && found === null; i++) {
      const row = rows[i] ?? [];
      const ci = row.findIndex((c) => String(c ?? "").trim() === name);
      if (ci < 0) continue;
      // header rows above this row
      for (let h = i - 1; h >= Math.max(0, i - 6) && found === null; h--) {
        const head = rows[h] ?? [];
        for (let k = 0; k < head.length; k++) if (isRankHead(head[k]) && asRank(row[k]) !== null) { found = asRank(row[k]); break; }
      }
      // the same row: "Rank" label then a value next to it
      for (let k = 0; k < row.length - 1 && found === null; k++) if (isRankHead(row[k]) && asRank(row[k + 1]) !== null) found = asRank(row[k + 1]);
    }
    // the horizontal layout: a row with the vendor names, each starting a block of columns; the row below carries the
    // block's own headers ("Best Net Price", "Rank", …) and the row(s) after it the values
    for (let i = 0; i < rows.length && found === null; i++) {
      const names = rows[i] ?? [];
      const ci = names.findIndex((c) => String(c ?? "").trim() === name);
      if (ci < 0) continue;
      let end = names.length;
      for (let k = ci + 1; k < names.length; k++) if (String(names[k] ?? "").trim() && vendors.includes(String(names[k]).trim())) { end = k; break; }
      for (let h = i + 1; h < Math.min(rows.length, i + 3) && found === null; h++) {
        const head = rows[h] ?? [];
        for (let k = ci; k < end && found === null; k++) {
          if (!isRankHead(head[k]) || /loading factor/i.test(String(head[k]))) continue;
          for (let r = h + 1; r < Math.min(rows.length, h + 4) && found === null; r++) { const v = asRank((rows[r] ?? [])[k]); if (v !== null) found = v; }
        }
      }
      // the older layout: a "Rank" label row below, with the value in the vendor's column
      for (let r = i + 1; r < Math.min(rows.length, i + 60) && found === null; r++) {
        const row = rows[r] ?? [];
        if (row.some((c) => isRankHead(c) && !/loading factor/i.test(String(c))) && asRank(row[ci]) !== null) found = asRank(row[ci]);
      }
    }
    out[name] = found;
  }
  return out;
}

// ── the event's life ────────────────────────────────────────────────────────
export async function withdrawEvent(ctx: PackCtx, b: Built): Promise<Reply> {
  const api = await apiFor(ctx, b);
  return ctx.call(`Withdraw the event ${b.ref} (clean-up: a QA event the pack built)`, "PATCH", `/event_groups/${b.eventGroupUuid}`, { status: "withdrawn", withdraw_remark: { remarks: "QA feature pack — withdrawn at clean-up", attachments: [] } }, { api, expect: "any" });
}
export async function readEvent(ctx: PackCtx, b: Built, title = "Read the event"): Promise<Reply> {
  const api = await apiFor(ctx, b);
  return ctx.call(title, "GET", `/event_groups/${b.eventGroupUuid}`, undefined, { api });
}

// ── the other places a rank or a lock shows (added 8 Dec 2026 after the dev's review of #18139 / #17764) ─────
/** the first number under a key that means "rank" inside the object that names this vendor (shallowest match) */
export function rankNear(data: unknown, who: { companyUuid: string; name: string }): { rank: number | null; color?: string; best?: boolean; seen: boolean } {
  const KEYS = /^(rank|bid_rank|vendor_rank|ra_rank|overall_rank)$/;
  const num = (v: unknown): number | null => { const s = typeof v === "object" && v && "value" in (v as any) ? (v as any).value : v; const m = String(s ?? "").trim().match(/^L?\s*(\d+)$/i); return m ? Number(m[1]) : null; };
  let found: { depth: number; rank: number | null; color?: string; best?: boolean } | null = null;
  let seen = false;
  const mentions = (o: any) => { const t = JSON.stringify(o); return t.includes(who.companyUuid) || t.includes(who.name); };
  const walk = (o: any, depth: number) => {
    if (!o || typeof o !== "object") return;
    if (!Array.isArray(o) && mentions(o)) {
      for (const [k, v] of Object.entries(o)) {
        if (!KEYS.test(k)) continue;
        seen = true;   // the place carries a rank field for this vendor (even if empty)
        const r = num(v);
        const bb = v && typeof v === "object" && typeof (v as any).best_bidder === "boolean" ? (v as any).best_bidder : undefined;
        if ((r !== null || bb !== undefined) && (!found || depth < found.depth || (found.rank === null && r !== null))) found = { depth, rank: r, color: typeof o.color === "string" ? o.color : typeof (o as any).traffic_light_color === "string" ? (o as any).traffic_light_color : found?.color, best: bb ?? found?.best };
      }
    }
    for (const v of Object.values(o)) walk(v, depth + 1);
  };
  walk(data, 0);
  // the indicators keep each vendor's row under the vendor's own company id (a key, not a value)
  if (!found && data && typeof data === "object") { const idd = (data as any).auction_identifiers_data?.[who.companyUuid]; if (idd) { seen = true; const inl: any = Object.values(idd.inline ?? {})[0]; const r = num(inl?.rank) ?? num(idd.global?.rank); found = { depth: 1, rank: r, best: typeof inl?.rank?.best_bidder === "boolean" ? inl.rank.best_bidder : undefined }; } }
  return found ? { rank: (found as any).rank, color: (found as any).color, best: (found as any).best, seen } : { rank: null, seen };
}
/** a GET that may live under /v1 or not (the console calls both families): the first that is not "not found" */
async function getEither(ctx: PackCtx, title: string, paths: string[], opts: { api?: any; as?: string } = {}): Promise<Reply> {
  let r: Reply = { status: 0, ok: false, data: null, ms: 0 };
  for (const p of paths) { r = await ctx.call(title, "GET", p, undefined, { ...opts, expect: "any" }); if (r.status !== 404) break; }
  return r;
}
/** The quote's own page (Responses → a vendor's quote): the rank the approval bar reads for this vendor. */
export async function quoteDetails(ctx: PackCtx, b: Built, v: Vendor, opts: { api?: any; as?: string; stageUuid?: string } = {}): Promise<{ reply: Reply; rank: number | null; color?: string; best?: boolean; seen: boolean }> {
  const bidUuid = (v as any).bidUuid;
  if (!bidUuid) throw new PackNotRun(`${v.name} has no quote on the round to open`);
  const stage = opts.stageUuid ?? b.stageUuid;
  const api = opts.api ?? (await apiFor(ctx, b));
  const reply = await getEither(ctx, `Open ${v.name}'s quote (the quote page the approval bar reads)`, [`/v1/trade/${stage}/quote_details/${bidUuid}?additional_fields=order_details`, `/trade/${stage}/quote_details/${bidUuid}?additional_fields=order_details`], { api, as: opts.as });
  return { reply, ...rankNear(reply.data, v) };
}
/** The vendor's quote as a sheet (Responses → the bid sheet): its rank and traffic-light colour. */
export async function bidSheet(ctx: PackCtx, b: Built, v: Vendor, opts: { api?: any; as?: string } = {}): Promise<{ reply: Reply; rank: number | null; color?: string; best?: boolean; seen: boolean }> {
  const bidUuid = (v as any).bidUuid;
  if (!bidUuid) throw new PackNotRun(`${v.name} has no quote on the round to open`);
  const api = opts.api ?? (await apiFor(ctx, b));
  const reply = await ctx.call(`Open ${v.name}'s quote as a sheet (the bid sheet)`, "GET", `/bids/${bidUuid}?response_type=template`, undefined, { api, as: opts.as, expect: "any" });
  return { reply, ...rankNear(reply.data, v) };
}
/** The round's indicators (the Responses list: each vendor's rank and colour), as the buyer or as a vendor. */
export async function eventIndicators(ctx: PackCtx, b: Built, opts: { api?: any; as?: string; stageUuid?: string } = {}): Promise<{ reply: Reply; rows: Array<{ name: string; rank: number | null; color?: string; best?: boolean; seen: boolean }> }> {
  const stage = opts.stageUuid ?? b.stageUuid;
  const api = opts.api ?? (await apiFor(ctx, b));
  const reply = await getEither(ctx, `Read the round's indicators (the Responses list's ranks and colours)${opts.as ? ` as ${opts.as}` : ""}`, [`/v1/trade/${stage}/event_indicators`, `/trade/${stage}/event_indicators`], { api, as: opts.as });
  return { reply, rows: b.vendors.map((v) => ({ name: v.name, ...rankNear(reply.data, v) })) };
}
/** the indicators keep each vendor's row under its company id; the names row of the pack's vendors is matched by id */
export function indicatorRows(b: Built, data: any): Array<{ name: string; rank: number | null; best?: boolean; seen: boolean }> {
  return b.vendors.map((v) => ({ name: v.name, ...rankNear(data, v) }));
}
/** Extend Submission Time on the round by some minutes from now (the settings menu's Extend). */
export async function extendSubmission(ctx: PackCtx, b: Built, minutes: number, opts: { expect?: "accept" | "reject" | "any"; expectCode?: string; stageUuid?: string } = {}): Promise<Reply> {
  const api = await apiFor(ctx, b);
  return ctx.call(`Extend Submission Time on the round by ${minutes} minutes (Settings menu)`, "PATCH", `/trade/${opts.stageUuid ?? b.stageUuid}`, { increase_auction_time: nowSec() + minutes * 60, remarks: "QA feature pack — extended" }, { api, expect: opts.expect ?? "accept", expectCode: opts.expectCode, decisive: opts.expect === "reject" });
}
/** A vendor's own quote on a stage (RFQ or auction), as the supplier app sends it: open a quote → price the line item → submit. */
export async function vendorQuote(ctx: PackCtx, b: Built, v: Vendor, price: number, opts: { stageUuid?: string; expect?: "accept" | "reject"; what?: string } = {}): Promise<{ ok: boolean; refusedBy?: Reply; last: Reply }> {
  const stage = opts.stageUuid ?? b.stageUuid;
  const api = await vendorSession(ctx, v, (b as any).companyId ?? ctx.companyId);
  const { buildCreateBid, buildBidProductsBody, buildSubmitBidBody } = await imp("flows/bodies.ts");
  const any = opts.expect === "reject" ? "any" : "accept";
  const open = await ctx.call(`${v.name} opens the round on the supplier app${opts.what ? ` (${opts.what})` : ""}`, "GET", `/trade/${stage}?response_type=template&additional_fields=order_details`, undefined, { api, as: v.name, expect: "any" });
  const od = open.data?.order_details?.[0];
  if (open.status === 401) { delete ctx.state.values[`vendorApi:${(b as any).companyId ?? ctx.companyId}:${v.email}`]; throw new PackNotRun(`${v.name}'s supplier-app session did not hold (signed out) — the case could not be judged; run it again`); }
  if (!od?.product?.trade_product_uuid) { if (opts.expect === "reject" && !open.ok) return { ok: false, refusedBy: open, last: open }; throw new PackNotRun(`${v.name} could not read the round's line item (${open.status} ${open.message ?? ""})`); }
  const p = od.product;
  const tp = { trade_product_uuid: p.trade_product_uuid, trade_product_id: p.trade_product_id, trade_product_category_uuid: p.trade_product_category_uuid, product_id: p.id, product_code: p.product_code };
  const unit = String(p.unit_type ?? od.creator_quantity?.configuration?.unit_type ?? "Nos"); const qty = Number(od.creator_quantity?.value ?? 10);
  const cb = await ctx.call(`${v.name} starts a quote`, "POST", "/v1/bids", buildCreateBid({ pricingTradeUuid: stage, vendorCompanyUuid: v.companyUuid }), { api, as: v.name, expect: any, decisive: opts.expect === "reject" });
  const bidUuid = cb.data?.bid_uuid ?? cb.data?.uuid;
  if (!cb.ok || !bidUuid) return { ok: false, refusedBy: cb, last: cb };
  const built = buildBidProductsBody({ pricingTradeUuid: stage, vendorCompanyUuid: v.companyUuid, productUuid: String(p.uuid), productQualityUuid: String(od.variant?.uuid ?? ""), locationUuid: String(od.buyer_hub?.uuid ?? ""), lineItemUuid: String(p.event_group_line_item_uuid), quantityValue: qty, quantityUnit: unit, price, tradeProduct: tp });
  const pr = await ctx.call(`${v.name} prices the line item at ₹${price} per ${unit}`, "POST", `/v1/bids/${bidUuid}/create_bid_products`, built.body, { api, as: v.name, expect: any });
  if (!pr.ok) return { ok: false, refusedBy: pr, last: pr };
  const sb = await ctx.call(`${v.name} submits the quote`, "PATCH", `/v1/bids/${bidUuid}`, buildSubmitBidBody({ pricingTradeUuid: stage, vendorCompanyUuid: v.companyUuid, total: built.total }), { api, as: v.name, expect: any, decisive: true });
  if (!sb.ok || sb.data?.success === false) return { ok: false, refusedBy: sb, last: sb };
  const tradeId = decodeId(stage) ?? b.tradeId;
  const rows = await dbQuery(`select b.id from bid_trades bt join bids b on b.id = bt.bid_id where bt.trade_request_id = $1 and b.company_id = $2 order by b.id desc limit 1`, [tradeId, v.companyId]).catch(() => []);
  if (rows[0]) (v as any).bidUuid = encodeId(Number(rows[0].id));
  v.price = price;
  return { ok: true, last: sb };
}
/** Convert the closed RFQ round into a rank auction (Convert to Auction), to the vendors who quoted; the auction comes back as its own round. */
export async function convertToAuction(ctx: PackCtx, b: Built, minutes = 3, evalMinutes = 1): Promise<{ reply: Reply; auction?: Built }> {
  const api = await apiFor(ctx, b);
  if (!b.line) throw new PackNotRun("the round's line item ids are not known — it cannot be converted");
  const t = await api.attempt("GET", `/trade/${b.stageUuid}?response_type=template&additional_fields=order_details`, {});
  const templateUuid = String(t?.data?.template_uuid ?? "");
  const { buildAuctionBody } = await imp("flows/bodies.ts");
  const bst = nowSec() + 60; const bet = bst + minutes * 60;
  const body: any = buildAuctionBody({ pricingTradeUuid: b.stageUuid, vendorCompanyUuid: b.vendors[0].companyUuid, productUuid: b.line.productUuid, productQualityUuid: b.line.qualityUuid, locationUuid: b.line.locationUuid, lineItemUuid: b.line.lineItemUuid, pricingTemplateUuid: templateUuid, quantityValue: b.line.qty, quantityUnit: b.line.unit, useRfqQuotes: true, timing: { bst, bet, ect: bet + evalMinutes * 60 } });
  body.audience_company_uuids = b.vendors.filter((v) => v.price !== undefined).map((v) => v.companyUuid);
  const reply = await ctx.call(`Convert the round to an auction (${minutes}-minute window, ${evalMinutes}-minute evaluation) for the vendors who quoted`, "POST", "/trade/move_to_auction", body, { api, decisive: true });
  const uuid = reply.data?.uuid ? String(reply.data.uuid) : undefined;
  if (!reply.ok || !uuid) return { reply };
  const auction: Built = { ...b, key: `${b.key}:auction`, stageUuid: uuid, tradeId: decodeId(uuid) ?? 0, bidEnd: bet, evalEnd: bet + evalMinutes * 60, vendors: b.vendors.map((v) => ({ ...v, bidUuid: undefined } as Vendor)) };
  auction.line = await readLine(ctx, auction).catch(() => b.line);
  ctx.state.events[auction.key] = auction;
  return { reply, auction };
}
/** Edit the project's line item (a new quantity) as the create screen's Save sends it. */
export async function editLineItem(ctx: PackCtx, b: Built, qty: number, opts: { expect?: "accept" | "reject" | "any"; expectCode?: string } = {}): Promise<Reply> {
  const api = await apiFor(ctx, b);
  if (!b.line) throw new PackNotRun("the project's line item ids are not known");
  return ctx.call(`Edit the project's line item: quantity ${qty} ${b.line.unit}`, "PATCH", `/event_groups/${b.eventGroupUuid}`, { line_items: [{ uuid: b.line.lineItemUuid, product_uuid: b.line.productUuid, product_quality_uuid: b.line.qualityUuid, quantity: { unitSymbol: b.line.unit, value: qty } }] }, { api, expect: opts.expect ?? "accept", expectCode: opts.expectCode, decisive: opts.expect === "reject" });
}
export async function editTerms(ctx: PackCtx, b: Built, opts: { expect?: "accept" | "reject" | "any"; expectCode?: string } = {}): Promise<Reply> {
  const api = await apiFor(ctx, b);
  return ctx.call("Edit the project's Terms & Conditions", "PATCH", `/event_groups/${b.eventGroupUuid}`, { terms_and_conditions: "QA feature pack — edited terms" }, { api, expect: opts.expect ?? "accept", expectCode: opts.expectCode, decisive: opts.expect === "reject" });
}
/** Split the round's line item into lots — the first save the drawer makes (the lots as a draft). */
export async function draftLots(ctx: PackCtx, b: Built, opts: { expect?: "accept" | "reject" | "any"; expectCode?: string } = {}): Promise<Reply> {
  const api = await apiFor(ctx, b);
  if (!b.line) throw new PackNotRun("the round's line item ids are not known");
  return ctx.call("Split the line items into lots (save the lots as a draft)", "PATCH", `/event_groups/${b.eventGroupUuid}/save_draft_lots`, { lots: { "1": { lot_title: "Lot 1", old_trade_product_uuids: [b.line.tradeProduct.trade_product_uuid], description: "" } } }, { api, expect: opts.expect ?? "accept", expectCode: opts.expectCode, decisive: opts.expect === "reject" });
}
/** The project's approvals history as the Approvals tab reads it (one approval type). */
export async function approvalsHistory(ctx: PackCtx, b: Built, type = "in_principle_approval", opts: { api?: any; as?: string; expect?: "accept" | "reject" | "any" } = {}): Promise<{ reply: Reply; items: any[] }> {
  const api = opts.api ?? (await apiFor(ctx, b));
  const reply = await ctx.call(`Read the project's approvals history (${type.replace(/_/g, " ")})${opts.as ? ` as ${opts.as}` : ""}`, "GET", `/event_groups/${b.eventGroupUuid}/get_approvals?approval_type=${type}`, undefined, { api, as: opts.as, expect: opts.expect ?? "accept", decisive: opts.expect === "reject" });
  const d = reply.data;
  const items: any[] = Array.isArray(d) ? d : Array.isArray(d?.approval_requests) ? d.approval_requests : Array.isArray(d?.data) ? d.data : [];
  return { reply, items };
}
/** The approver's Pending on me list. */
export async function pendingApprovals(ctx: PackCtx, opts: { api?: any; as?: string } = {}): Promise<{ reply: Reply; tasks: any[] }> {
  const reply = await getEither(ctx, `Open Approvals → Pending on me${opts.as ? ` as ${opts.as}` : ""}`, ["/approval_workflow/approval_requests/get_pending_approvals", "/approval_workflow/get_pending_approvals"], opts);
  const tasks: any[] = Array.isArray(reply.data?.pending_tasks) ? reply.data.pending_tasks : [];
  return { reply, tasks };
}

/**
 * The ranks of ONE stage (a converted auction, not the project's summary): the Responses list's indicators carry a
 * global rank per vendor for the stage asked; where that list shows no rank number, the project's Master QCS is read.
 */
export async function readStageRanks(ctx: PackCtx, b: Built, title: string): Promise<RankRow[]> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const ind = await eventIndicators(ctx, b, { stageUuid: b.stageUuid });
    const rows: RankRow[] = ind.rows.map((r) => ({ name: r.name, rank: r.rank, overall: null, status: r.seen ? "active" : "no row", rate: null, amount: null }));
    const quoting = b.vendors.filter((v) => v.price !== undefined).map((v) => v.name);
    if (rows.some((r) => r.rank !== null) && !rows.some((r) => quoting.includes(r.name) && r.rank === null && r.status === "active")) { ctx.note(title, `${ranksLine(rows)} (the stage's Responses list)`); return rows; }
    if (!ind.rows.some((r) => r.seen)) break;
    if (attempt === 0) ctx.line("  … the stage's ranks are not all in yet; reading again");
    await sleep(10_000);
  }
  return readRanks(ctx, b, { title: `${title} (the project's Master QCS; the stage's list shows no rank number)` });
}
