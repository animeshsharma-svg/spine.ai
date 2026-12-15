/**
 * Argus from the terminal — what Claude Code uses to work the inbox.
 *
 *   npx tsx scripts/argus.ts inbox                       briefs waiting for a fix
 *   npx tsx scripts/argus.ts list [bucket]               repeating issues (platform by default)
 *   npx tsx scripts/argus.ts show ARG-XXXXX              one issue, with its runs
 *   npx tsx scripts/argus.ts fix-ready ARG-XXXXX "what changed"
 *
 * Reads the same run records and writes the same data/argus/decisions.json as the
 * server, so it works with the server up or down.
 */
import { decide, readDecisions, scan, STATUS_LABEL, INBOX } from "../src/argus/argus.js";
import { existsSync, readdirSync } from "node:fs";
import { repeats } from "../src/argus/patterns.js";

const [cmd = "inbox", a, ...rest] = process.argv.slice(2);

async function main() {
  if (cmd === "fix-ready") {
    if (!a || !/^ARG-[A-Z0-9]{5}$/.test(a)) throw new Error("usage: fix-ready ARG-XXXXX \"what changed\"");
    const fix = rest.join(" ").trim();
    if (!fix) throw new Error("say in one line what changed");
    decide(a, { status: "fix-ready", fix });
    console.log(`${a}: marked fix ready. Argus will watch the next runs and mark it Verified or Came back.`);
    return;
  }
  const s = await scan();
  if (cmd === "inbox") {
    const d = readDecisions();
    const sent = s.issues.filter((i) => i.status === "sent" || i.status === "came-back");
    const files = existsSync(INBOX) ? readdirSync(INBOX).filter((f) => f.endsWith(".md")) : [];
    if (!sent.length) console.log("Inbox is empty — nothing sent to Claude Code.");
    for (const i of sent) console.log(`${i.id}  ${STATUS_LABEL[i.status]}  ${i.runs} runs  ${d.issues[i.id]?.brief ?? ""}\n    ${i.title}`);
    if (files.length) console.log(`\n${files.length} brief(s) in docs/argus/inbox/`);
    return;
  }
  if (cmd === "list") {
    const bucket = a ?? "platform";
    for (const i of s.issues.filter((x) => repeats(x) && x.bucket === bucket).slice(0, 30))
      console.log(`${i.id}  ${String(i.runs).padStart(3)} runs  ${String(i.minutesLost).padStart(4)} min  ${STATUS_LABEL[i.status].padEnd(22)} ${i.title}`);
    return;
  }
  if (cmd === "show") {
    const i = s.issues.find((x) => x.id === a);
    if (!i) throw new Error(`no issue ${a}`);
    console.log(JSON.stringify(i, null, 2));
    return;
  }
  throw new Error(`unknown command ${cmd}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e.message);
    process.exit(1);
  },
);
