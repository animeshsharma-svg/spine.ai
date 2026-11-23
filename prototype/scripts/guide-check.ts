/**
 * The home screen's guide, checked without a browser: the view of a saved session reads in plain words, and the
 * reasons of recent runs come out as short sentences with no code in them.
 *
 *   npx tsx scripts/guide-check.ts [sessionId]      print the view of one session (default: the latest that ran)
 *   npx tsx scripts/guide-check.ts --why            every distinct reason of the last 120 runs, before → after
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { guideView, plainWhy } from "../src/session/guide.js";
import { listSessions, loadSession } from "../src/session/store.js";

const here = dirname(fileURLToPath(import.meta.url));
const CODE = /[{}\[\]_]|\b(locator|selector|timeout|HTTP|API|uuid|json|payload|endpoint|null)\b|\d{4,}ms/;

if (process.argv.includes("--why")) {
  const dir = join(here, "..", "data", "sheet-runs");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => join(dir, f)).sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs).slice(-120);
  const seen = new Set<string>(); let n = 0, codish = 0;
  for (const f of files) {
    let r: any; try { r = JSON.parse(readFileSync(f, "utf8")); } catch { continue; }
    for (const c of r.cases ?? []) {
      const out = plainWhy(c.status, c.why);
      const key = out.replace(/\d+/g, "N").slice(0, 70);
      if (seen.has(key)) continue;
      seen.add(key); n++;
      const bad = CODE.test(out.replace(/“[^”]*”/g, ""));
      if (bad) codish++;
      console.log(`${bad ? "!! " : "   "}[${c.status}] ${out}\n        was: ${String(c.why).replace(/\s+/g, " ").slice(0, 170)}`);
    }
  }
  console.log(`\n${n} distinct reasons, ${codish} still read like code`);
} else {
  const id = process.argv[2] ?? listSessions().find((x) => x.step === "run")?.id;
  const s = id ? loadSession(id) : null;
  if (!s) { console.error("no such session"); process.exit(1); }
  const v = guideView(s);
  const brief = { ...v, cases: v.cases ? { ...v.cases, groups: v.cases.groups.map((g) => ({ module: g.module, cases: g.cases.slice(0, 2) })) } : null, run: v.run ? { ...v.run, results: v.run.results.slice(0, 6) } : null };
  console.log(JSON.stringify(brief, null, 1));
}
