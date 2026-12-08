// one-off: what the quote page, the bid sheet and the Responses indicators carry for a rank (keys), on an event of a dry run
import "dotenv/config";
import { readFileSync } from "node:fs";
import { buyerClient } from "../src/packs/core.js";
const [tag, key] = process.argv.slice(2);
const st = JSON.parse(readFileSync(`data/packs/tie-ranking-${tag}.json`, "utf8"));
const b = st.events[key]; if (!b) throw new Error(`no event ${key} in ${tag}: ${Object.keys(st.events)}`);
const api = (await buyerClient(43386)).ctx.buyerApi;
const paths = (o: any, re: RegExp, p = "", out: string[] = [], d = 0): string[] => { if (d > 7 || !o || typeof o !== "object") return out; for (const [k, v] of Object.entries(o)) { const q = Array.isArray(o) ? `${p}[${k}]` : `${p}.${k}`; if (re.test(k)) out.push(`${q} = ${JSON.stringify(v).slice(0, 80)}`); paths(v, re, q, out, d + 1); } return out; };
const v = b.vendors[1];
for (const [name, path] of [["quote v1", `/v1/trade/${b.stageUuid}/quote_details/${v.bidUuid}?additional_fields=order_details`], ["quote", `/trade/${b.stageUuid}/quote_details/${v.bidUuid}?additional_fields=order_details`], ["sheet", `/bids/${v.bidUuid}?response_type=template`], ["ind v1", `/v1/trade/${b.stageUuid}/event_indicators`], ["ind", `/trade/${b.stageUuid}/event_indicators`]]) {
  const r: any = await api.attempt("GET", path, {});
  console.log(`\n== ${name}: ${r?.status} ${r?.errorMessage ?? ""} top keys: ${Object.keys(r?.data ?? {}).slice(0, 25).join(", ")}`);
  const hits = paths(r?.data, /rank|color|colour|l1|participant/i).slice(0, 25);
  console.log(hits.join("\n"));
}
process.exit(0);
