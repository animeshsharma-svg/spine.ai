/**
 * Does the tester's review stick? (learn/caseFeedback.ts, 15 Dec 2026)
 *
 *   write 1  blind — the writer as it is
 *   review   reject 4 of write 1's cases (with a reason), add 2 the tester wrote, reword 1
 *   write 2  WITH the review (the prompt block) — and write 3 WITHOUT it (the control), at the same time
 *   then     the code's applyReview on write 2, as "Write again" does
 *
 * Counts, per write: rejected cases back (strict match the code enforces · loose match, a rewording the code
 * cannot catch), the added cases repeated, the reworded case in the tester's words. Uses its own feedback file,
 * never the real one. npx tsx scripts/feedback-loop-eval.ts [prd-id]   → eval/results/feedback-loop/<prd>-<time>.json
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: join(ROOT, ".env") });
const OUT = join(ROOT, "eval", "results", "feedback-loop");
mkdirSync(OUT, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
process.env.CASE_FEEDBACK_FILE = join(OUT, `store-${stamp}.json`);

const { writeCases, applyReview } = await import("../src/routes/prd.js");
const { syncFromSet, feedbackFor, sameCase } = await import("../src/learn/caseFeedback.js");
const id = process.argv[2] ?? "prd-mxnodpfm";
const prd = JSON.parse(readFileSync(join(ROOT, "data", "prd", `${id}.json`), "utf8"));
const say = (m: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
// a rewording the code does not catch, for counting only: most content words shared
const loose = (a: string, b: string) => {
  const w = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((x) => x.length > 3).map((x) => x.slice(0, 5)));
  const A = w(a), B = w(b); let n = 0; for (const x of A) if (B.has(x)) n++;
  return n / (A.size + B.size - n || 1) >= 0.5;
};

say(`write 1 (blind): ${prd.name}`);
const w1 = (await writeCases(prd)).cases;
say(`write 1: ${w1.length} cases`);

// the review: harness cases and observations first (what testers throw out), then spread over the set
const pick: any[] = [];
for (const c of w1) if (pick.length < 2 && /needs dev harness/i.test(c.scenario + (c.harness ?? ""))) pick.push(c);
for (const c of w1) if (pick.length < 3 && !pick.includes(c) && c.type === "Observation") pick.push(c);
for (let i = 3; pick.length < 4 && i < w1.length; i += 5) if (!pick.includes(w1[i])) pick.push(w1[i]);
const reasons = ["Not needed", "Not needed", "Wrong", "Duplicate"];
const table: any[] = w1.map((c) => ({ ...c }));
pick.forEach((p, k) => { const c = table.find((x) => x.id === p.id)!; c.rejected = { reason: reasons[k] }; c.keep = false; });
const ed = table.find((c) => !c.rejected && c.type === "Positive") ?? table.find((c) => !c.rejected)!;
const edOld = ed.scenario;
ed.editedFrom = { scenario: ed.scenario, expected: ed.expected };
ed.scenario = `${ed.scenario.replace(/\.$/, "")} and the choice stays after saving`;
const added = [
  { id: "TC-99.01", scenario: "Paste a 300-character value into a searchable dropdown's search box", expected: "The list filters without an error and the page stays usable.", steps: ["Open Create Intake Request", "Paste 300 characters into the Request Type search"], origin: "tester", addedId: "add-eval-1", type: "Edge", priority: "P2", layer: "UI", status: "Suggested" },
  { id: "TC-99.02", scenario: "Keyboard only: pick a request type with arrow keys and Enter", expected: "The highlighted option is selected and shown in the field.", steps: ["Open Create Intake Request", "Tab to Request Type", "Arrow down twice, press Enter"], origin: "tester", addedId: "add-eval-2", type: "Positive", priority: "P1", layer: "UI", status: "Suggested" },
];
table.push(...added);
say(`review: rejected ${pick.map((p) => `“${p.scenario}”`).join(", ")}; reworded “${edOld}”; added 2`);
console.log(syncFromSet(prd.key, prd.module, table));
const fb = feedbackFor(prd.key, prd.module);

say("write 2 (with the review) and write 3 (control, without) — at the same time");
const [w2, w3] = await Promise.all([writeCases(prd, fb).then((r) => r.cases), writeCases(prd).then((r) => r.cases)]);
const after = applyReview(w2, fb, table);

const measure = (cs: any[]) => ({
  cases: cs.length,
  rejectedBackStrict: pick.filter((p) => cs.some((c) => sameCase(c.scenario, p.scenario))).length,
  rejectedBackLoose: pick.filter((p) => cs.some((c) => loose(c.scenario, p.scenario))).length,
  looseMatches: pick.map((p) => ({ rejected: p.scenario, back: cs.filter((c) => loose(c.scenario, p.scenario)).map((c) => c.scenario) })).filter((x) => x.back.length),
  addedRepeated: added.filter((a) => cs.some((c) => c.origin !== "tester" && loose(c.scenario, a.scenario))).length,
  addedPresent: added.filter((a) => cs.some((c) => c.origin === "tester" && c.addedId === a.addedId)).length,
  rewordedTheirWay: cs.some((c) => c.scenario === ed.scenario),
});
const result = { prd: prd.name, at: stamp, rejected: pick.map((p) => ({ title: p.scenario, type: p.type })), reworded: { from: edOld, to: ed.scenario },
  write1: { cases: w1.length }, write2WithReview: measure(w2), write3Control: measure(w3), write2AfterCode: { ...measure(after.cases), said: after.said } };
writeFileSync(join(OUT, `${id}-${stamp}.json`), JSON.stringify({ ...result, cases: { w1, w2, w3, after: after.cases } }, null, 1));
console.log(JSON.stringify(result, null, 1));
say(`saved ${join(OUT, `${id}-${stamp}.json`)}`);
