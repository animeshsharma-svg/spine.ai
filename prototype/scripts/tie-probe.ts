/**
 * Stage-based tie ranking (#18139) — what the buyer's screens get from the API, read the way the console reads it
 * (DLF Hospitality 43386 by default). Prints every rank / colour field per vendor from:
 *   schema   GET /v1/trade/:uuid/schema?response_type=<template|sheet>&additional_fields=order_details   (event page / Responses sheet)
 *   quote    GET /v1/trade/:uuid/quote_details/:sheet                                               (one vendor's quote, both layouts)
 *   indic    GET /v1/trade/:uuid/event_indicators                                                   (live auction indicators)
 *   bids     GET /bids?trade_request_uuid=…                                                         (bid list)
 *   flows    POST /v1/trade/:uuid/close_bid/approval_workflows {bid_uuid}                           (bid-selection approval check)
 *   eg       GET /event_groups/:uuid/get_line_items                                                (project page rank widget)
 *
 *   npx tsx scripts/tie-probe.ts --trade <trade id> [--company 43386] [--what schema,quote,indic,bids,flows] [--raw]
 *
 * Read-only except `flows`, which only asks which approval would apply (nothing is created). Never prints a token.
 */
import "dotenv/config";
import { openClientContext } from "../src/executor.js";
import { encodeId } from "../src/checks/procolIds.js";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PROCOL_TEST } from "../src/executor.js";
const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);

const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const tradeId = Number(arg("trade"));
if (!tradeId) throw new Error("--trade <trade_requests.id>");
const company = Number(arg("company") ?? 43386);
const what = (arg("what") ?? "schema,quote,indic,bids").split(",");
const raw = args.includes("--raw");

// vendor company id → name, and each vendor's latest bid on the round
const bids: any[] = await query(
  `select b.id, b.status, c.id as cid, c.name from bid_trades bt join bids b on b.id = bt.bid_id join companies c on c.id = b.company_id
    where bt.trade_request_id = $1 order by b.id`,
  [tradeId],
);
const nameOf = new Map<string, string>();
for (const b of bids) {
  nameOf.set(String(b.cid), b.name);
  nameOf.set(encodeId(Number(b.cid)), b.name);
}
const latest = new Map<string, any>();
for (const b of bids) latest.set(b.name, b);

/** every key whose name speaks of rank / colour / L1, with the vendor it belongs to (found by a company id/uuid on the way down) */
function ranks(node: any, path: string[] = [], vendor = "", out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((x, i) => ranks(x, [...path, String(i)], vendor, out));
  else if (node && typeof node === "object") {
    let v = vendor;
    for (const k of ["company_uuid", "company_id", "seller_company_uuid", "vendor_company_uuid", "participant_uuid", "bidder_company_uuid"]) {
      if (node[k] !== undefined && nameOf.has(String(node[k]))) v = nameOf.get(String(node[k]))!;
    }
    for (const [k, x] of Object.entries(node)) {
      const kk = nameOf.has(k) ? nameOf.get(k)! : v;
      if (/rank|colou?r|traffic|l1\b|is_l1|best/i.test(k) && (typeof x !== "object" || x === null)) out.push(`${kk || "-"} · ${[...path, k].slice(-4).join(".")} = ${JSON.stringify(x)}`);
      else if (/rank|colou?r|traffic/i.test(k) && x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length <= 8 && Object.values(x).every((y) => typeof y !== "object" || y === null))
        out.push(`${kk || "-"} · ${[...path, k].slice(-4).join(".")} = ${JSON.stringify(x)}`);
      ranks(x, [...path, k], kk, out);
    }
  }
  return out;
}

const client: any = await openClientContext(company);
const api = client.ctx.buyerApi;
const uuid = encodeId(tradeId);
const show = async (label: string, method: string, path: string, body?: unknown) => {
  const r = await api.attempt(method, path, body === undefined ? {} : { body });
  console.log(`\n### ${label}: ${method} ${path.replace(/\?.*/, "")} → ${r?.status}${r?.ok ? "" : ` ${r?.errorCode ?? ""} ${String(r?.errorMessage ?? "").slice(0, 160)}`}`);
  if (raw) console.log(JSON.stringify(r?.data).slice(0, 4000));
  const lines = [...new Set(ranks(r?.data))];
  console.log(lines.slice(0, 120).join("\n") || "(no rank / colour field)");
  return r?.data;
};
try {
  if (what.includes("schema")) {
    await show("schema template", "GET", `/v1/trade/${uuid}/schema?response_type=template&additional_fields=order_details`);
    await show("schema sheet", "GET", `/v1/trade/${uuid}/schema?response_type=sheet&additional_fields=order_details`);
  }
  if (what.includes("quote")) for (const b of latest.values()) await show(`quote ${b.name}`, "GET", `/v1/trade/${uuid}/quote_details/${encodeId(Number(b.id))}`);
  if (what.includes("indic")) await show("event indicators", "GET", `/v1/trade/${uuid}/event_indicators`);
  if (what.includes("bids")) await show("bids", "GET", `/bids?trade_request_uuid=${uuid}`);
  if (what.includes("eg")) {
    const [t] = await query(`select event_group_id from trade_requests where id = $1`, [tradeId]);
    await show("event group line items", "GET", `/event_groups/${encodeId(Number(t.event_group_id))}/get_line_items`);
  }
  if (what.includes("flows")) for (const b of latest.values()) await show(`approval flows if ${b.name} is selected`, "POST", `/v1/trade/${uuid}/close_bid/approval_workflows`, { bid_uuid: encodeId(Number(b.id)), remarks: "", po_details: { lot: [], line: [] }, all_line_items_selected: true });
} finally {
  await client.dispose?.().catch(() => {});
}
process.exit(0);
