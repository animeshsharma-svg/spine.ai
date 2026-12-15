/**
 * The benchmark harness (14 Dec 2026, docs/Prompt_Benchmark_Day_2026-12-13.md §1) — one command, any input, honest numbers.
 *
 *   prototype/node_modules/.bin/tsx agents/bench/bench.ts --input sample --run bench-1412-r1 [--phase all|intake|route|spine|agentq|metrics] [--ids A,B] [--max N] [--company 198678] [--round R1 --label "…"]
 *   --input sample                the fixed 120 (agents/bench/sample.json) — every round on the same cases
 *   --input <file.xlsx|.csv>      a tester's sheet in the 13/16-column format (imported into spine under its file name)
 *   --input <PRD file>            not automatic yet: turn it into cases on spine's Home first, then give the sheet
 *
 * Phases (each re-runnable; results are kept per case, so a stopped run resumes where it stopped):
 *   intake  → bench/cases.json   (case text + the case checker's Ready / Needs fixing)
 *   route   → bench/routes.json  (spine's understanding: layer, coverage full / partial / none, gaps, settings it needs)
 *   spine   → bench/spine/<ID>.json for every case spine's plan covers in full. Settings the plan needs are switched
 *             HERE through the approved config tools (agents/spine-mcp/config.ts: approval list, classes, log) and
 *             restored right after the case; spine then finds them already set and switches nothing itself.
 *             A spine Pass with every planned step done goes into the run's ledger as ran_by spine.
 *             After every case: the audiences of every event made in that window are read — a vendor outside the
 *             QA_Platform companies stops the harness (bench/STOP.txt).
 *   agentq  → bench/agent-queue.json (what the agent must still do, with spine's reason) — one executor takes it
 *   metrics → bench/metrics.json (the strict funnel; the Benchmark tab computes the same live)
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..", "..");
const PROTO = join(ROOT, "prototype");
const AGENTS_DIR = join(ROOT, "agents");
const req = createRequire(join(PROTO, "package.json"));
req("dotenv").config({ path: join(PROTO, ".env") });
req("dotenv").config({ path: join(ROOT, "procol-ui-tests", ".env"), override: false });

const { tools } = await import("../spine-mcp/tools.js");
const cfg = await import("../spine-mcp/config.js");
const bench = await import("../../prototype/src/report/bench.js");

const args = process.argv.slice(2);
const opt = (k: string, d?: string) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : d);
const input = opt("input", "sample")!;
const run = opt("run")!;
const phase = opt("phase", "all")!;
const company = Number(opt("company", "198678"));
const onlyIds = opt("ids")?.split(",").map((s) => s.trim()).filter(Boolean);
const max = Number(opt("max", "100000"));
if (!run) { console.log("usage: bench.ts --input sample|<sheet.xlsx> --run bench-<ddmm>-r<N> [--phase all|intake|route|spine|agentq|metrics]"); process.exit(2); }

const dir = bench.benchDir(run);
mkdirSync(join(dir, "spine"), { recursive: true });
const SHEET_DEFAULT = "procol-sourcing-test-cases-pr-to-po";
const SOURCING_XLSX = join(ROOT, "docs", "test-cases", "Procol-Sourcing-Test-Cases-PR-to-PO.xlsx");
const QA_VENDORS = new Set([71167, 71169, 71171, 71173]);
const now = () => new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });
const say = (s: string) => { console.log(`[bench ${now()}] ${s}`); appendFileSync(join(dir, "timeline.log"), `${new Date().toISOString()} ${s}\n`); };
const readJson = (f: string, d: any) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } };
const meta = readJson(join(dir, "meta.json"), {});
const sheetName: string = meta.sheet ?? (input === "sample" ? SHEET_DEFAULT : basename(input).replace(/\.(xlsx|csv)$/i, ""));
writeFileSync(join(dir, "meta.json"), JSON.stringify({ ...meta, run, input, sheet: sheetName, company, started: meta.started ?? new Date().toISOString() }, null, 1));

// ---------- intake ----------
function rowsFromXlsx(file: string): any[] {
  const XLSX = req("xlsx");
  const wb = XLSX.read(readFileSync(file));
  for (const name of wb.SheetNames) {
    const rows: any[] = XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "" });
    if (rows.length && Object.keys(rows[0]).some((k) => /test case id/i.test(k))) return rows;
  }
  return [];
}
const col = (r: any, re: RegExp) => { const k = Object.keys(r).find((x) => re.test(x)); return k ? String(r[k] ?? "") : ""; };
function checker(file: string): Record<string, { ready: boolean; reasons: string[] }> {
  try {
    const out = execFileSync(join(PROTO, "node_modules/.bin/tsx"), [join(PROTO, "scripts/case-check.ts"), file, "--json"], { cwd: PROTO, maxBuffer: 64 << 20 }).toString();
    const j = JSON.parse(out.slice(out.indexOf("{")));
    return Object.fromEntries((j.rows ?? []).map((r: any) => [r.id, { ready: r.ready, reasons: r.reasons }]));
  } catch (e) { say(`case checker could not run: ${(e as Error).message.slice(0, 160)}`); return {}; }
}
async function intake() {
  let rows: any[]; let file: string;
  if (input === "sample") {
    const sample = JSON.parse(readFileSync(join(here, "sample.json"), "utf8"));
    const ids = new Set<string>(sample.cases.map((c: any) => c.id));
    file = SOURCING_XLSX;
    const all = rowsFromXlsx(file);
    rows = sample.cases.map((c: any) => all.find((r) => col(r, /test case id/i) === c.id)).filter(Boolean);
    if (rows.length !== ids.size) say(`warning: ${ids.size - rows.length} sample ids not found in the sheet`);
  } else if (/\.(xlsx|csv)$/i.test(input)) {
    file = input; rows = rowsFromXlsx(file);
    const data = readFileSync(file).toString("base64");
    const r = await fetch(`${process.env.SPINE_URL ?? "http://127.0.0.1:4340"}/api/sheets/upload`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: sheetName, data }) });
    say(`sheet imported into spine as "${sheetName}": ${r.status}`);
  } else { console.log("A PRD is turned into cases on spine's Home first (Upload → cases from the PRD → the sheet); give that sheet here."); process.exit(2); }
  const chk = checker(file);
  const cases = rows.map((r) => ({
    id: col(r, /test case id/i), module: col(r, /^module/i), title: col(r, /test case title|title/i), priority: col(r, /priority/i),
    steps: bench.splitSteps(col(r, /test steps/i)), expected: col(r, /expected result/i), configs: col(r, /configs needed/i), checker: chk[col(r, /test case id/i)],
  })).filter((c) => c.id);
  writeFileSync(join(dir, "cases.json"), JSON.stringify({ input, sheet: sheetName, cases }, null, 1));
  say(`intake: ${cases.length} cases (${cases.filter((c) => c.checker?.ready).length} Ready by the case checker)`);
}

const loadCases = (): any[] => readJson(join(dir, "cases.json"), { cases: [] }).cases.filter((c: any) => !onlyIds || onlyIds.includes(c.id));

// ---------- route ----------
async function route() {
  const routes: Record<string, any> = readJson(join(dir, "routes.json"), {});
  const todo = loadCases().filter((c) => !routes[c.id] || routes[c.id].error);
  say(`route: ${todo.length} cases to understand (groups of 4)`);
  for (let i = 0; i < todo.length; i += 4) {
    const group = todo.slice(i, i + 4).map((c) => c.id);
    let got: any;
    try { got = await tools.spine_route_case({ ids: group.join(","), sheet: sheetName }); } catch (e) { got = { error: (e as Error).message }; }
    if (!got?.routes?.length) {
      for (const id of group) {
        try { const one: any = await tools.spine_route_case({ ids: id, sheet: sheetName }); routes[id] = one.routes?.[0] ?? { id, error: "spine understood nothing" }; }
        catch (e) { routes[id] = { id, error: (e as Error).message.slice(0, 200) }; }
      }
    } else for (const r of got.routes) routes[r.id] = r;
    writeFileSync(join(dir, "routes.json"), JSON.stringify(routes, null, 1));
    say(`route: ${Math.min(i + 4, todo.length)}/${todo.length} — ${group.map((id) => `${id} ${routes[id]?.coverage ?? routes[id]?.error ?? "?"}`).join(", ")}`);
  }
}

// ---------- database (read-only) for the audience check ----------
let pool: any = null;
async function db(sql: string, params: unknown[] = []): Promise<any[]> {
  if (!process.env.DATABASE_URL) return [];
  if (!pool) { const pg = req("pg"); pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 1, options: "-c default_transaction_read_only=on -c statement_timeout=30000" }); }
  return (await pool.query(sql, params)).rows;
}
const SPINE_SETTING_LOG = join(PROTO, "data", "setting-changes.jsonl");
function spineSettingLines(): any[] { try { return readFileSync(SPINE_SETTING_LOG, "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } }); } catch { return []; } }
async function repairSpineLeftovers(from: number, id: string): Promise<string[]> {
  const fresh = spineSettingLines().slice(from).filter((l) => l.companyId === company);
  const done: string[] = [];
  const keys = [...new Set(fresh.map((l) => l.key))];
  for (const key of keys) {
    const mine = fresh.filter((l) => l.key === key);
    const firstSwitch = mine.find((l) => !l.restore && l.confirmed);
    if (!firstSwitch) continue;
    const original = firstSwitch.from;
    const cur: any = await cfg.read(company, key).catch(() => null);
    if (cur && JSON.stringify(cur.value) === JSON.stringify(original)) continue;
    const rr = `${run}-spine-left`;
    const sw: any = await cfg.switchSetting(rr, company, key, original, [id], `spine left ${key} at ${JSON.stringify(cur?.value)} after ${id} (its own switch, no restore) — put back to ${JSON.stringify(original)}`);
    // this switch IS the restore: its pending entry (which would undo it) and its hold are cleared on purpose
    try { writeFileSync(join(cfg.runDir(rr), "setting-pending.json"), "[]"); } catch { /* none */ }
    try { const hp = join(AGENTS_DIR, "config", "holds.json"); writeFileSync(hp, JSON.stringify((JSON.parse(readFileSync(hp, "utf8")) as any[]).filter((h) => h.run !== rr), null, 1)); } catch { /* none */ }
    const line = `${key}: spine left it at ${JSON.stringify(cur?.value)} → ${sw.line}`;
    say(`${id}: REPAIRED ${line.slice(0, 200)}`); done.push(line);
  }
  return done;
}
// 14 Dec: events built during a case on a purchase request that is NOT the QA team's own ("QA_Platform …") are withdrawn
// at once (that puts the PR lines back to Open) and the run stops. Only PUBLISHED events titled spine-/QA… (14 Dec 12:45: untitled drafts
// may be a person on the shared Procol Support account, and a draft holds no PR line In Progress — they are reported, not touched) — spine took SAP PRs on PROCOL DEMO three times.
async function foreignPrCheck(sinceId: number): Promise<Array<{ id: number; prs: string[]; withdrawn: string }>> {
  const rows: any[] = await db(`select eg.id, eg.status, string_agg(distinct pr.rfq_no, ',') as prs
      from event_groups eg, jsonb_object_keys(coalesce(eg.meta_data->'pr_item_details','{}'::jsonb)) k
      join purchase_request_items pri on pri.id = k::bigint join purchase_requests pr on pr.id = pri.purchase_request_id
      where eg.company_id = $1 and eg.id > $2 and eg.status = 1 and eg.user_id = 97902 and (eg.title ilike 'spine-%' or eg.title ilike 'QA%') and pr.rfq_no not ilike 'QA\\_Platform%' group by eg.id, eg.status`, [company, sinceId]).catch(() => []);
  const out = [];
  for (const r of rows) {
    let withdrawn = "not tried";
    try {
      const { openClientContext } = await import("../../prototype/src/executor.js");
      const { encodeProcolId } = await import("../../prototype/src/checks/biddingMatrix.js");
      const c: any = await openClientContext(company);
      const w = await c.ctx.buyerApi.raw("PATCH", `/event_groups/${encodeProcolId(Number(r.id))}`, { body: { status: "withdrawn", withdraw_remark: { remarks: "QA automation test event built on the wrong purchase request by mistake - withdrawn to release the PR lines", attachments: [] } } });
      withdrawn = w.ok ? "withdrawn" : `withdraw refused: ${w.status} ${w.message ?? ""}`;
      await c.dispose();
    } catch (e) { withdrawn = `withdraw failed: ${(e as Error).message.slice(0, 120)}`; }
    out.push({ id: Number(r.id), prs: String(r.prs).split(","), withdrawn });
  }
  return out;
}
async function maxEventId(): Promise<number> { const r = await db("select coalesce(max(id),0) as m from event_groups where company_id = $1", [company]).catch(() => [{ m: 0 }]); return Number(r[0]?.m ?? 0); }
async function audienceCheck(sinceId: number): Promise<{ events: any[]; outside: any[]; rows: any[] }> {
  const rows = await db(`select eg.id, eg.title, eg.ref_id as ref, tr.id as round, a.audience_id from event_groups eg join trade_requests tr on tr.event_group_id = eg.id
    left join audiences a on a.item_type = 'TradeRequest' and a.item_id = tr.id where eg.company_id = $1 and eg.id > $2`, [company, sinceId]).catch(() => []);
  const events = [...new Map(rows.map((r) => [r.id, { id: r.id, title: r.title, ref: r.ref }])).values()];
  // only events this session made: titles that spine or the QA team give (other people's recurring series are not ours)
  const ours = (t: string) => /^(QA[_ ]|spine-(API|ui)-automation-)/i.test(String(t ?? "")) || t == null;
  const outside = rows.filter((r) => ours(r.title) && r.audience_id != null && !QA_VENDORS.has(Number(r.audience_id)));
  return { events, outside, rows };
}

