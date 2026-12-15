/**
 * Bug sheets → one list of bugs, whatever layout the sheet was written in.
 *
 * The team writes bugs in a few layouts: the house "Internal RFX_Bugs" one (Issue ID · Bug (one line) · … · Description ·
 * Steps to Reproduce), a "Bug Sheet" tab beside test cases (Bug ID · Bug Title / What is wrong · Steps · Expected ·
 * Actual), and the hunt's "How to reproduce" tab (Bug ID · Steps · Expected · Actual · Exact request). A workbook's
 * tabs that describe the same bug id are merged into one bug.
 *
 * Only reads. A sheet whose header has no bug id AND bug title column is not a bug sheet (a test-case tab with a
 * "Bug ID" link column is skipped that way).
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import * as XLSX from "xlsx";

export interface SheetBug {
  /** `<workbook file name>#<bug id>` — ids repeat between sheets (B01, BUG-01 …) */
  key: string;
  id: string;
  file: string;
  title: string;
  feature: string;
  module: string;
  priority: string;
  description: string;
  steps: string;
  expected: string;
  actual: string;
  request: string;
  status: string;
  /** a hash of the words above: a bug whose words change is learned again */
  hash: string;
}

const ALIAS: Record<keyof Omit<SheetBug, "key" | "file" | "hash">, RegExp> = {
  id: /^(issue id|bug id|bug no\.?|bug #|id)$/i,
  title: /^(bug \(one line\)|bug title|what is wrong|bug|title|summary)$/i,
  feature: /^(feature|module \/ area|area)$/i,
  module: /^(module|screen path|where)$/i,
  priority: /^(priority|severity)$/i,
  description: /^(description|why \/ impact|details)$/i,
  steps: /^(steps to reproduce|steps|how to reproduce)$/i,
  expected: /^(expected|expected result|expected behaviour|expected behavior)$/i,
  actual: /^(actual|actual result|actual behaviour|actual behavior)$/i,
  request: /^exact request/i,
  status: /^(dev\s+status|status)$/i,
};
const norm = (h: unknown) => String(h ?? "").replace(/\s+/g, " ").trim().replace(/\s*\(.*$/, (m) => (/^exact request/i.test(String(h)) ? m : "")).trim();
/** a bug the team took back is not a lesson */
const WITHDRAWN = /withdrawn|not a bug|invalid|duplicate of|works as (designed|intended)/i;

function columns(header: unknown[]): Partial<Record<keyof typeof ALIAS, number>> {
  const out: Partial<Record<keyof typeof ALIAS, number>> = {};
  header.forEach((h, i) => {
    const t = norm(h);
    for (const [k, re] of Object.entries(ALIAS) as Array<[keyof typeof ALIAS, RegExp]>) if (out[k] === undefined && (re.test(t) || re.test(String(h ?? "").trim()))) { out[k] = i; break; }
  });
  return out;
}

/** Every bug in one workbook. Tabs with the same bug id are merged (the first non-empty value of a field wins). */
export function bugsOfWorkbook(path: string): SheetBug[] {
  let wb: XLSX.WorkBook;
  try { wb = XLSX.read(readFileSync(path), { type: "buffer" }); } catch { return []; }
  const file = basename(path);
  const byId = new Map<string, Omit<SheetBug, "key" | "hash" | "file">>();
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, blankrows: false, defval: "" });
    let head = -1, col: ReturnType<typeof columns> = {};
    for (let i = 0; i < Math.min(rows.length, 8); i++) {
      const c = columns(rows[i] ?? []);
      // a bug sheet names its bug and says what is wrong; a test-case tab with a "Bug ID" link column has no such column
      if (c.id !== undefined && (c.title !== undefined || (c.steps !== undefined && c.actual !== undefined))) { head = i; col = c; break; }
    }
    if (head < 0) continue;
    if ((rows[head] ?? []).some((h) => /^(test case id|scenario id)$/i.test(norm(h)))) continue;
    for (const r of rows.slice(head + 1)) {
      const get = (k: keyof typeof ALIAS) => (col[k] === undefined ? "" : String((r as unknown[])[col[k]!] ?? "").trim());
      const id = get("id");
      if (!id || id.length > 40) continue;
      const was = byId.get(id) ?? { id, title: "", feature: "", module: "", priority: "", description: "", steps: "", expected: "", actual: "", request: "", status: "" };
      for (const k of Object.keys(ALIAS) as Array<keyof typeof ALIAS>) if (k !== "id" && !(was as any)[k] && get(k)) (was as any)[k] = get(k);
      byId.set(id, was);
    }
  }
  const out: SheetBug[] = [];
  for (const b of byId.values()) {
    if (!b.title && !b.description && !b.actual) continue;
    if (WITHDRAWN.test(`${b.title} ${b.status}`)) continue;
    const hash = createHash("sha1").update([b.title, b.description, b.steps, b.expected, b.actual, b.request].join("\n")).digest("hex").slice(0, 12);
    out.push({ ...b, file, key: `${file}#${b.id}`, hash });
  }
  return out;
}

/** The workbooks in a folder (not its sub-folders) that hold at least one bug, newest first. */
export function bugWorkbooks(dir: string): Array<{ path: string; mtime: number }> {
  let names: string[] = [];
  try { names = readdirSync(dir); } catch { return []; }
  return names
    .filter((n) => /\.xlsx$/i.test(n) && !n.startsWith("~$") && /bug/i.test(n))
    .map((n) => ({ path: join(dir, n), mtime: statSync(join(dir, n)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
}
