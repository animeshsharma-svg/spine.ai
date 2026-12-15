/**
 * case-check — is each test case ready for the agents to run? (docs/Agent_Ready_Case_Format.md, 13 Dec 2026)
 *   npx tsx scripts/case-check.ts "<Google Sheet link | file.xlsx | file.csv>" [--tab "<tab name>"] [--json]
 * Per row: Ready / Needs fixing + reasons. A Google Sheet link is read through its CSV export (the sheet must be shared
 * with the link, or run on a downloaded copy). Never changes the sheet.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as XLSX from "xlsx";

const here = dirname(fileURLToPath(import.meta.url));
const GENERIC = join(here, "..", "..", "procol-ui-tests", "src", "plan", "generic");
const [, , src, ...rest] = process.argv;
const tab = rest.includes("--tab") ? rest[rest.indexOf("--tab") + 1] : undefined;
const asJson = rest.includes("--json");
if (!src) { console.log('usage: npx tsx scripts/case-check.ts "<sheet link | .xlsx | .csv>" [--tab name] [--json]'); process.exit(2); }

const VAGUE = /\b(some|any|valid|etc\.?|appropriate|correct value|proper(ly)?|relevant|suitable|as required|as needed|as applicable)\b/i;
const SETTING_WORDS = /\b(setting|configuration|config|enabled|disabled|switched on|switched off|turn(ed)? on|turn(ed)? off)\b/i;
const SCREEN_WORD = /"[^"]{2,60}"|“[^”]{2,60}”/;
const NUMBER = /\d/;
const STEP_SPLIT = /\n+|(?<=\.)\s+(?=\d+\.)/;

/** every label spine knows: generic/knownLabels.json (labels), labels.seen.json (text), deployedLabels.json (files[].labels / text) */
function knownLabels(): Set<string> {
  const out = new Set<string>();
  const add = (t: unknown) => { if (typeof t === "string" && t.trim()) out.add(t.trim().toLowerCase()); };
  const walk = (v: any, depth = 0) => {
    if (depth > 6 || v == null) return;
    if (typeof v === "string") return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    if (typeof v === "object") { for (const [k, x] of Object.entries(v)) { if (/^(text|label|name|title)$/.test(k)) add(x); else walk(x, depth + 1); } }
  };
  for (const f of ["knownLabels.json", "labels.seen.json", "deployedLabels.json"]) {
    const p = join(GENERIC, f);
    if (!existsSync(p)) continue;
    try { const j = JSON.parse(readFileSync(p, "utf8")); if (f === "knownLabels.json" && j.labels && typeof j.labels === "object" && !Array.isArray(j.labels)) Object.keys(j.labels).forEach(add); walk(j); } catch { /* skip */ }
  }
  return out;
}

async function loadRows(): Promise<Record<string, string>[]> {
  let buf: Buffer;
  const m = src.match(/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
  if (m) {
    const gid = src.match(/[#&?]gid=(\d+)/)?.[1];
    const url = `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? `&gid=${gid}` : ""}`;
    const r = await fetch(url, { redirect: "follow" });
    if (!r.ok) throw new Error(`the sheet could not be read (${r.status}) — share it with the link, or run on a downloaded copy`);
    buf = Buffer.from(await r.arrayBuffer());
  } else {
    if (!existsSync(src)) throw new Error(`no such file: ${src}`);
    buf = readFileSync(src);
  }
  const wb = XLSX.read(buf, { type: "buffer" });
  const name = tab && wb.SheetNames.includes(tab) ? tab : wb.SheetNames.find((n) => /case/i.test(n)) ?? wb.SheetNames[0];
  return XLSX.utils.sheet_to_json<Record<string, string>>(wb.Sheets[name], { defval: "" }).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), String(v ?? "").trim()])));
}

const col = (r: Record<string, string>, ...names: RegExp[]) => { for (const [k, v] of Object.entries(r)) if (names.some((n) => n.test(k))) return v; return ""; };

