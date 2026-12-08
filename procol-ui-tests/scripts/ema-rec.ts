// Results ledger for the email-approval run: one row per case id (Pass / Fail / Blocked / Not Run / Observation).
//   npx tsx scripts/ema-rec.ts --id EMA-APR-009 --status Pass --actual "…what was seen…" [--shots a.png,b.png] [--bug "one line"] [--list]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const F = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals/results.json";
const R: any = JSON.parse(existsSync(F) ? readFileSync(F, "utf8") : '{"results":{}}');
const arg = (k: string, d?: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
if (process.argv.includes("--list")) { for (const [id, r] of Object.entries<any>(R.results)) console.log(id, r.status, "|", r.actual.slice(0, 120)); process.exit(0); }
const id = arg("--id")!, status = arg("--status")!, actual = arg("--actual", "")!;
const shots = (arg("--shots", "") || "").split(",").map((s) => s.trim()).filter(Boolean);
R.results[id] = { status, actual, shots, bug: arg("--bug") || undefined, at: new Date().toISOString() };
writeFileSync(F, JSON.stringify(R, null, 1));
console.log("recorded", id, status, `(${Object.keys(R.results).length} rows)`);
