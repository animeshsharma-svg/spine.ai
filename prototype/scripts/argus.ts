/**
 * Argus from the terminal — what Claude Code uses to work the inbox.
 *
 *   npx tsx scripts/argus.ts inbox                       briefs waiting for a fix
 *   npx tsx scripts/argus.ts list [bucket]               repeating issues (platform by default)
 *   npx tsx scripts/argus.ts show ARG-XXXXX              one issue, with its runs
 *   npx tsx scripts/argus.ts fix-ready ARG-XXXXX "what changed"
 *   npx tsx scripts/argus.ts triage                      the healing loop's first step: diagnose the agent-run cases that
 *                                                        did not pass (whose problem + root cause), then hand platform gaps
 *                                                        to Claude Code (briefs in docs/argus/inbox). Needs the model — run it
 *                                                        from a terminal where `claude auth status` is signed in.
 *   npx tsx scripts/argus.ts causes [days]               the tally: agent-run cases by root cause and bucket
 *   npx tsx scripts/argus.ts heal-status                 every issue in the loop: with Claude Code / fix ready / verified / came back
 *
 * Reads the same run records and writes the same data/argus/decisions.json as the
 * server, so it works with the server up or down.
 */
import { decide, healTick, readDecisions, scan, STATUS_LABEL, INBOX } from "../src/argus/argus.js";
import { readDiagnoses } from "../src/argus/diagnoses.js";
import { pendingTriage } from "../src/argus/triage.js";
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
  if (cmd === "triage") {
    const before = pendingTriage().length;
    console.log(before ? `${before} agent-run case(s) wait for a diagnosis — asking the model…` : "No agent-run case waits for a diagnosis.");
    const r = await healTick(true);
    console.log(`Diagnosed ${r.diagnosed}. ${r.sent.length ? `Sent to Claude Code: ${r.sent.join(", ")} (docs/argus/inbox/)` : "Nothing new to hand over."}`);
    if (before && !r.diagnosed) console.log("The model did not answer — run this from a terminal where `claude auth status` is signed in.");
  }
  const s = await scan();
  if (cmd === "triage") return;
  if (cmd === "causes") {
    const days = Number(a) || 14;
    const since = Date.now() - days * 86_400_000;
    const rows = s.issues.filter((i) => i.diagKey && Date.parse(i.lastSeen) >= since).sort((x, y) => (y.cases ?? 0) - (x.cases ?? 0));
    const by: Record<string, number> = {};
    for (const i of rows) by[i.bucketLabel] = (by[i.bucketLabel] ?? 0) + (i.cases ?? 1);
    console.log(`Agent-run cases that did not pass, last ${days} days, by whose problem: ${Object.entries(by).map(([k, n]) => `${k} ${n}`).join(" · ") || "none diagnosed yet"}`);
    for (const i of rows) console.log(`${i.id}  ${String(i.cases ?? 1).padStart(3)} case(s)  ${i.bucketLabel.padEnd(20)} ${STATUS_LABEL[i.status].padEnd(22)} ${i.title}\n           ${i.need ?? ""}`);
    const waiting = pendingTriage().length;
    if (waiting) console.log(`\n${waiting} more case(s) wait for a diagnosis: npx tsx scripts/argus.ts triage`);
    return;
  }
  if (cmd === "heal-status") {
    const d = readDecisions();
    const loop = s.issues.filter((i) => i.status !== "open" && i.status !== "ignored");
    if (!loop.length) console.log("Nothing is in the loop yet (no issue sent to Claude Code).");
    const order: Record<string, number> = { "came-back": 0, sent: 1, "fix-ready": 2, verified: 3 };
    for (const i of loop.sort((x, y) => (order[x.status] ?? 9) - (order[y.status] ?? 9)))
      console.log(`${i.id}  ${STATUS_LABEL[i.status].padEnd(22)} ${String(i.cases ?? i.runs).padStart(3)} ${i.cases ? "case(s)" : "run(s)"}  ${i.title}${i.since ? `\n           since the fix: ${i.since.passed} passed, ${i.since.again} hit again` : ""}${d.issues[i.id]?.fix ? `\n           fix: ${d.issues[i.id]!.fix}` : ""}`);
    console.log(`\n${Object.keys(readDiagnoses().cases).length} case(s) diagnosed so far · ${pendingTriage().length} waiting`);
    return;
  }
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
