/**
 * THE SAME SCENARIOS, WRITTEN AGAIN — to see what a change to the case writer does, without a whole session.
 *
 *   npx tsx scripts/rewrite-trial.ts <session.json> <cases.json> <prd file> <out.json> [modules=3]
 *
 * Takes a saved session (its reading of the feature, its place) and the cases it wrote (cases.json: the sheet's rows,
 * scripts/style_profile.py --dump), and asks today's writer for the SAME scenarios of the first modules — same
 * titles, same order, same batches of 7. The old and the new case of each scenario are written side by side.
 * Only the writing step is repeated (the fast model, a few calls); nothing is saved to any session or sheet.
 */
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { __writeBatch, chained, type Outline, type OutlineModule } from "../src/session/moduleWriter.js";
import { namedConfigs } from "../src/session/configNames.js";
import { settleExpected } from "../src/session/silentResult.js";

const [sessFile, casesFile, prdFile, outFile, nMods = "3"] = process.argv.slice(2);
const FROM = Number(process.env.TRIAL_FROM ?? 0);   // write again from this module on; earlier ones are taken as written, to point to
const s = JSON.parse(readFileSync(sessFile, "utf8"));
const old: Array<Record<string, string>> = JSON.parse(readFileSync(casesFile, "utf8"));
const prd = readFileSync(prdFile, "utf8");
const card = s.understanding;
const so = s.outline ?? {};
const clean = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim();
const mods: Array<{ name: string; cases: typeof old }> = [];
for (const c of old) { if (!mods.length || mods[mods.length - 1].name !== c.module) mods.push({ name: c.module, cases: [] }); mods[mods.length - 1].cases.push(c); }
const o: Outline = { prefix: so.prefix ?? old[0].id.split("-")[0], workedExample: so.workedExample ?? "", setup: so.setup ?? "", open: [], modules: [] };
const settingsNow = (s.env?.snapshot?.settings?.key ?? {}) as Record<string, unknown>;
const built: Array<{ id: string; title: string; leaves: string }> = [];
const pairs: any[] = [];
for (const [mi, mod] of mods.slice(0, Number(nMods)).entries()) {
  const meta = (so.modules ?? []).find((x: any) => x.name === mod.name) ?? {};
  const m: OutlineModule = { n: mi, name: mod.name, code: meta.code ?? mod.cases[0].id.split("-")[1], scope: meta.scope ?? "", roles: [...new Set(mod.cases.map((c) => c.role).filter(Boolean))].slice(0, 3),
    scenarios: mod.cases.map((c) => ({ tag: c.scenario, title: c.title, type: c.type || "Positive", priority: c.priority || "High" })) };
  if (mi < FROM) { for (const c of mod.cases) if (/set-?up/i.test(mod.name) || /^pos/i.test(c.type)) built.push({ id: c.id, title: c.title, leaves: c.expected.slice(0, 140) }); continue; }
  for (let i = 0; i < Math.min(m.scenarios.length, 14); i += 7) {
    const batch = m.scenarios.slice(i, i + 7);
    const got = await __writeBatch(card, o, m, batch, prd, settingsNow, built);
    console.log(`${mod.name}: asked ${batch.length}, got ${got.length}`);
    got.forEach((c: any, k: number) => {
      const was = mod.cases[i + k]; if (!was) return;
      const steps = Array.isArray(c?.steps) ? c.steps.map(clean) : String(c?.steps ?? "").split(/\n+/).map(clean).filter(Boolean);
      const title = clean(c?.title) || was.title;
      const now = { id: was.id, module: mod.name, scenario: clean(c?.scenario) || was.scenario, title, pre: chained(clean(c?.pre), clean(c?.from), built), configs: namedConfigs(clean(c?.configs) || "None").text, data: clean(c?.data),
        steps: steps.map((x: string, n: number) => (/^\d+[.)]/.test(x) ? x : `${n + 1}. ${x}`)).join("\n"), expected: settleExpected({ title, expected: clean(c?.expected), steps }).expected, rawExpected: clean(c?.expected), rawConfigs: clean(c?.configs), type: was.type, priority: was.priority, role: clean(c?.role) };
      pairs.push({ was, now });
      if (/set-?up/i.test(mod.name) || /^pos/i.test(was.type)) built.push({ id: was.id, title, leaves: now.expected.slice(0, 140) });
    });
  }
}
writeFileSync(outFile, JSON.stringify(pairs, null, 1));
console.log(`${pairs.length} scenario(s) written again → ${outFile}`);
