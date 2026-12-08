/**
 * Stage-based tie ranking (#18139) — download an event's reports the way the console's Download Reports drawer does
 * (GET /reports/available_columns → POST /reports/download_report with every column ticked → fetch report_url), so the
 * rank in each report can be read before / after a proposal. DLF Hospitality 43386 by default. Read-only on the event.
 *
 *   npx tsx scripts/tie-reports.ts --trade <trade id> --out <folder> --tag <pre|aw|…> [--cats a,b] [--lot 1] [--company 43386]
 *
 * Never prints a token; report_url is fetched but never printed.
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openClientContext } from "../src/executor.js";
import { encodeId } from "../src/checks/procolIds.js";

const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const tradeId = Number(arg("trade"));
const out = arg("out")!;
const tag = arg("tag") ?? "r";
if (!tradeId || !out) throw new Error("--trade <id> --out <folder>");
const company = Number(arg("company") ?? 43386);
const cats = (arg("cats") ?? "auction_report,auction_summary,auction_bids_comparison_report,auction_bids_comparison_report_beta,approved_quotation_report,transactional_summary_report,negotiation_report,auction_report_v2").split(",");
mkdirSync(out, { recursive: true });

const client: any = await openClientContext(company);
const api = client.ctx.buyerApi;
const uuid = encodeId(tradeId);
try {
  for (const cat of cats) {
    const q = new URLSearchParams({ item_uuid: uuid, item_type: "auction", report_category: cat, include_revised_bids: "false" });
    const c = await api.attempt("GET", `/reports/available_columns?${q}`, {});
    const groups = c?.data?.columns ?? c?.data ?? {};
    const cols: any[] = [];
    const walk = (x: any) => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === "object") {
        if (typeof x.key === "string" && typeof x.label === "string") cols.push({ key: x.key, label: x.label });
        else Object.values(x).forEach(walk);
      }
    };
    walk(groups);
    const body: any = { item_uuid: uuid, item_type: "auction", report_category: cat, include_revised_bids: false, column_selection: cols.length ? cols : false };
    if (arg("lot")) body.lot_no = Number(arg("lot"));
    const r = await api.attempt("POST", "/reports/download_report", { body });
    const url = r?.data?.report_url;
    if (!r?.ok || !url) {
      console.log(`${cat}: ${r?.status} ${r?.errorCode ?? ""} ${String(r?.errorMessage ?? "").slice(0, 160)} (columns ${cols.length})`);
      continue;
    }
    const res = await fetch(url);
    const buf = Buffer.from(await res.arrayBuffer());
    const ext = (url.split("?")[0].match(/\.(xlsx|pdf|csv|xls)$/i)?.[1] ?? "bin").toLowerCase();
    const file = join(out, `${tag}-${cat}.${ext}`);
    writeFileSync(file, buf);
    console.log(`${cat}: ${res.status} ${buf.length} bytes → ${file} (columns ${cols.length})`);
  }
} finally {
  await client.dispose?.().catch(() => {});
}
process.exit(0);