// ---------- spine ----------
function settingsOf(r: any, id?: string): Array<{ key: string; value: unknown }> {
  const own = (r?.configs ?? []).filter((c: any) => c?.key).map((c: any) => ({ key: String(c.key), value: c.value }));
  // 14 Dec (R4 → R5): settings a run SHOWED the case needs, beyond its "Configs Needed" (bench/extra-configs.json) —
  // e.g. the vendor search is dead while lock_vendors_addition_in_event_creation is On (SCH-020, CRE-034)
  const extra: Array<{ key: string; value: unknown }> = id ? (readJson(join(dir, "extra-configs.json"), {})?.[id] ?? []) : [];
  return [...own, ...extra.filter((e) => !own.some((o: any) => o.key === e.key))];
}
/** A run whose invite added nobody while the vendor lock was On: the lock is a setting this case needs (next run). */
function learnExtraConfigs(id: string, out: any, switched: Array<{ key: string }>): void {
  const why = `${out?.why ?? ""} ${(out?.lines ?? []).join(" ")}`;
  if (!/only 0 of the \d+ vendors|vendor search (took|accepted) no|Search vendors you want to add[^.]*(dead|no typing)/i.test(why)) return;
  if (switched.some((s) => s.key === "lock_vendors_addition_in_event_creation")) return;
  const f = join(dir, "extra-configs.json");
  const all = readJson(f, {}) ?? {};
  all[id] = [...(all[id] ?? []).filter((e: any) => e.key !== "lock_vendors_addition_in_event_creation"), { key: "lock_vendors_addition_in_event_creation", value: false, why: "the invite added no vendor while the lock was On (bench learned)" }];
  writeFileSync(f, JSON.stringify(all, null, 1));
  say(`${id}: the invite added nobody with the vendor lock On — lock_vendors_addition_in_event_creation=false added to this case's settings for its next run`);
}
async function spinePhase() {
  for (const p of cfg.readPending(run) ?? []) { const back = await cfg.restore(run, p.company, p.key); say(`restored a setting left switched: ${JSON.stringify(back).slice(0, 160)}`); }
  const routes: Record<string, any> = readJson(join(dir, "routes.json"), {});
  const cases = loadCases();
  const todo = cases.filter((c) => routes[c.id]?.coverage === "full" && !existsSync(join(dir, "spine", `${c.id}.json`))).slice(0, max);
  say(`spine: ${todo.length} cases with a full plan to run alone (of ${cases.length})`);
  let restoring = false;
  const restoreAll = async () => { if (restoring) return; restoring = true; for (const p of cfg.readPending(run) ?? []) await cfg.restore(run, p.company, p.key).catch(() => undefined); };
  process.on("SIGINT", async () => { say("stopped by hand — restoring settings"); await restoreAll(); process.exit(1); });
  process.on("SIGTERM", async () => { say("stopped — restoring settings"); await restoreAll(); process.exit(1); });
  for (const c of todo) {
    if (existsSync(join(dir, "STOP.txt"))) { say("STOP.txt present — not continuing"); break; }
    const r = routes[c.id];
    const switched: Array<{ key: string; line: string; ok: boolean }> = [];
    let refused = "";
    for (const s of settingsOf(r, c.id)) {
      // always through switchSetting: it also takes a HOLD (agents/config/holds.json), so the executor running beside
      // spine cannot switch it away mid-case; a setting another run holds at another value → wait (up to 20 min)
      let sw: any;
      for (let w = 0; w < 20; w++) {
        sw = await cfg.switchSetting(run, company, s.key, s.value, [c.id], "bench: spine runs this case alone");
        if (!/^HELD/.test(String(sw.line))) break;
        if (w === 0) say(`${c.id}: ${s.key} is held by another run — waiting`);
        await new Promise((res) => setTimeout(res, 60_000));
      }
      switched.push({ key: s.key, line: sw.line, ok: sw.ok });
      if (!sw.ok) { refused = `${s.key}: ${sw.line}`; break; }
    }
    if (refused) {
      await restoreAll(); restoring = false;
      writeFileSync(join(dir, "spine", `${c.id}.json`), JSON.stringify({ id: c.id, status: "Not run", why: `a setting the plan needs could not be switched — ${refused}`, benchSettings: switched }, null, 1));
      say(`${c.id}: not run — setting refused (${refused.slice(0, 120)})`);
      continue;
    }
    const before = await maxEventId();
    const t0 = Date.now();
    const spineLogAt = spineSettingLines().length;
    let out: any = null;
    for (let tries = 0, netRetry = 0; tries < 10; tries++) {
      out = await tools.spine_run_case({ id: c.id, company, timeout_s: 1500 }).catch((e: Error) => ({ status: "Error", why: e.message }));
      const w = `${out?.why ?? ""} ${out?.error ?? ""}`;
      if (/already going|already running/i.test(w)) { say(`${c.id}: spine is busy, waiting 60 s`); await new Promise((res) => setTimeout(res, 60_000)); continue; }
      // 14 Dec: a dropped connection is the network, not the case — one fair retry, and the first answer is kept beside it
      if (netRetry < 1 && /ECONNRESET|socket disconnected|TLS connection|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ended without a result/i.test(w)) {
        netRetry++; out.benchNote = "network drop — retried once"; writeFileSync(join(dir, "spine", `${c.id}.net1.json`), JSON.stringify(out, null, 1).replace(/(access-token|authorization|x-api-key|app-secret)([^A-Za-z0-9\[]{1,6})[A-Za-z0-9._\-+/=]{8,}/gi, "$1$2[removed]"));
        say(`${c.id}: network drop (${w.slice(0, 80)}) — one retry in 30 s`); await new Promise((res) => setTimeout(res, 30_000)); continue;
      }
      break;
    }
    // 14 Dec: spine's own sheet runner also switches settings (default_event_type for a planned event type); SRC-CRE-017
    // switched rfi → auction and logged no restore. Any switch it made during this case with no restore after it is
    // put back here, through config.ts (approval list, record), and written in the case's file.
    out.benchSpineLeftovers = await repairSpineLeftovers(spineLogAt, c.id);
    // restore every setting switched for this case, at once, and read it back
    for (const s of switched.filter((x) => x.ok)) {
      const back: any = await cfg.restore(run, company, s.key).catch((e: Error) => [{ line: `restore failed: ${e.message}` }]);
      s.line += ` · restored: ${JSON.stringify(back).slice(0, 140)}`;
    }
    const aud = await audienceCheck(before);
    const foreignAll = await foreignPrCheck(before);
    // 14 Dec 12:47: another spine (same "spine-ui-automation-<n>" titles, older code) also runs on PROCOL DEMO. Its events are
    // withdrawn all the same, but OUR run stops only for an event this case made (its title is in the case's own log).
    const ownText = JSON.stringify(out?.lines ?? []) + JSON.stringify(out?.result?.steps ?? []);
    const titles = new Map((await db("select id, title from event_groups where id = any($1::bigint[])", [foreignAll.map((f) => f.id)]).catch(() => [])).map((r: any) => [Number(r.id), String(r.title ?? "")]));
    const foreign = foreignAll.filter((f) => { const t = titles.get(f.id); return !!t && ownText.includes(t); });
    if (foreignAll.length > foreign.length) {
      const other = foreignAll.filter((f) => !foreign.includes(f));
      say(`${c.id}: withdrew ${other.length} event(s) on other people's PRs made by ANOTHER process (not this case): ${JSON.stringify(other)}`);
      appendFileSync(join(dir, "foreign-pr-guard.jsonl"), JSON.stringify({ at: new Date().toISOString(), during: c.id, byOther: other }) + "\n");
    }
    if (foreign.length) {
      const msg = `FOREIGN PR on an event made during ${c.id}: ${JSON.stringify(foreign)}`;
      writeFileSync(join(dir, "STOP.txt"), `${new Date().toISOString()} ${msg}\n`); say(`STOP — ${msg}`);
      out.benchForeignPr = foreign; writeFileSync(join(dir, "spine", `${c.id}.json`), JSON.stringify(out, null, 1).replace(/(access-token|authorization|x-api-key|app-secret)([^A-Za-z0-9\[]{1,6})[A-Za-z0-9._\-+/=]{8,}/gi, "$1$2[removed]"));
      break;
    }
    out.benchSettings = switched; out.benchMs = Date.now() - t0;
    try { learnExtraConfigs(c.id, out, switched); } catch { /* learning is best effort */ } out.benchEvents = aud.events.filter((e: any) => (e.title && (ownText.includes(String(e.title)) || String(e.title).includes(c.id))) || (out?.result?.event?.id && Number(out.result.event.id) === Number(e.id)) || (out?.result?.event?.ref && String(e.ref ?? "") === String(out.result.event.ref))); out.benchEventsInWindow = aud.events.length; // 14 Dec (watcher): only events this case named
    writeFileSync(join(dir, "spine", `${c.id}.json`), JSON.stringify(out, null, 1).replace(/(access-token|authorization|x-api-key|app-secret)([^A-Za-z0-9\[]{1,6})[A-Za-z0-9._\-+/=]{8,}/gi, "$1$2[removed]"));
    const steps: any[] = out?.result?.steps ?? [];
    const allDone = steps.length > 0 && steps.every((s) => s.outcome === "done" || s.outcome === "checked");
    say(`${c.id}: spine ${out?.status} (${steps.filter((s) => s.outcome === "done" || s.outcome === "checked").length}/${steps.length} planned steps) in ${Math.round((Date.now() - t0) / 1000)} s${out.benchEvents.length ? ` · its events: ${out.benchEvents.map((e: any) => e.id).join(",")}` : ""}${aud.events.length > out.benchEvents.length ? ` (${aud.events.length - out.benchEvents.length} other event(s) made by others in the window)` : ""}`);
    // 14 Dec (watcher R2): an event built from a PR takes the PR line's title ("RM-HARDWARE"), so the title test above
    // misses it — every event this case itself made is audience-checked too, whatever its title
    const ownIds = new Set((out.benchEvents ?? []).map((e: any) => Number(e.id)));
    for (const r of aud.rows) if (ownIds.has(Number(r.id)) && r.audience_id != null && !QA_VENDORS.has(Number(r.audience_id)) && !aud.outside.includes(r)) aud.outside.push(r);
    if (aud.outside.length) {
      const msg = `NON-QA VENDOR on an event made during ${c.id}: ${JSON.stringify(aud.outside.slice(0, 5))}`;
      writeFileSync(join(dir, "STOP.txt"), msg + "\n"); say(`STOP — ${msg}`); break;
    }
    if (out?.status === "Pass" && allDone) {
      const entry = {
        at: new Date().toISOString(), run, case_id: c.id, agent: "bench (spine alone)", chain: "spine", status: "Pass", ran_by: "spine",
        actual: `Spine ran every planned step (${steps.length}) and saw what the case expects. ${String(out.why ?? "").slice(0, 200)}`,
        rfx_po: out?.result?.event?.ref ?? out?.result?.event?.title ?? "", evidence: (out?.result?.shots ?? []).map((s: any) => s.file),
        steps: steps.map((s: any, i: number) => ({ n: s.n ?? i + 1, step: String(s.words ?? ""), did: String(s.detail ?? ""), how: "spine", saw: String(s.detail ?? ""), ok: s.outcome === "done" || s.outcome === "checked" })),
        minutes: Math.round(((Date.now() - t0) / 60000) * 10) / 10, remarks: switched.length ? `settings: ${switched.map((s) => s.line).join(" | ").slice(0, 400)}` : undefined,
      };
      mkdirSync(join(dirname(dir), "work"), { recursive: true });
      appendFileSync(join(dirname(dir), "work", "ledger.jsonl"), JSON.stringify(entry) + "\n");
    }
  }
  await restoreAll();
  if (pool) await pool.end().catch(() => undefined);
}

// ---------- what the agent must still do ----------
function agentQueue() {
  const rows = bench.caseRows(run);
  const open = rows.filter((r: any) => r.status !== "Pass" && !["Fail", "Observation", "Blocked"].includes(r.status))
    // a case spine will still try alone (full plan, not run yet) is not the agent's yet
    .filter((r: any) => !(r.coverage === "full" && !r.spine) && r.coverage !== "-");
  // one case per module in turn, so a time-boxed round measures every module, not only the first ones
  const byMod = new Map<string, any[]>(); for (const r of open) { const l = byMod.get(r.module) ?? []; l.push(r); byMod.set(r.module, l); }
  const inter: any[] = []; for (let i = 0; [...byMod.values()].some((l) => l.length > i); i++) for (const l of byMod.values()) if (l[i]) inter.push(l[i]);
  const q = inter.map((r: any) => ({
    id: r.id, module: r.module, title: r.title, coverage: r.coverage, spine: r.spine ? `${r.spine.status}: ${String(r.spine.why ?? "").slice(0, 200)}` : "not run by spine", gaps: r.gaps.slice(0, 4),
  }));
  writeFileSync(join(dir, "agent-queue.json"), JSON.stringify({ run, made: new Date().toISOString(), cases: q }, null, 1));
  say(`agent queue: ${q.length} cases for the executor`);
}

function metrics() {
  const m = bench.saveMetrics(run);
  say(`metrics: ${m.funnel.map((f: any) => `${f.stage.split(" (")[0]} ${f.n}`).join(" → ")} · ran by ${JSON.stringify(m.ranBy)} · fidelity ${m.fidelityPct}%`);
  const round = opt("round");
  if (round) bench.registerRound({ round, run, label: opt("label", round)!, input });
}

if (phase === "all" || phase === "intake") { if (phase === "intake" || !existsSync(join(dir, "cases.json"))) await intake(); }
if (phase === "all" || phase === "route") await route();
if (phase === "guard") {
  const hit = await foreignPrCheck(104221);
  say(hit.length ? `GUARD: withdrew ${hit.length} event(s) of ours on other people's PRs: ${JSON.stringify(hit)}` : "guard: no event of ours on another person's PR");
  if (hit.length) appendFileSync(join(dir, "foreign-pr-guard.jsonl"), JSON.stringify({ at: new Date().toISOString(), hit }) + "\n");
}
if (phase === "all" || phase === "spine") await spinePhase();
if (phase === "all" || phase === "agentq") agentQueue();
if (phase === "all" || phase === "metrics" || phase === "agentq") metrics();
process.exit(0);
