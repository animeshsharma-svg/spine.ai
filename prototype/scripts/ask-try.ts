/**
 * TRY "ASK AS YOU GO" FROM THE TERMINAL — run some cases of a session's sheet; when one gets stuck the question
 * is printed, and the answer given for that case on the command line is sent back, as a tester would on Home.
 *
 *   npx tsx scripts/ask-try.ts <session id> SSR-008 SSR-009 --say SSR-008="Any end time over 30 minutes ahead is fine" --say SSR-009="…"
 *
 * A case with no --say gets no answer: its first result stands and keeps its question. --company <id> (default: the session's).
 */
import "dotenv/config";
import { answerRunAsk, loadSheetRun, runSheetCases } from "../src/checks/sheetRunner.js";
import { restorePendingSettings } from "../src/checks/companySettings.js";
import { loadSession } from "../src/session/store.js";

const args = process.argv.slice(2);
const says = new Map<string, string>();
const ids: string[] = [];
let company = 0;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--say") { const [k, ...v] = args[++i].split("="); says.set(k.toUpperCase(), v.join("=")); }
  else if (args[i] === "--company") company = Number(args[++i]);
  else if (i > 0) ids.push(args[i].toUpperCase());
}
const s = loadSession(args[0]);
if (!s) { console.error("No such session."); process.exit(1); }
const runIds: string[] = (s.execution as any)?.runIds ?? [];
const last = runIds.length ? loadSheetRun(runIds[runIds.length - 1]) : null;
const cases = (last?.cases ?? []).filter((r) => ids.includes(r.id.toUpperCase()) && r.case).map((r) => r.case!);
if (!cases.length) { console.error("None of those cases is in the session's last run."); process.exit(1); }
company ||= s.env?.companyId ?? 198678;
await restorePendingSettings().catch(() => undefined);
const t0 = Date.now();
const at = () => `[${Math.round((Date.now() - t0) / 1000)}s]`;
const run = await runSheetCases(cases, {
  companyId: company, companyName: s.env?.companyName, sheet: `ask-try-${s.id}`, headed: false, repair: "light", understand: false, askWaitMin: 1,
  onAsk: (a) => {
    console.log(`\n${at()} ASKS  ${a.text}\n        ${a.why}\n        choices: ${a.options.map((o) => o.label).join(" / ")}${a.free ? ` / or: ${a.free}` : ""}`);
    const mine = a.caseIds.map((id) => says.get(id.toUpperCase())).find(Boolean);
    if (mine) setTimeout(() => { console.log(`${at()} ANSWER  ${mine}`); answerRunAsk(null, a.id, mine); }, 1500);
    else console.log(`${at()} (no answer given for ${a.caseIds.join(", ")})`);
  },
  emit: (e: any) => {
    if (e.type === "answered") console.log(`${at()} → ${e.did}`);
    else if (e.type === "case-start") console.log(`\n${at()} RUNS  ${e.id}  ${e.title}`);
    else if (e.type === "case-done") console.log(`${at()} DONE  ${e.result.id}  ${e.result.status} — ${String(e.result.why).slice(0, 420)}`);
    else if (e.type === "waiting") console.log(`${at()} waiting for an answer on ${e.cases} case(s)`);
  },
});
console.log(`\n${run.id}: ${run.cases.map((c) => `${c.id} ${c.status}`).join(" · ")}`);
process.exit(0);