(async () => {
  const rows = await loadRows();
  const known = knownLabels();
  const ids = new Set(rows.map((r) => col(r, /^test ?case ?id$/i)).filter(Boolean));
  const out: Array<{ id: string; ready: boolean; reasons: string[]; unknownWords: string[] }> = [];
  for (const r of rows) {
    const id = col(r, /^test ?case ?id$/i) || "(no id)";
    const pre = col(r, /^pre-?conditions?$/i);
    const steps = col(r, /^(test ?steps|steps)$/i);
    const expected = col(r, /^expected ?results?$/i);
    const configs = col(r, /^configs?( ?needed)?$/i);
    const cont = col(r, /^continues ?from$/i);
    const role = col(r, /^(user ?role|role)$/i);
    const reasons: string[] = [];
    const stepList = steps.split(STEP_SPLIT).map((s) => s.trim()).filter(Boolean);
    if (!stepList.length) reasons.push("no Test Steps");
    if (stepList.length > 15) reasons.push(`${stepList.length} steps — split and chain with Continues From (at most ~15)`);
    const noScreenWord = stepList.filter((s) => !SCREEN_WORD.test(s) && !/^\d*\.?\s*(log ?in|sign ?in|check:|repeat|use the|have |let |wait|give|keep|move)/i.test(s) && !/\b(click|open|type|pick|select|tick|untick|upload|download|press|choose|enter|quote|bid|award|submit|publish|withdraw|save|fill|drag|hover)\b/i.test(s));
    if (noScreenWord.length) reasons.push(`${noScreenWord.length} step(s) with no screen word in quotes and no action word: "${noScreenWord[0].slice(0, 60)}"`);
    const vague = [pre, steps, expected].map((t) => t.match(VAGUE)?.[0]).filter(Boolean);
    if (vague.length) reasons.push(`vague word(s): ${[...new Set(vague)].join(", ")}`);
    if (pre && !/^(none|-|fresh)$/i.test(pre) && !NUMBER.test(pre) && /\b(rfq|rfp|auction|event|po|purchase order|pr|line item|vendor|bid|quote)\b/i.test(pre)) reasons.push("Pre-conditions name a state without numbers (how many line items, quantities, prices, which vendors)");
    const checks = (expected.match(/\b(check|verify|see|shows?|displayed|message|status)\b/gi) ?? []).length;
    const subjects = expected.split(/[;.]\s+/).filter((s) => s.trim()).length;
    if (subjects > 3 && checks > 3) reasons.push("more than one check in Expected Result — split the case");
    // tied to a step: asked only when the expected result holds several checks (one-sentence results read fine as the end state)
    if (!/\bstep \d+/i.test(expected) && stepList.length > 3 && subjects >= 3 && expected && !/^(ready|-)/i.test(expected)) reasons.push("Expected Result holds several checks not tied to steps (write \"Step n: …\")");
    if (/\b(refus|reject|not allowed|cannot|blocked|error)\b/i.test(expected) && !/"[^"]+"|“[^”]+”/.test(expected)) reasons.push("a refusal without the exact message in quotes");
    if (SETTING_WORDS.test(`${pre}\n${steps}`) && (!configs || /^(none|-)$/i.test(configs))) reasons.push("the case names a setting but Configs Needed is empty / None");
    if (cont && !/^(fresh|-|none)$/i.test(cont) && !ids.has(cont)) reasons.push(`Continues From "${cont}" is not a case in this sheet`);
    if (/\b(approver|second buyer|another user|other user|colleague)\b/i.test(`${pre}\n${steps}`) && !/\((.*?)\)|named|role/i.test(role + pre)) reasons.push("a second person is mentioned but not named (who, by role)");
    const quoted = [...`${steps}\n${expected}`.matchAll(/"([^"]{2,60})"|“([^”]{2,60})”/g)].map((m) => (m[1] ?? m[2]).trim()).filter((w) => !/^(qa[_ ]|rfx-|po\/|\d)/i.test(w));
    const unknown = [...new Set(quoted.filter((w) => !known.has(w.toLowerCase()) && !known.has(w.toLowerCase().replace(/\s*>.*$/, ""))))];
    out.push({ id, ready: reasons.length === 0, reasons, unknownWords: unknown.slice(0, 6) });
  }
  const ready = out.filter((o) => o.ready).length;
  if (asJson) { console.log(JSON.stringify({ total: out.length, ready, rows: out }, null, 1)); return; }
  for (const o of out) console.log(`${o.id}: ${o.ready ? "Ready" : `Needs fixing — ${o.reasons.join("; ")}`}${o.unknownWords.length ? ` [screen words spine has not seen: ${o.unknownWords.map((w) => `"${w}"`).join(", ")} — the lead teaches spine first]` : ""}`);
  console.log(`\n${ready} of ${out.length} rows Ready; ${out.length - ready} need fixing.`);
})().catch((e) => { console.error(e.message); process.exit(1); });
