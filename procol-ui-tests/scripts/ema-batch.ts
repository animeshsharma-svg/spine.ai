// Builds Gmail compose links for a batch of action emails, exactly as the buttons in the approval email produce them
// (address + "Action:<X>|Proposal:[<id>]" subject + the button's body), with the tester's typing applied.
//   npx tsx scripts/ema-batch.ts <batch.json>   → prints one line per action: id<TAB>account<TAB>url
import { readFileSync } from "node:fs";
const ADDR = "eprocurement-hospitality@dlf.in";
const BODY = "(Required) Comment:\n\nThis is a system-generated message, content after this will be ignored";
const CR_BODY = "Type the recipient's email address without @ in front of it.\n\n(Required) Comment:\nRecipient:\n\nThis is a system-generated message, content after this will be ignored";
type A = { id: string; acct?: number; action: string; proposal: string; comment?: string; recipient?: string; subject?: string; body?: string; after?: string; cc?: string; oldFormat?: boolean };
const list: A[] = JSON.parse(readFileSync(process.argv[2], "utf8"));
for (const a of list) {
  const consult = /^(Consult|Review)$/.test(a.action);
  let body = consult ? CR_BODY : BODY;
  if (a.comment !== undefined) body = body.replace("(Required) Comment:", `(Required) Comment: ${a.comment}`);
  if (a.recipient !== undefined) body = body.replace("Recipient:", `Recipient: ${a.recipient}`);
  if (a.after) body += `\n${a.after}`;
  if (a.body !== undefined) body = a.body;
  const subject = a.subject ?? `Action:${a.action}|Proposal:[${a.proposal}]`;
  const mailto = a.oldFormat
    ? `mailto:${ADDR}?subject=${subject}&body=${body.replace(/\n/g, "%0A")}`
    : `mailto:${ADDR}?` + [["subject", subject], ["body", body], ...(a.cc ? [["cc", a.cc]] : [])].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  console.log([a.id, a.acct ?? 0, `https://mail.google.com/mail/u/${a.acct ?? 0}/?extsrc=mailto&url=${encodeURIComponent(mailto)}`].join("\t"));
}
