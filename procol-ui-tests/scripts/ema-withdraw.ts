// Withdraws a pending approval request as the requester (the DLF test user). Usage: npx tsx scripts/ema-withdraw.ts <request uuid> "<remark>"
import { api, errOf } from "./aw-lib";
const [uuid, remark] = process.argv.slice(2);
const r = await api("POST", `/approval_workflow/approval_requests/${uuid}/withdraw_approval`, { remarks: remark || "QA withdraw", attachments: [] });
console.log(uuid, r.status, errOf(r), String(r.text).slice(0, 120));
