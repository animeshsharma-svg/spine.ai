/**
 * Dump spine's team tables (/api/agent-runs/team) as four JSON files for the team page
 * (https://claude.ai/artifact/M7nkNA7emijDWT569JHFFf, datasets runs / bugs / waiting / fixes).
 *   npx tsx agents/spine-mcp/team-page-dump.ts [outDir]   (default: prototype/data/evidence/team-page)
 * Then the lead uploads the four files with the artifacts connector (upload_asset) and points each
 * datasets/<id>.source.url at the new /_blob/<id>, with updated.at = now. Nothing else on the page changes.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const base = process.env.SPINE_URL ?? "http://127.0.0.1:4340";
const out = process.argv[2] ?? join(process.cwd(), "prototype", "data", "evidence", "team-page");
const flat = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null || ["string", "number", "boolean"].includes(typeof v) ? v : JSON.stringify(v)]));
const d = await (await fetch(`${base}/api/agent-runs/team`)).json();
mkdirSync(out, { recursive: true });
for (const k of ["runs", "bugs", "waiting", "fixes"]) {
  const rows = (d[k] ?? []).map(flat);
  writeFileSync(join(out, `${k}.json`), JSON.stringify(rows, null, 0));
  console.log(`${k}: ${rows.length} rows → ${join(out, `${k}.json`)}`);
}
