// Company settings for the execution agents — ONE module, two faces (CLI tonight, MCP server after a reconnect).
// Visible configs: switched through the app's own "Manage configurations" call as the company's super-admin
// (spine's companySettings route). Hidden configs: NOT here — the staff route lives in agents/procol-mcp/server.ts
// (config_switch) and needs a Procol-employee session. Every switch is recorded in the run's work folder
// (setting-changes.jsonl + setting-pending.json), read back from the database, and restored by configRestore.
// Guards (never bypassed): company + key approved in agents/approved-for-settings.json (per-key entry, or the key's
// catalog risk class is in the company's `classes` and not in `neverClasses`), key not in config/setting-blockers.json,
// database read-only, nothing secret printed.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { currentValue, settingsCatalog, settingBlockers, same } from "../../prototype/src/checks/companySettings.js";
import { openClientContext } from "../../prototype/src/executor.js";

const here = dirname(fileURLToPath(import.meta.url));
const AGENTS = join(here, "..");
const PROTO = join(AGENTS, "..", "prototype");
const APPROVALS = join(AGENTS, "approved-for-settings.json");
const CATALOG = join(AGENTS, "config", "catalog.json");
export const runDir = (run: string) => join(PROTO, "data", "evidence", run, "work");

export interface CatalogEntry { key: string; name: string; level: string; hidden: boolean; whoCanSwitch: string; route: string; default: unknown; valueType: string; risk: string; description: string; category?: string; companiesWithOverride?: number }
let cat: CatalogEntry[] | null = null;
export function catalog(): CatalogEntry[] {
  if (cat) return cat;
  try { cat = JSON.parse(readFileSync(CATALOG, "utf8")).configs as CatalogEntry[]; } catch { cat = []; }
  return cat;
}
export const explain = (key: string): CatalogEntry | undefined => catalog().find((c) => c.key === key);

/** Keys whose name / description / key match the words, best first. */
export function search(words: string, limit = 8): Array<CatalogEntry & { score: number }> {
  const toks = words.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2 && !["the", "and", "for", "with", "that", "this", "from"].includes(t));
  const scored = catalog().map((c) => {
    const hay = `${c.key.replace(/_/g, " ")} ${c.name} ${c.description}`.toLowerCase();
    let score = 0;
    for (const t of toks) { if (c.key.toLowerCase().includes(t)) score += 3; else if (c.name.toLowerCase().includes(t)) score += 2; else if (hay.includes(t)) score += 1; }
    return { ...c, score };
  }).filter((c) => c.score > 0).sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  return scored.slice(0, limit);
}

export interface Approval { ok: boolean; why: string; route: "company" | "staff" | "none"; switchTo?: unknown; restoreTo?: unknown; approvedBy?: string }
/** Is this company + key approved to switch, and by which route? */
export function approval(company: number, key: string): Approval {
  let j: any;
  try { j = JSON.parse(readFileSync(APPROVALS, "utf8")); } catch { return { ok: false, why: "no agents/approved-for-settings.json", route: "none" }; }
  const c = (j.companies ?? []).find((x: any) => Number(x.companyId) === company);
  if (!c) return { ok: false, why: `company ${company} is not approved for settings changes (agents/approved-for-settings.json)`, route: "none" };
  const entry = explain(key);
  const hidden = entry ? entry.hidden : undefined;
  const never = new Set([...(j.neverWithoutPerKeyYes ?? []), ...(c.neverClasses ?? [])]);
  const perKey = c.keys?.[key];
  if (perKey) return { ok: true, why: "per-key approval", route: hidden === false ? "company" : "staff", switchTo: perKey.switchTo, restoreTo: perKey.restoreTo, approvedBy: c.approvedBy };
  if (!entry) return { ok: false, why: `${key} is not in agents/config/catalog.json — unknown setting, no class to judge it by`, route: "none" };
  if (hidden) return { ok: false, why: `${key} is a hidden setting (staff route only) and has no per-key approval for company ${company}`, route: "staff" };
  if (never.has(entry.risk)) return { ok: false, why: `${key} is class "${entry.risk}" — never switched without a per-key yes (${entry.description})`, route: "none" };
  const classes: string[] = c.classes ?? [];
  if (!classes.includes(entry.risk)) return { ok: false, why: `${key} is class "${entry.risk}"; company ${company} is approved for ${classes.join(", ") || "no classes"}`, route: "none" };
  const blocked = settingBlockers()[key];
  if (blocked) return { ok: false, why: `${key} is on config/setting-blockers.json: ${blocked}`, route: "none" };
  return { ok: true, why: `class "${entry.risk}" approved for company ${company} (${c.approvedBy}, ${c.approvedOn})`, route: "company", approvedBy: c.approvedBy };
}

export async function read(company: number, key: string) {
  const cur = await currentValue(company, key);
  const def = (await settingsCatalog()).find((d) => d.key === key);
  const entry = explain(key);
  const ap = approval(company, key);
  return { company, key, value: cur.value, source: cur.source, hidden: def?.hidden ?? entry?.hidden ?? null, risk: entry?.risk ?? null, name: entry?.name ?? def?.name ?? null, description: entry?.description ?? def?.description ?? null, route: (def?.hidden ?? entry?.hidden) ? "Procol-employee staff console only (procol config_switch)" : "company super-admin (Manage configurations) — this module", approved_to_switch: ap.ok, approval: ap.why };
}

