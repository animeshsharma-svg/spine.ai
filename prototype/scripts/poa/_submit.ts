// Submit one of OUR draft award proposals (M3M NOIDA) to its approval workflow, as the screen's Submit Proposal does.
//   npx tsx scripts/poa/_submit.ts <proposalUuid> "<remark>"
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const [uuid, remark] = process.argv.slice(2);
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
const fl = await api.raw("GET", `/proposal/${uuid}/approval_workflows`);
const flows: any[] = Array.isArray(fl.data) ? (fl.data as any[]) : ((fl.data as any)?.approval_workflows ?? []);
const text = remark ?? "QA POA-TI award";
const sub = await api.raw("POST", `/proposal/${uuid}/submit`, { body: { approval_flow_uuid: flows[0]?.uuid, attachments: [], remarks: { root: { children: [{ children: [{ detail: 0, format: 0, mode: "normal", style: "", text, type: "text", version: 1 }], direction: "ltr", format: "", indent: 0, type: "paragraph", version: 1, textFormat: 0, textStyle: "" }], direction: "ltr", format: "", indent: 0, type: "root", version: 1 } }, step_uuid_vs_user_uuid: {} } });
console.log("flows:", flows.length, "| submit:", sub.ok ? "OK" : `HTTP ${sub.status} ${sub.code ?? ""} ${(sub.message ?? "").slice(0, 300)}`);
await c.dispose(); process.exit(0);
