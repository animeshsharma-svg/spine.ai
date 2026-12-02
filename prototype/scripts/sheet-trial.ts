/**
 * A PLAN WRITTEN OUT — the first modules of a plan made by scripts/outline-trial.ts, written by today's writer the
 * way the sheet's own loop does it (settings named, silent results settled, each case pointing to the one it starts from).
 *
 *   npx tsx scripts/sheet-trial.ts <session.json> <prd file> <outline.json> <out.json> [modules=4]
 * Nothing is saved to any session or sheet; <out.json> holds rows scripts/style_profile.py can read (--rows).
 */
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { __writeBatch, chained, type Outline } from "../src/session/moduleWriter.js";
import { namedConfigs } from "../src/session/configNames.js";
import { settleExpected } from "../src/session/silentResult.js";
import { dropSignIn, forPerson, knownWords, needsAnotherPerson, unquoteUnknown } from "../src/session/wordsOnScreen.js";

const [sessFile, prdFile, outlineFile, outFile, nMods = "4"] = process.argv.slice(2);
const s = JSON.parse(readFileSync(sessFile, "utf8"));
const prd = readFileSync(prdFile, "utf8");
const o: Outline = JSON.parse(readFileSync(outlineFile, "utf8")).outline;
const clean = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim();
const settingsNow = (s.env?.snapshot?.settings?.key ?? {}) as Record<string, unknown>;
const built: Array<{ id: string; title: string; leaves: string }> = [];
const companyId = s.env?.companyId as number | undefined;
const known = knownWords(prd, companyId, (s.understanding?.flows ?? []).map((f: any) => f.steps.join(" ")).join(" "));
let dropped = 0, persons = 0, signIns = 0;
const rows: any[] = [];
for (const m of o.modules.slice(0, Number(nMods))) {
  const order = [...m.scenarios].sort((a, b) => (a.type === "Negative" ? 0 : a.type === "Edge" ? 1 : 2) - (b.type === "Negative" ? 0 : b.type === "Edge" ? 1 : 2));
  let n = 0;
  for (let i = 0; i < order.length; i += 7) {
    const batch = order.slice(i, i + 7);
    const got = await __writeBatch(s.understanding, o, m, batch, prd, settingsNow, built, companyId);
    got.forEach((c: any, k: number) => {
      const plan = batch[k]; const title = clean(c?.title) || plan?.title || "";
      const steps = (Array.isArray(c?.steps) ? c.steps : String(c?.steps ?? "").split(/\n+/)).map(clean).filter(Boolean);
      if (!title || steps.length < 1 || !clean(c?.expected)) return;
      n++;
      const cfg = namedConfigs(clean(c?.configs) || "None");
      let pre = clean(c?.pre) || "-";
      if (cfg.onEvent.length && !cfg.onEvent.every((x) => pre.toLowerCase().includes(x.toLowerCase()))) pre = `${pre === "-" ? "" : `${pre.replace(/\s*\.?\s*$/, "")}. `}On the event: ${cfg.onEvent.join("; ")}.`;
      const id = `${o.prefix}-${m.code}-${String(n).padStart(3, "0")}`;
      const type = /^neg/i.test(plan?.type ?? "") ? "Negative" : /^edge/i.test(plan?.type ?? "") ? "Edge" : "Positive";
      const from = clean(c?.from); const role = clean(c?.role);
      const other = /set-?up/i.test(m.name) ? null : needsAnotherPerson(role, companyId);
      const steps2 = dropSignIn(steps, !!from && !/set-?up/i.test(m.name)); if (steps2.length !== steps.length) signIns++;
      const exp = unquoteUnknown(settleExpected({ title, expected: clean(c?.expected), steps: steps2 }).expected, known); dropped += exp.dropped.length;
      const pre1 = chained(pre, from, built); if (other) persons++;
      const row = { id, module: m.name, scenario: clean(c?.scenario) || plan?.tag || "", title, role, pre: other ? forPerson(pre1, other) : pre1, configs: cfg.text, data: clean(c?.data),
        steps: steps2.map((x: string, j: number) => x.replace(/^\d+[.)]\s*/, "")).map((x: string, j: number) => `${j + 1}. ${x}`).join("\n"), expected: exp.text, type, priority: plan?.priority ?? "High", from };
      rows.push(row);
      if (/set-?up/i.test(m.name) || type === "Positive") built.push({ id, title, leaves: row.expected.slice(0, 140) });
    });
    console.log(`${m.name.slice(0, 50)}: ${Math.min(i + 7, order.length)}/${order.length}`);
  }
}
writeFileSync(outFile, JSON.stringify(rows, null, 1));
console.log(`${rows.length} case(s) → ${outFile}; quotes dropped ${dropped}, for-a-person ${persons}, sign-in lines removed ${signIns}`);
