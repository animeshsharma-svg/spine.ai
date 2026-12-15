/**
 * Step trace → Playwright spec, deterministically (no model): agents/RESEARCH_Playwright_Agents.md §converter.
 *   prototype/node_modules/.bin/tsx agents/bench/trace-to-spec.ts --run bench-1412-r1 [--ids A,B] [--dry]
 * For every case of the run that PASSED:
 *   - ran by spine (alone or with the agent): its saved screen plan (prototype/data/compiled-plans/ui-text/<ID>.json) is
 *     written into the spec and replayed through spine's own step library (procol-ui-tests runPlan); the spec expects
 *     every step back "ok" and the plan's checks to pass. Start state: the route's startState, built in beforeAll through
 *     the spine CLI (spine_build_state, title "QA_Platform <ID> …").
 *   - ran by the agent on the screen: steps that carry {action, locator, value} become Playwright lines; a step without a
 *     recorded locator becomes "// TODO (no locator recorded)" and the spec is written as PARTIAL (test.fixme) — never
 *     counted as an automation until the generator or the healer completes it.
 * Specs: agents/pw-regression/tests/<module-slug>/<ID>.spec.ts, title "<ID>: <title>". Nothing here touches the app.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..", "..");
const bench = await import("../../prototype/src/report/bench.js");
const args = process.argv.slice(2);
const opt = (k: string) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : undefined);
const run = opt("run");
const only = opt("ids")?.split(",");
const dry = args.includes("--dry");
if (!run) { console.log("usage: trace-to-spec.ts --run <bench run> [--ids A,B] [--dry]"); process.exit(2); }

const slug = (m: string) => m.replace(/^(\d+[A-Z]?)\.\s*/, "m$1-").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const q = (s: unknown) => JSON.stringify(String(s ?? ""));
const TESTS = join(ROOT, "agents", "pw-regression", "tests");
const routes = JSON.parse(readFileSync(join(bench.benchDir(run), "routes.json"), "utf8"));

function fromSpinePlan(id: string, title: string): string | null {
  const f = join(ROOT, "prototype", "data", "compiled-plans", "ui-text", `${id}.json`);
  if (!existsSync(f)) return null;
  const stored = JSON.parse(readFileSync(f, "utf8"));
  const plan = stored.plan ?? stored;
  if (!plan?.steps?.length) return null;
  const start = routes[id]?.startState ? String(routes[id].startState) : "";
  // 14 Dec (R4 suite, SRC-CRE-033 hung at add_line_items): the settings the HARNESS switched for spine's run (not in the
  // plan — e.g. default_event_type rfi → rfq) are settings the spec needs too: added as require_setting checks (read-only)
  const sp = existsSync(join(bench.benchDir(run), "spine", `${id}.json`)) ? JSON.parse(readFileSync(join(bench.benchDir(run), "spine", `${id}.json`), "utf8")) : null;
  const fromRun: Array<{ step: string; args: { key: string; value: unknown } }> = [];
  for (const b of sp?.benchSettings ?? []) {
    const m = /switched [\w]+: (.+?) → (.+?) for company/.exec(String(b.line ?? "")) ?? /is already (.+?) for company/.exec(String(b.line ?? ""));
    const raw = m ? (m.length > 2 ? m[2] : m[1]) : undefined;
    if (b.ok && b.key && raw !== undefined) { let v: unknown = raw; try { v = JSON.parse(raw); } catch { /* text */ } fromRun.push({ step: "require_setting", args: { key: b.key, value: v } }); }
  }
  const dtm = /default_event_type switched from "(\w+)" to "(\w+)"/.exec(`${sp?.why ?? ""} ${(sp?.lines ?? []).join(" ")}`);
  if (dtm && !fromRun.some((x) => x.args.key === "default_event_type")) fromRun.push({ step: "require_setting", args: { key: "default_event_type", value: dtm[2] } });
  const own = new Set(plan.steps.filter((x: any) => x.step === "require_setting").map((x: any) => String(x.args?.key)));
  plan.steps = [...fromRun.filter((x) => !own.has(x.args.key)), ...plan.steps];
  return `import { test, expect } from "../_pw";
import { execFileSync } from "node:child_process";
// ${id} — generated from spine's saved plan (the same steps spine ran when the case passed). Do not edit the checks:
// the case is the oracle. Start state: ${start || "from scratch (the steps create what they need)"}.
const PLAN = ${JSON.stringify({ title: plan.title ?? title, steps: plan.steps }, null, 1)};
test.use({ trace: "on", video: "retain-on-failure" });
test(${q(tagged(`${id}: ${title}`, plan.steps.some((x: any) => WRITE_STEPS.test(String(x.step))), plan.steps.some((x: any) => STATE_STEPS.test(String(x.step)))) + " @spine")}, async ({ page }) => {
  // A setting the case needs: a plain spec run never switches it. Read it (read-only); at the needed value the
  // runner is told it is set, otherwise the spec is skipped with the setting named (never a silent fail).
  for (const st of PLAN.steps.filter((x: any) => x.step === "require_setting")) {
    const key = String(st.args?.key ?? ""); const want = /^(on|true|yes)$/i.test(String(st.args?.value)) ? true : /^(off|false|no)$/i.test(String(st.args?.value)) ? false : st.args?.value;
    let now: unknown;
    try { now = JSON.parse(execFileSync(${q(join(ROOT, "prototype", "node_modules", ".bin", "tsx"))}, [${q(join(ROOT, "agents", "spine-mcp", "cli.ts"))}, "config_read", JSON.stringify({ company: Number(process.env.COMPANY_ID ?? 198678), key })], { encoding: "utf8", cwd: ${q(ROOT)} })).settings?.[0]?.value; } catch { now = undefined; }
    test.skip(String(now) !== String(want), \`needs the company setting \${key} = \${String(want)} (it is \${String(now)}); a plain spec run never switches settings\`);
    process.env.UI_SETTINGS_APPLIED = [process.env.UI_SETTINGS_APPLIED, key].filter(Boolean).join(",");
  }
  const { runPlan } = await import(${q(join(ROOT, "procol-ui-tests", "src", "plan", "runPlan.ts"))});
  const r = await runPlan(page, { ...PLAN, context: { title: "QA_Platform ${id} " + Date.now().toString(36) } } as any);
  for (const s of r.steps) expect.soft(s.status, \`step \${s.step}: \${s.detail ?? ""}\`).toBe("ok");
  expect(r.unverified, "the plan checks something").not.toBe(true);
  expect(r.passed, "every check of the case passed").toBe(true);
});
`;
}