interface Pending { company: number; key: string; restoreTo: unknown; switchedTo: unknown; at: string; cases: string[]; reason?: string }
const pendingFile = (run: string) => join(runDir(run), "setting-pending.json");
const logFile = (run: string) => join(runDir(run), "setting-changes.jsonl");
export const readPending = (run: string): Pending[] => { try { return JSON.parse(readFileSync(pendingFile(run), "utf8")); } catch { return []; } };
const writePending = (run: string, p: Pending[]) => { mkdirSync(runDir(run), { recursive: true }); writeFileSync(pendingFile(run), JSON.stringify(p, null, 1)); };
const log = (run: string, rec: Record<string, unknown>) => { mkdirSync(runDir(run), { recursive: true }); appendFileSync(logFile(run), JSON.stringify({ at: new Date().toISOString(), ...rec }) + "\n"); };
export const changes = (run: string): any[] => { try { return readFileSync(logFile(run), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };

/** The app's own call, as the company's super-admin (the dashboard's "Manage configurations" screen). */
async function post(company: number, key: string, value: unknown): Promise<{ saved: boolean; detail: string }> {
  const client = await openClientContext(company);
  try {
    const reply: any = await client.ctx.buyerApi.post("/custom_configuration/update_or_create", { body: { config_key: key, item_type: "Company", modifications: { value } } });
    const saved = reply?.config_key === key && same(reply?.modifications?.value, value);
    return { saved, detail: saved ? "saved" : `the app answered without the new value (${JSON.stringify(reply?.modifications?.value ?? null)})` };
  } catch (e) {
    return { saved: false, detail: (e as Error).message.split("\n")[0].slice(0, 160) };
  } finally {
    await client.dispose?.().catch?.(() => {});
  }
}
async function settled(company: number, key: string, value: unknown, ms = 30000): Promise<boolean> {
  for (const until = Date.now() + ms; Date.now() < until;) { if (same((await currentValue(company, key)).value, value)) return true; await new Promise((r) => setTimeout(r, 2000)); }
  return false;
}

export async function switchSetting(run: string, company: number, key: string, value: unknown, cases: string[] = [], reason = ""): Promise<{ ok: boolean; line: string; from?: unknown; to?: unknown; readBack?: boolean }> {
  if (!run) return { ok: false, line: "run is required (every switch is recorded under the run and restored at its end)" };
  const ap = approval(company, key);
  // 14 Dec (bench R3: ERX-022..025 refused allow_draft_project_creation, which already WAS true): a setting already at the
  // value the case needs is read, held for the case and logged as nothing switched — even when it is not approved to switch.
  if ((!ap.ok || ap.route === "staff") && value !== undefined) {
    const cur0 = await currentValue(company, key).catch(() => null);
    if (cur0 && same(cur0.value, value)) {
      const others0 = holdersOf(company, key).filter((h) => h.run !== run);
      hold(run, company, key, value, cases);
      log(run, { company, key, from: cur0.value, to: value, cases, reason: `${reason} (already at the value; not approved to switch, none needed)`, noop: true, sharedWith: others0.map((h) => h.run) });
      return { ok: true, line: `${key} is already ${JSON.stringify(value)} for company ${company} (${cur0.source ?? "read"}) — nothing switched (it is not approved to switch, and it did not need to be)`, from: cur0.value, to: value, readBack: true };
    }
  }
  if (!ap.ok) return { ok: false, line: `REFUSED: ${ap.why}` };
  if (ap.route === "staff") return { ok: false, line: `REFUSED here: ${key} is hidden — use the procol server's config_switch (staff route) after Animesh's console sign-in` };
  const want = value === undefined ? ap.switchTo : value;
  if (want === undefined) return { ok: false, line: "value is required (no approved switch value on file for this key)" };
  // 14 Dec: holds — two runs at once (spine's bench harness + one executor) must not pull a setting from under each other
  const others = holdersOf(company, key).filter((h) => h.run !== run);
  const clash = others.find((h) => !same(h.value, want));
  if (clash) return { ok: false, line: `HELD: ${key} is held at ${JSON.stringify(clash.value)} by run ${clash.run} (cases ${clash.cases.join(", ") || "-"}, since ${clash.at}) — do another case first and try again in a few minutes`, from: undefined, to: want };
  const cur = await currentValue(company, key);
  if (same(cur.value, want)) { hold(run, company, key, want, cases); log(run, { company, key, from: cur.value, to: want, cases, reason, noop: true, sharedWith: others.map((h) => h.run) }); return { ok: true, line: `${key} is already ${JSON.stringify(want)} for company ${company} (${cur.source}) — nothing switched${others.length ? ` (held with run ${others.map((h) => h.run).join(", ")})` : ""}; held for this run until its restore`, from: cur.value, to: want, readBack: true }; }
  const pend = readPending(run).filter((p) => !(p.company === company && p.key === key));
  const earlier = readPending(run).find((p) => p.company === company && p.key === key);
  // the restore value is the FIRST value seen in this run, so a second switch in the same window cannot lose the original
  const restoreTo = earlier ? earlier.restoreTo : cur.value;
  writePending(run, [...pend, { company, key, restoreTo, switchedTo: want, at: new Date().toISOString(), cases, reason }]);
  const r = await post(company, key, want);
  if (!r.saved) {
    writePending(run, pend.concat(earlier ? [earlier] : []));
    log(run, { company, key, from: cur.value, to: want, cases, reason, saved: false, error: r.detail });
    return { ok: false, line: `the app did not save ${key} = ${JSON.stringify(want)} for company ${company}: ${r.detail}`, from: cur.value, to: want };
  }
  const inDb = await settled(company, key, want);
  hold(run, company, key, want, cases);
  log(run, { company, key, from: cur.value, to: want, cases, reason, saved: true, readBack: inDb });
  return { ok: true, line: `switched ${key}: ${JSON.stringify(cur.value)} → ${JSON.stringify(want)} for company ${company} (super-admin route)${inDb ? ", confirmed in the DB" : " — saved by the app, DB copy not caught up after 30 s"}. Restore value kept: ${JSON.stringify(restoreTo)}.`, from: cur.value, to: want, readBack: inDb };
}

export async function restore(run: string, company?: number, key?: string): Promise<Array<{ company: number; key: string; to: unknown; ok: boolean; readBack: boolean; line: string }>> {
  const all = readPending(run);
  const pick = all.filter((p) => (company ? p.company === company : true) && (key ? p.key === key : true));
  const out = [];
  for (const p of pick) {
    release(run, p.company, p.key);
    const still = holdersOf(p.company, p.key).filter((h) => h.run !== run);
    if (still.length) {
      // another run still needs the switched value: hand the restore duty (and the original value) to it
      const heir = still[0].run;
      writePending(heir, [...readPending(heir).filter((x) => !(x.company === p.company && x.key === p.key)), { ...p, reason: `${p.reason ?? ""} (restore handed over from run ${run})`.trim() }]);
      writePending(run, readPending(run).filter((x) => !(x.company === p.company && x.key === p.key)));
      log(run, { company: p.company, key: p.key, restore: "handed over", to: heir, cases: p.cases });
      out.push({ company: p.company, key: p.key, to: p.restoreTo, ok: true, readBack: false, line: `not restored yet: run ${heir} still holds ${p.key} at ${JSON.stringify(p.switchedTo)} — it restores ${JSON.stringify(p.restoreTo)} when it is done` });
      continue;
    }
    const r = await post(p.company, p.key, p.restoreTo);
    const inDb = r.saved ? await settled(p.company, p.key, p.restoreTo) : false;
    log(run, { company: p.company, key: p.key, from: p.switchedTo, to: p.restoreTo, cases: p.cases, restore: true, saved: r.saved, readBack: inDb, error: r.saved ? undefined : r.detail });
    if (r.saved) writePending(run, readPending(run).filter((x) => !(x.company === p.company && x.key === p.key)));
    out.push({ company: p.company, key: p.key, to: p.restoreTo, ok: r.saved, readBack: inDb, line: r.saved ? `restored ${p.key} to ${JSON.stringify(p.restoreTo)} for company ${p.company}${inDb ? ", confirmed in the DB" : " (DB copy not caught up after 30 s)"}` : `could not restore ${p.key} for company ${p.company}: ${r.detail} — still pending` });
  }
  // holds this run kept on settings it found already right (nothing to restore) end here too
  for (const h of allHolds()) if (h.run === run && (company ? h.company === company : true) && (key ? h.key === key : true)) release(run, h.company, h.key);
  if (!pick.length) out.push({ company: company ?? 0, key: key ?? "", to: null, ok: true, readBack: true, line: "nothing pending to restore" });
  return out;
}

// ---- holds (agents/config/holds.json): who needs which value of a setting right now; a hold older than 3 h is ignored ----
interface Hold { run: string; company: number; key: string; value: unknown; cases: string[]; at: string }
const HOLDS = join(AGENTS, "config", "holds.json");
const STALE_MS = 3 * 3600_000;
function allHolds(): Hold[] { try { return (JSON.parse(readFileSync(HOLDS, "utf8")) as Hold[]).filter((h) => Date.now() - Date.parse(h.at) < STALE_MS); } catch { return []; } }
function writeHolds(h: Hold[]) { writeFileSync(HOLDS, JSON.stringify(h, null, 1)); }
export function holdersOf(company: number, key: string): Hold[] { return allHolds().filter((h) => h.company === company && h.key === key); }
function hold(run: string, company: number, key: string, value: unknown, cases: string[]) { writeHolds([...allHolds().filter((h) => !(h.run === run && h.company === company && h.key === key)), { run, company, key, value, cases, at: new Date().toISOString() }]); }
function release(run: string, company: number, key: string) { writeHolds(allHolds().filter((h) => !(h.run === run && h.company === company && h.key === key))); }
