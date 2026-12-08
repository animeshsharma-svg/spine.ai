// Approve, as the run's own buyer, every pending step of the award approval for one RFX (PROCOL DEMO). Usage: _approve.ts RFX-n
import "dotenv/config";
import { config } from "dotenv"; config({ path: "../procol-ui-tests/.env" });
import { openClientContext } from "../src/executor.js";
const rfx = process.argv[2];
const client: any = await openClientContext(198678);
const api = client.ctx.buyerApi;
for (let round = 0; round < 5; round++) {
  const pend = await api.attempt("GET", `/approval_workflow/approval_requests/get_pending_approvals`);
  const list: any[] = pend.data?.pending_tasks ?? [];
  const task = list.find((x) => JSON.stringify(x.data ?? {}).includes(`"${rfx}"`) || JSON.stringify(x.data ?? {}).includes(rfx));
  if (!task) { console.log(`round ${round}: nothing pending for ${rfx} (${list.length} tasks)`); break; }
  if (round === 0) console.log("task:", JSON.stringify({ ...task, data: undefined }).slice(0, 500), "| data:", JSON.stringify(task.data).slice(0, 300));
  const ap = { uuid: task.uuid };
  const rr = await api.attempt("POST", "/approval_workflow/approval_requests/resolve_approval", { body: { approver_uuid: ap.uuid, resolution: "accepted", remarks: "QA_Platform bug hunt — approved by the run's own buyer", attachments: [] } });
  console.log(`round ${round}: approved step, HTTP ${rr.status} ${rr.status !== 200 ? JSON.stringify(rr.data).slice(0, 200) : ""}`);
  await new Promise((r) => setTimeout(r, 6000));
}
await client.dispose?.(); process.exit(0);