/** A spec that changes data is tagged @writes: it runs only with its own start state and the audience check, never in the plain suite. */
const WRITE_WORDS = /\b(publish|submit|save|send|approve|reject|decline|accept|award|withdraw|delete|remove|extend|reschedule|create project|start new project|confirm|ok|invite|counter|revoke|clone|assign)\b/i;
const WRITE_STEPS = /^(publish|save_[a-z_]*|submit_[a-z_]*|invite_vendor|approve[a-z_]*|award[a-z_]*|extend[a-z_]*|reschedule[a-z_]*|withdraw[a-z_]*|choose_stages|create_[a-z_]*|send_[a-z_]*|counter[a-z_]*|clone[a-z_]*|place_bid|vendor_[a-z_]*)$/;
const tagged = (title: string, writes: boolean, state = false) => `${title}${writes ? " @writes" : ""}${state ? " @needs-state" : ""}`;
/** Steps that only work inside spine's sheet runner: it builds the start state (open_prepared / open_event / chains)
 *  or asks the AI step-chooser (do_on_screen). Such a spec is tagged @needs-state and runs through spine, not alone. */
const STATE_STEPS = /^(open_prepared|open_event|open_first_event|open_chain[a-z_]*|do_on_screen|probe[a-z_]*|explore[a-z_]*)$/;

