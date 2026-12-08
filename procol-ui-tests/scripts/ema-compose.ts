// Builds the Gmail compose URL a person gets by clicking an action button and typing their comment/recipient.
// It keeps the button's own address and subject, puts the comment after "(Required) Comment:" and the recipient after "Recipient:".
//   npx tsx scripts/ema-compose.ts --href '<mailto from the email>' [--comment '...'] [--recipient 'name.domain'] [--subject '<override>'] [--body '<raw override>'] [--authuser 1]
const arg = (k: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : undefined);
const href = arg("--href")!;
const [addr, q] = href.replace(/^mailto:/, "").split("?");
const p = new URLSearchParams(q.replace(/\+/g, "%2B"));
let subject = arg("--subject") ?? p.get("subject") ?? "";
let body = p.get("body") ?? "";
const comment = arg("--comment"), recipient = arg("--recipient");
if (comment !== undefined) body = body.replace("(Required) Comment:", `(Required) Comment: ${comment}`);
if (recipient !== undefined) body = body.replace("Recipient:", `Recipient: ${recipient}`);
if (arg("--body") !== undefined) body = arg("--body")!;
const cc = p.get("cc");
const mailto = `mailto:${addr}?` + [["subject", subject], ["body", body], ...(cc ? [["cc", cc]] : [])].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
console.log(JSON.stringify({ to: decodeURIComponent(addr), cc, subject, body }));
console.log(`https://mail.google.com/mail/u/${arg("--authuser") ?? "0"}/?extsrc=mailto&url=${encodeURIComponent(mailto)}`);
