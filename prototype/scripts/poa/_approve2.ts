// AWD-004: two approvals of the SAME pending step of OUR proposal at the same moment (two buyers approving). Matched by item_uuid only.
//   npx tsx scripts/poa/_approve2.ts <proposal uuid>
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const uuid = process.argv[2];
const c: any = await openClientContext(43569); const api = c.ctx.buyerApi;
await new Promise((s) => setTimeout(s, 4000));
const pend = await api.raw("GET", `/approval_workflow/approval_requests/get_pending_approvals`);
const t = ((pend.data as any)?.pending_tasks ?? []).find((x: any) => x.item_uuid === uuid);
if (!t) { console.log("nothing pending for", uuid); process.exit(1); }
const go = async (k: string) => { const r = await api.raw("POST", "/approval_workflow/approval_requests/resolve_approval", { body: { approver_uuid: t.uuid, resolution: "accepted", remarks: `QA POA-TI retest AWD-004: approval ${k} (test data)`, attachments: [] } }); return `${k}: ${r.status} ${r.code ?? ""} ${(r.message ?? "").slice(0, 120)}`; };
console.log((await Promise.all([go("first"), go("second")])).join(" | "));
await c.dispose(); process.exit(0);
