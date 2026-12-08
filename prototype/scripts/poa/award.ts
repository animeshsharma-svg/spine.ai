// PO amendment testing (M3M NOIDA): award an event's lines to vendors, submit, approve (the support login is M3M's only
// award approver), and open the PO form — the buyer's award, done through the API.
//   npx tsx scripts/poa/award.ts <eventGroupUuid> '<json: {"<vendorCompanyUuid>": {"<lineItemUuid>": qty, ...}, ...}>'
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const [eg, allocJson, existing] = process.argv.slice(2);
const alloc: Record<string, Record<string, number>> = JSON.parse(allocJson);
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
const say = (k: string, r: any) => console.log(k, r.ok ? "OK" : `HTTP ${r.status} ${r.code ?? ""} ${(r.message ?? "").slice(0, 200)}`);
const p = existing ? { ok: true, data: { uuid: existing } } : await api.raw("POST", "/proposal", { body: { event_group_uuid: eg } });
say(existing ? "reuse proposal" : "create proposal", p);
const proposalUuid = (p.data as any)?.uuid;
if (!proposalUuid) process.exit(1);
const responses: Record<string, any> = {};
for (const [v, lines] of Object.entries(alloc)) responses[v] = { action: "add", egli_data: Object.fromEntries(Object.entries(lines).map(([l, q]) => [l, { awarded_quantity: q }])) };
say("add response", await api.raw("POST", `/proposal/${proposalUuid}/add_response`, { body: { responses } }));
const fl = await api.raw("GET", `/proposal/${proposalUuid}/approval_workflows`);
say("approval workflows", fl);
const flows: any[] = Array.isArray(fl.data) ? (fl.data as any[]) : ((fl.data as any)?.approval_workflows ?? []);
console.log("flows:", flows.map((f) => `${f.name ?? "(no name)"} [${(f.steps ?? []).map((s: any) => (s.approvers ?? []).map((a: any) => a.name ?? a.uuid).join("+")).join(" → ")}]`).join(" | "));
const flowUuid = flows[0]?.uuid;
const sub = await api.raw("POST", `/proposal/${proposalUuid}/submit`, { body: { approval_flow_uuid: flowUuid, attachments: [], remarks: { root: { children: [{ children: [{ detail: 0, format: 0, mode: "normal", style: "", text: "QA POA-TI award", type: "text", version: 1 }], direction: "ltr", format: "", indent: 0, type: "paragraph", version: 1, textFormat: 0, textStyle: "" }], direction: "ltr", format: "", indent: 0, type: "root", version: 1 } }, step_uuid_vs_user_uuid: {} } });
say("submit proposal", sub);
console.log(JSON.stringify({ proposalUuid, flowUuid }));
await c.dispose(); process.exit(0);
