/**
 * The PRD screen's Excel export, from the command line — the same file the Excel button downloads, built by the
 * page's own code (public/prdSheet.js + public/bugsExport.js) — then checked cell by cell (2 Dec, a client sheet):
 *
 *   npx tsx scripts/prd-export.ts <prd id> [out.xlsx] [--server http://127.0.0.1:4300]
 *
 * Checks, each printed PASS / FAIL: no "[object Object]", no step numbered twice, no long cell that differs from
 * the case it came from (a cut cell), a Negative case present, every coverage label agreeing with its cases' types,
 * every PRD case id realised, contiguous ids. Exits 1 when a check fails.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { checksIn, sidesOf, harnessNeed, HARNESS_TAG } from "../src/prd/caseText.ts";

const args = process.argv.slice(2);
const id = args.find((a) => /^prd-/.test(a));
if (!id) {
  console.error("usage: npx tsx scripts/prd-export.ts <prd id> [out.xlsx] [--server http://127.0.0.1:4300]");
  process.exit(2);
}
const server = args[args.indexOf("--server") + 1] && args.includes("--server") ? args[args.indexOf("--server") + 1] : "http://127.0.0.1:4300";
const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

const cur: any = await (await fetch(`${server}/api/prd?id=${id}`)).json();
if (cur.error) throw new Error(cur.error);

const window: any = { location: { origin: server } };
let blob: Blob | undefined;
const ctx = vm.createContext({
  window, TextEncoder, Blob, console,
  URL: { createObjectURL: (b: Blob) => ((blob = b), "blob:x"), revokeObjectURL() {} },
  document: { createElement: () => ({ click() {}, remove() {} }), body: { appendChild() {} } },
  setTimeout,
});
for (const f of ["prdSheet.js", "bugsExport.js"]) vm.runInContext(readFileSync(join(PUBLIC, f), "utf8"), ctx, { filename: f });
const built = window.spinePrdSheet.build(cur);
window.spineBugExport.xlsx(built.rows, { name: built.name, sheet: "Test cases", columns: built.columns, title: built.title, extra: built.extra, summary: [["Type", (c: any) => c.type, null], ["Priority", (c: any) => c.priority, null]] });
const out = resolve(args.find((a) => a.endsWith(".xlsx")) ?? `${built.name}.xlsx`);
writeFileSync(out, Buffer.from(await blob!.arrayBuffer()));
console.log(`wrote ${out} — ${built.rows.length} case(s)`);

// ── the checks, on the cells as written ─────────────────────────────────────
const unxml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const cellsOf = (xml: string) => [...xml.matchAll(/<c r="([A-Z]+)(\d+)"[^>]*><is><t xml:space="preserve">([\s\S]*?)<\/t><\/is><\/c>/g)].map((m) => ({ col: m[1], row: Number(m[2]), v: unxml(m[3]) }));
const main = cellsOf(window.spineBugExport.sheetXml(built.rows, built.columns)).filter((c) => c.row > 1);
const sp = window.spinePrdSheet;
const results: Array<[boolean, string]> = [];
const check = (ok: boolean, what: string) => results.push([ok, what]);

check(!main.some((c) => c.v.includes("[object Object]")), 'no cell holds "[object Object]"');
check(!main.some((c) => /^\d+\.\s+\d+\./m.test(c.v)), "no step numbered twice");
const sources = new Set(built.rows.flatMap((r: any) => [[r.module || cur.prd.module, r.side].filter(Boolean).join(" · "), r.scenario, sp.cellText(r.preconditions), sp.numberSteps(r.steps), sp.cellText(r.testData), sp.cellText(r.expected), sp.qaCell(r), r.prdRef ?? ""]));
const cut = main.filter((c) => c.v.length > 40 && !sources.has(c.v) && !/ · /.test(c.v));
check(!cut.length, `no cell differs from its source text${cut.length ? ` (${cut.map((c) => `${c.col}${c.row}`).join(", ")})` : ""}`);
const types = built.rows.reduce((m: Record<string, number>, r: any) => ((m[r.type] = (m[r.type] ?? 0) + 1), m), {});
check((types.Negative ?? 0) > 0, `Negative cases present (types: ${Object.entries(types).map(([k, n]) => `${k} ${n}`).join(", ")})`);
const byId = new Map(built.rows.map((r: any) => [r.id, r]));
const badCov = (cur.coverage ?? []).filter((x: any) => {
  const t = [...new Set(x.cases.map((id: string) => (byId.get(id) as any)?.type))].sort().join("+");
  return t !== [...(x.types ?? [])].sort().join("+") && x.state !== "Precondition / N/A";
});
check(!badCov.length, `every coverage label matches its cases' types${badCov.length ? ` (${badCov.map((x: any) => x.rule.id).join(", ")})` : ""}`);
const refs = new Set(built.rows.flatMap((r: any) => String(r.prdRef ?? "").match(/\b[A-Z][A-Z0-9]*[_-]\d+\b/g) ?? []));
const missing = (cur.prd.prdCases ?? []).filter((p: any) => !refs.has(p.id)).map((p: any) => p.id);
check(!missing.length, `every PRD case realised${missing.length ? ` (missing ${missing.join(", ")})` : ` (${(cur.prd.prdCases ?? []).length})`}`);
// the refinement rules (11 Dec): at most 3 checks, one side, a PRD ref in QA Comment, dev tooling flagged
const many = built.rows.filter((r: any) => checksIn(r.expected) > 3).map((r: any) => `${r.id} (${checksIn(r.expected)})`);
check(!many.length, `every case has at most 3 checks${many.length ? ` (${many.join(", ")})` : ""}`);
const twoSides = built.rows.filter((r: any) => sidesOf(r).length > 1).map((r: any) => r.id);
check(!twoSides.length, `no case tests both sides${twoSides.length ? ` (${twoSides.join(", ")})` : ""}`);
const noRef = main.filter((c) => c.col === "M" && !/PRD ref: /.test(c.v)).map((c) => `M${c.row}`);
check(!noRef.length, `every QA Comment carries the PRD ref${noRef.length ? ` (${noRef.join(", ")})` : ""}`);
const hidden = built.rows.filter((r: any) => harnessNeed(r) && !String(r.scenario).startsWith(HARNESS_TAG)).map((r: any) => r.id);
check(!hidden.length, `every case needing dev tooling is flagged ${HARNESS_TAG}${hidden.length ? ` (${hidden.join(", ")})` : ""}`);
const bugNoId = built.rows.filter((r: any) => r.type === "Bug-confirm" && !/\b[A-Z][A-Z0-9]{1,9}-\d{1,6}\b/.test(`${r.qaComment ?? ""} ${r.expected}`)).map((r: any) => r.id);
check(!bugNoId.length, `Bug-confirm only with a bug id${bugNoId.length ? ` (${bugNoId.join(", ")})` : ""}`);
const sids = [...new Set(built.rows.map((r: any) => r.scenarioId).filter(Boolean))] as string[];
check(sids.every((s, i) => s === `TS-${String(i + 1).padStart(2, "0")}`), `scenario ids contiguous (${sids.join(" ")})`);
for (const [ok, what] of results) console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
process.exit(results.every(([ok]) => ok) ? 0 : 1);
