// Approve, as the M3M support login, the pending steps of ONE record of ours — matched ONLY by the task's item_uuid
// (a proposal uuid or a PO page record uuid). Never by text (10 Dec 2026 incident).
//   npx tsx scripts/poa/_approve-uuid.ts <item uuid> [max steps]
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const [uuid, maxArg] = process.argv.slice(2);
const c: any = await openClientContext(43569); const api = c.ctx.buyerApi;
for (let i = 0; i < Number(maxArg ?? 3); i++) {
  const pend = await api.raw("GET", `/approval_workflow/approval_requests/get_pending_approvals`);
  const t = ((pend.data as any)?.pending_tasks ?? []).find((x: any) => x.item_uuid === uuid);
  if (!t) { console.log(`step ${i + 1}: nothing pending for ${uuid}`); break; }
  const r = await api.raw("POST", "/approval_workflow/approval_requests/resolve_approval", { body: { approver_uuid: t.uuid, resolution: "accepted", remarks: "QA POA-TI retest: approved (test data)", attachments: [] } });
  console.log(`step ${i + 1}: ${t.title ?? t.item_type} → ${r.ok ? "approved" : `HTTP ${r.status} ${r.code ?? ""} ${r.message ?? ""}`}`);
  await new Promise((s) => setTimeout(s, 6000));
}
await c.dispose(); process.exit(0);
