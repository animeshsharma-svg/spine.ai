/**
 * In-Principle Approval feature-OFF cases (IPA-FLG-*, ELG-016): switch the company's
 * in_principle_approval_price_recovery off, run one or more plan journeys on screen, and switch it back —
 * through withSettings, so a stop half-way is restored at the next start-up (data/settings-pending.json).
 * The tester approved switching this setting on Amity for the run, always back right after (config/qa-workspaces.json).
 *
 *   npx tsx scripts/ipa-flag-run.ts <plan.json> [more plans…] [--company 55379]
 */
import { spawnSync } from "node:child_process";
import { withSettings } from "../src/checks/companySettings.js";

const args = process.argv.slice(2);
const at = args.indexOf("--company");
const company = at >= 0 ? Number(args[at + 1]) : 55379;
const plans = args.filter((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1));
if (!plans.length) throw new Error("usage: ipa-flag-run.ts <plan.json> [more…] [--company 55379]");

const KEY = "in_principle_approval_price_recovery";
const r = await withSettings(
  company,
  [{ key: KEY, value: false, why: "the In-Principle feature-OFF cases" }],
  "IPA-FLG",
  (l) => console.log(`[setting] ${l}`),
  async () =>
    plans.map((p) => {
      console.log(`[flag] running ${p} with the feature OFF`);
      const run = spawnSync("npx", ["tsx", "scripts/ui-plan-run.ts", p, "--c", String(company)], { stdio: "inherit" });
      return { plan: p, exit: run.status };
    }),
);
if ("refused" in r) {
  console.log(`[flag] not run: ${r.refused}`);
  process.exit(1);
}
console.log(`[flag] done: ${r.result.map((x) => `${x.plan.split("/").pop()} exit ${x.exit}`).join(", ")}; changed ${r.changed.map((c) => `${c.key} ${JSON.stringify(c.from)}→${JSON.stringify(c.to)}→back`).join(", ") || "nothing"}`);
process.exit(0);