function fromAgentTrace(id: string, title: string, trace: any, expected: string): { code: string; partial: boolean } {
  let partial = false;
  const lines: string[] = [];
  // 14 Dec (R4 suite, SRC-QCS-002): a trace that finds ONE particular event (an RFX/RFQ number, a QA_Platform title, a
  // search by title) rests on state built for that run — the event moves on, so the spec needs a start state
  const needsState = (trace?.steps ?? []).some((x: any) => /\b(RFX|RFQ|RA|FA|PR)-\d{3,}\b|QA_Platform (SRC|PR|Service)|search title|spine-(ui|API)-automation/i.test(`${x.locator ?? ""} ${x.step ?? ""} ${x.did ?? ""}`));
  const writes = (trace?.steps ?? []).some((x: any) => /^(click|press|check|fill|select)$/i.test(String(x.action ?? "")) && WRITE_WORDS.test(`${x.locator ?? ""} ${x.step ?? ""}`) && !/^\s*(open|click (the )?(menu|tab)|log in)/i.test(String(x.step ?? "")));
  for (const s of trace?.steps ?? []) {
    // a recorded Playwright call (getByRole(...), locator(...)) is used as is; a raw CSS / Playwright selector string
    // ("tr[data-row-key=...] .ant-checkbox >> visible=true") is wrapped in page.locator(...) (14 Dec: 2 specs did not parse)
    let raw = s.locator ? String(s.locator).replace(/^page\./, "").trim() : "";
    // 14 Dec (R4 suite: SRC-EXT-020 did not parse): an agent sometimes writes two locators joined by ";" — the last one is
    // what it acted on; a locator whose brackets do not balance is not code, so the step becomes a comment (partial)
    if (raw.includes(";")) { const parts = raw.split(/;\s*/).map((x) => x.replace(/^page\./, "").trim()).filter(Boolean); raw = parts[parts.length - 1] ?? ""; }
    if (raw && /^(getBy|locator|frameLocator)/.test(raw) && (raw.match(/\(/g) ?? []).length !== (raw.match(/\)/g) ?? []).length) raw = "";
    // a placeholder the agent wrote where it had no locator ("-", "—", "n/a", "none", "url") is not a selector (R4 suite, SRC-NEG-046)
    if (/^(-+|—|–|n\/?a|none|null|url|by url|api|db)$/i.test(raw)) raw = "";
    const loc0 = !raw ? "" : /^(getBy[A-Za-z]+|locator|frameLocator)\(/.test(raw) ? `page.${raw}` : `page.locator(${JSON.stringify(raw)})`;
    // the agent's locator named one element on ITS page; a list page can hold two that match (14 Dec, SRC-PR-011:
    // "strict mode violation … resolved to 2 elements") — the first match is what the agent acted on
    const loc = loc0 && !/\.(first|last|nth)\(|>> nth=/.test(loc0) ? `${loc0}.first()` : loc0;
    lines.push(`  // ${s.n}. ${String(s.step).replace(/\n/g, " ")}`);
    if (!loc && !/^(goto|navigate)$/i.test(s.action ?? "")) { partial = true; lines.push(`  // TODO (no locator recorded): ${String(s.did ?? "").replace(/\n/g, " ").slice(0, 160)}`); continue; }
    const act = String(s.action ?? "").toLowerCase();
    // 14 Dec: honesty — a written step that DOES something ("Click / Type / Select / Press / Add / Invite / Publish …") recorded
    // only as a check means the spec would skip the action; and a check against empty text proves nothing. Both → PARTIAL.
    const doesSomething = /^\s*(click|press|type|enter|select|choose|add|invite|publish|save|tick|untick|open|move|fill|remove|delete|search)\b/i.test(String(s.step ?? ""));
    if (/^expect/.test(act) && doesSomething) { partial = true; lines.push(`  // TODO (the written step acts, the trace recorded only a check): ${String(s.did ?? "").replace(/\n/g, " ").slice(0, 160)}`); }
    if (act === "expect_text" && !String(s.value ?? s.saw ?? "").trim()) { partial = true; lines.push(`  // TODO (check against empty text proves nothing): ${String(s.saw ?? "").replace(/\n/g, " ").slice(0, 160)}`); continue; }
    switch (act) {
      case "goto": case "navigate": lines.push(`  await page.goto(${q(s.value ?? s.url)});`); break;
      case "click": lines.push(`  await ${loc}.click();`); break;
      case "fill": lines.push(`  await ${loc}.fill(${q(s.value)});`); break;
      case "select": lines.push(`  await ${loc}.selectOption(${q(s.value)});`); break;
      case "check": lines.push(`  await ${loc}.check();`); break;
      case "expect_text": lines.push(`  await expect(${loc}).toContainText(${q(s.value ?? s.saw)});`); break;
      case "expect_visible": default: lines.push(`  await expect(${loc}).toBeVisible();`);
    }
  }
  const code = `import { test, expect } from "../_pw";
// ${id} — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// ${expected.replace(/\n/g, " ").slice(0, 300)}
test.use({ trace: "on", video: "retain-on-failure" });
test${partial ? ".fixme" : ""}(${q(tagged(`${id}: ${title}`, writes, needsState))}, async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
${lines.join("\n")}
});
`;
  return { code, partial };
}

const rows = bench.caseRows(run).filter((r: any) => r.status === "Pass" && (!only || only.includes(r.id)));
const cases = JSON.parse(readFileSync(join(bench.benchDir(run), "cases.json"), "utf8")).cases;
let written = 0, partial = 0, none = 0;
for (const r of rows) {
  const c = cases.find((x: any) => x.id === r.id);
  const out = join(TESTS, slug(r.module), `${r.id}.spec.ts`);
  let code: string | null = null; let isPartial = false;
  if (r.ranBy === "spine" || r.ranBy === "both") code = fromSpinePlan(r.id, r.title);
  if (!code) {
    const trace = (() => { try { return JSON.parse(readFileSync(join(ROOT, "prototype", "data", "evidence", run, "work", "steps", `${r.id}.json`), "utf8")); } catch { return null; } })();
    if (trace) { const t = fromAgentTrace(r.id, r.title, trace, c?.expected ?? ""); code = t.code; isPartial = t.partial; }
  }
  if (!code) { none++; console.log(`${r.id}: no plan and no trace — nothing to convert`); continue; }
  if (!dry) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, code); }
  written++; if (isPartial) partial++;
  console.log(`${r.id}: ${isPartial ? "PARTIAL " : ""}spec → ${out.replace(ROOT + "/", "")}`);
}
console.log(`specs written ${written} (partial ${partial}), nothing to convert ${none}`);
