// Dry run of a feature pack's cases in-process (no server): npx tsx scripts/_pack-dry.ts <pack id> [from] [to]
import "dotenv/config";
process.env.SPINE_PACK_STATE_TAG ??= "dry"; // never share the server's run state
import { listPacks, runFeatureCase, sheetRowOf } from "../src/packs/index.js";
const [packId, fromS, toS] = process.argv.slice(2);
const pack = listPacks().find((p) => p.id === packId);
if (!pack) throw new Error(`no pack ${packId}: ${listPacks().map((p) => p.id).join(", ")}`);
const from = Number(fromS ?? 1) - 1; const to = Number(toS ?? pack.cases.length);
for (const c of pack.cases.slice(from, to)) {
  const t0 = Date.now();
  console.log(`\n=== ${c.id} ${c.title}`);
  const r = await runFeatureCase(sheetRowOf(pack, c), (l) => console.log(`   ${l}`));
  console.log(`>>> ${r.status} (${Math.round((Date.now() - t0) / 1000)} s): ${r.why}`);
  if (r.bug) console.log(`    BUG: ${r.bug.title} @ ${r.bug.where ?? ""}`);
}
process.exit(0);
