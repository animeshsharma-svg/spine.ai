// Helper-script tools for the procol MCP server (22 Dec 2026) — the helpers in agents/recipes/helpers/ (helper-scripts.md),
// made available to agents that have NO shell (spine's Home case agent). Each tool works in the run's own work folder
// (prototype/data/evidence/<run>/work, git-ignored), writes one log line per call, and keeps the helpers' guards plus ours:
//   helper_signin      sign an existing user of an APPROVED company in, no SMS (header file for the tools below)
//   can_act            "can this person take action?" on an event response, per signed-in person (read-only)
//   mail_search        the test mailbox: mails / count per person since a time (read-only)
//   mail_open          one mail's text; with part, saves an attachment (e.g. an export sent by mail) into the run folder
//   qa_prospect        START STATE: a fresh QA vendor prospect (Not Initiated) with chosen city + categories (22 Dec heal)
//   qa_team            read / create / save a 'QA …' team (the write path procol_request refuses) (22 Dec heal)
//   vendor_signup      sign a QA vendor (qa_…@example.com, name "QA …") up and in for an APPROVED company
//   vendor_form        fill / submit a QA vendor's onboarding form by request (opts | fill | submit | loop)
//   vendor_form_read   a vendor's saved onboarding form, field by field (read-only)
//   start_onboarding   start vendor onboarding from a template (APPROVED company, title "QA …")
//   vendor_bulk_sheet  fill the company's vendor bulk-upload format with test rows (a file in the run folder)
//   screen_snippet     a ready Playwright snippet (PR Add PO & Close, publish, field pictures, form fill / read / type) to run
//                      with the browser's run-code tool
// Private values (mailbox address, sandbox) come from agents/recipes/helpers/local.env; nothing secret is returned.
import { z } from "zod";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

type Helpers = {
  text: (v: unknown, max?: number) => any; fail: (m: string) => any; runDir: (run: string) => string;
  log: (run: string, kind: string, entry: object) => void; approved: () => Set<number>; proto: string;
  /** the company's live buyer session (the server's own) and the read-only DB — for qa_prospect */
  buyer?: (company: number) => Promise<any>; q?: (sql: string, params?: unknown[]) => Promise<any[]>;
};

const QA_EMAIL = /^qa_[a-z0-9_.-]+@example\.com$/i;
const KEY = /^[a-z0-9][a-z0-9_-]{0,30}$/i;
const UUIDISH = /^[A-Za-z0-9_=-]{4,80}$/;
const SNIPPETS: Record<string, [string, string]> = {
  "pr-add-po-close": ["screens/pr-add-po-close.js", "__ARGS__"],
  "publish-event": ["screens/publish-event.js", "__S__"],
  "field-shots": ["screens/field-shots.js", "__CFG__"],
  "vendor-fillform": ["vendor/fillform.js", "__CFG__"],
  "vendor-typefield": ["vendor/typefield.js", "__STEP__"],
  "vendor-readform": ["vendor/readform.js", ""],
};

export function registerHelperTools(server: any, h: Helpers) {
  const RCA = join(h.proto, "..");
  const HELP = join(RCA, "agents", "recipes", "helpers");
  const TSX = join(h.proto, "node_modules", ".bin", "tsx");
  const who2 = (W: string, who: string) => { try { return JSON.parse(readFileSync(join(W, `who-${who}.json`), "utf8")); } catch { return null; } };

  /** run one helper with the run folder as W; never more than `secs`; output trimmed (the helpers print no secrets) */
  function runHelper(run: string, cmd: string, args: string[], env: Record<string, string> = {}, secs = 300): Promise<{ code: number; out: string }> {
    const W = h.runDir(run);
    return new Promise((res) => {
      const child = spawn(cmd, args, { cwd: RCA, env: { ...process.env, ...env, W } });
      let out = ""; child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
      const t = setTimeout(() => { try { child.kill("SIGTERM"); } catch { /* gone */ } res({ code: -1, out: out + "\n(timed out)" }); }, secs * 1000);
      child.on("close", (c) => { clearTimeout(t); res({ code: c ?? 0, out: out.replace(/npm notice.*\n/g, "").slice(-8000) }); });
      child.on("error", (e) => { clearTimeout(t); res({ code: -2, out: String(e.message) }); });
    });
  }
  const done = (run: string, tool: string, args: object, r: { code: number; out: string }) => {
    h.log(run, "helpers", { tool, args, code: r.code });
    return r.code === 0 ? h.text(r.out.trim() || "done") : h.fail(`${tool} ended with ${r.code}: ${r.out.trim().slice(-1500)}`);
  };

  server.registerTool("helper_signin", {
    description: "Sign an existing user of an APPROVED company in WITHOUT an SMS (verify-only; phone + the company's UAT code read from the read-only DB, never shown). Use it for a second person (team member, approver, admin). It leaves (1) a header file under `who`, used by can_act, vendor_form_read and start_onboarding, and (2) a browser session file: pass the path it returns to the browser's set-storage-state tool and reopen the page, and every screen step (clicks, uploads, what is shown or hidden) runs AS that person. A case that says 'log in as <member>' is done this way — never run that person's screen steps as the main buyer.",
    inputSchema: { run: z.string(), who: z.string(), company: z.number(), user: z.number() },
  }, async ({ run, who, company, user }: any) => {
    if (!KEY.test(who)) return h.fail("who: letters, digits, - and _ only");
    if (!h.approved().has(company)) return h.fail(`company ${company} is not approved for runs`);
    const r = await runHelper(run, "node", [join(HELP, "session", "signin-db.mjs"), who, String(company), String(user)]);
    if (r.code === 0) {
      writeFileSync(join(h.runDir(run), `who-${who}.json`), JSON.stringify({ company, user, at: new Date().toISOString() }));
      // 22 Dec (ARG-06CDK): cases ran a screen step as the support admin because the agent did not know the next move
      r.out = `${r.out.trim()}\nTO ACT ON SCREEN AS THIS PERSON: call the browser's set-storage-state tool with this file, then open the page again — ${join(h.runDir(run), `state-${who}.json`)}\n(Uploads, clicks and what the screen shows are then this person's. To go back, sign the main buyer in the same way or use procol browser_signin.)`;
    }
    return done(run, "helper_signin", { who, company, user }, r);
  });

  server.registerTool("can_act", {
    description: "\"Can this person take action?\" — reads Procol's own can_take_action flag on an event response (an onboarding, a quote) as each signed-in person sees it (helper_signin / vendor_signup first). Read-only. For a button that must be hidden, also look at the screen as that person.",
    inputSchema: { run: z.string(), trade_uuid: z.string(), response_uuid: z.string(), people: z.array(z.string()).min(1).max(12) },
  }, async ({ run, trade_uuid, response_uuid, people }: any) => {
    if (!UUIDISH.test(trade_uuid) || people.some((p: string) => !KEY.test(p))) return h.fail("bad trade uuid or person key");
    const W = h.runDir(run);
    const missing = people.filter((p: string) => !existsSync(join(W, `h-${p}.txt`)));
    if (missing.length) return h.fail(`not signed in in this run: ${missing.join(", ")} (helper_signin first)`);
    return done(run, "can_act", { trade_uuid, people }, await runHelper(run, "bash", [join(HELP, "access", "can-act.sh"), trade_uuid, response_uuid, ...people], {}, 120));
  });

  server.registerTool("mail_search", {
    description: "The TEST mailbox (every mail UAT sends): which mails went out, to whom, how many per person. mode list = one line per mail (time | subject | to | cc | id); count = mails per recipient. query = words to search (subject, RFX number, an address); since = ISO time (use the case's start). Read-only.",
    inputSchema: { run: z.string(), query: z.string(), since: z.string().optional(), mode: z.enum(["list", "count"]).optional() },
  }, async ({ run, query, since, mode }: any) => {
    return done(run, "mail_search", { query, since, mode }, await runHelper(run, "bash", [join(HELP, "mail", "mailpit.sh"), mode === "count" ? "count" : "search", query, since ?? "1970"], {}, 60));
  });

  server.registerTool("mail_open", {
    description: "Open one test mail by id (from mail_search): its subject and text. With part (the attachment's part id, seen in the mail), saves that attachment — e.g. an export Procol only sends by mail — into the run folder as file_name and says where.",
    inputSchema: { run: z.string(), id: z.string(), part: z.string().optional(), file_name: z.string().optional() },
  }, async ({ run, id, part, file_name }: any) => {
    if (!/^[A-Za-z0-9_-]{4,80}$/.test(id)) return h.fail("bad mail id");
    if (part) {
      const f = join(h.runDir(run), basename(file_name || `mail-${id}-${part}`));
      return done(run, "mail_open", { id, part, file: f }, await runHelper(run, "bash", [join(HELP, "mail", "mailpit.sh"), "part", id, part, f], {}, 60));
    }
    return done(run, "mail_open", { id }, await runHelper(run, "bash", [join(HELP, "mail", "mailpit.sh"), "get", id], {}, 60));
  });

  server.registerTool("vendor_signup", {
    description: "Sign a QA vendor up and in for a buyer company that invited it: first sign-in, vendor_signup (accepts the invitation), second sign-in. Leaves the vendor's header file + browser session (state-<key>.json, for browser_set_storage_state) in the run folder. ONLY qa_…@example.com and a name starting 'QA '; APPROVED companies only. skip_signup when it signed up before.",
    inputSchema: { run: z.string(), company: z.number(), key: z.string(), email: z.string(), name: z.string(), skip_signup: z.boolean().optional() },
  }, async ({ run, company, key, email, name, skip_signup }: any) => {
    if (!KEY.test(key)) return h.fail("key: letters, digits, - and _ only");
    if (!QA_EMAIL.test(email) || !/^QA /.test(name)) return h.fail("only qa_…@example.com vendors with a name starting 'QA '");
    if (!h.approved().has(company)) return h.fail(`company ${company} is not approved for runs`);
    const r = await runHelper(run, TSX, [join(HELP, "vendor", "vendor.ts"), key, email, name], { TENANT: String(company), ...(skip_signup ? { SKIP_SIGNUP: "1" } : {}) }, 240);
    if (r.code === 0) writeFileSync(join(h.runDir(run), `who-${key}.json`), JSON.stringify({ company, vendor: email, at: new Date().toISOString() }));
    return done(run, "vendor_signup", { company, key, email }, r);
  });

  // 22 Dec, healing loop (root cause "fresh vendor prospect start state", 8 cases on Amity): a case that needs a prospect
  // whose onboarding has NOT started found the named QA vendor used up by an earlier run and stopped. This makes a fresh one.
  server.registerTool("qa_prospect", {
    description: "START STATE: make a FRESH QA vendor prospect (onboarding 'Not Initiated') on an APPROVED company — use it whenever a case needs a prospect and the one it names is missing, already 'In Progress', rejected or has the wrong city / categories (a leftover of an earlier run is never a reason to stop). Sends the buyer's own Invite Vendor request. name must start 'QA ', email must be a NEW qa_…@example.com. city_id: `select id, name, country_id from cities where name ilike '…'` (the vendor's country comes from its city); category_ids ('Deals in'): `select id, name, ancestry from product_categories where company_id = <company> and name ilike '…'`. Returns the new vendor company's uuid — carry on with the case using this vendor, and say in the result that a fresh prospect stood in for the named one.",
    inputSchema: { run: z.string(), company: z.number(), name: z.string(), email: z.string(), city_id: z.number().optional(), category_ids: z.array(z.number()).max(10).optional(), tax_type_country_mapping_id: z.number().optional(), address: z.string().optional() },
  }, async ({ run, company, name, email, city_id, category_ids, tax_type_country_mapping_id, address }: any) => {
    if (!h.buyer || !h.q) return h.fail("qa_prospect is not wired in this server");
    if (!h.approved().has(company)) return h.fail(`company ${company} is not approved for runs`);
    if (!QA_EMAIL.test(email) || !/^QA /.test(name)) return h.fail("only a name starting 'QA ' and a qa_…@example.com email");
    try {
      if ((await h.q(`select 1 from users where lower(email) = lower($1) limit 1`, [email])).length) return h.fail(`${email} is already used — pick a new qa_…@example.com (add the time, e.g. qa_vot_${Date.now().toString().slice(-6)}@example.com)`);
      const cats: number[] = category_ids ?? [];
      if (cats.length) {
        const mine = await h.q(`select id from product_categories where id = any($1::int[]) and company_id = $2`, [cats, company]);
        if (mine.length !== cats.length) return h.fail(`category ids ${cats.filter((c) => !mine.some((m: any) => Number(m.id) === c)).join(", ")} are not this company's categories`);
      }
      const body: any = { invite_type: "vendor_invite", firm_name: name, name: `${name} Contact`, email, category: "manufacturer", address: address || `${name} Street`, skip_vendor_onboarding: false,
        ...(city_id ? { city_id } : {}), ...(cats.length ? { category_ids: cats } : {}), ...(tax_type_country_mapping_id ? { tax_type_country_mapping_id } : {}) };
      const api = await h.buyer(company);
      const r = await api.attempt("POST", "/invitations/send_invite", { body });
      h.log(run, "helpers", { tool: "qa_prospect", args: { company, name, email, city_id, category_ids: cats }, code: r.ok ? 0 : 1, status: r.status });
      if (!r.ok) return h.fail(`the invite was refused: HTTP ${r.status} ${r.errorCode ?? ""} ${r.errorMessage ?? ""}`.trim());
      const co = r.data?.company ?? {};
      return h.text({ created: true, vendor: name, email, vendor_company_uuid: co.uuid ?? null, vendor_company_id: co.id ?? null, onboarding: "Not Initiated (a prospect)", note: "Find it under Vendors > Prospects; sign it up with vendor_signup only when the case needs the vendor's side." });
    } catch (e: any) { return h.fail(String(e?.message ?? e).slice(0, 300)); }
  });

  // 22 Dec, healing loop (root cause "team save write path missing"): procol_request refuses every change to teams, so a
  // case that must SEND a team save (to read the product's refusal, or to set a QA team up) could not. Only "QA …" teams.
  server.registerTool("qa_team", {
    description: "Create or save a TEAM whose name starts 'QA ' on an APPROVED company — the write path for team cases (procol_request refuses team changes). action read = the team as saved; create = POST a new team; save = PATCH an existing QA team (also the way to SEND a save the product should refuse and read its message). body is sent as given, e.g. {name, team_type: 'vendor_management'|'purchase', product_category_uuids: [], buyer_hub_uuids: [], country_uuids: []} — add any field the case tests (e.g. country_ids). Before the first save of a team its saved state is kept in the run folder and returned: put a changed team back with another save when the check is done. Never a team that is not a QA team.",
    inputSchema: { run: z.string(), company: z.number(), action: z.enum(["read", "create", "save"]), team_uuid: z.string().optional(), body: z.record(z.string(), z.any()).optional() },
  }, async ({ run, company, action, team_uuid, body }: any) => {
    if (!h.buyer) return h.fail("qa_team is not wired in this server");
    if (!h.approved().has(company)) return h.fail(`company ${company} is not approved for runs`);
    const isQa = (n: unknown) => /^qa[ _]/i.test(String(n ?? "").trim());
    try {
      const api = await h.buyer(company);
      const say = (r: any) => ({ http: r.status, ok: !!r.ok, code: r.errorCode ?? null, message: r.errorMessage ?? null, data: r.ok ? r.data : undefined });
      if (action === "create") {
        if (!isQa(body?.name)) return h.fail("a new team's name must start 'QA '");
        const r = await api.attempt("POST", "/teams", { body });
        h.log(run, "helpers", { tool: "qa_team", args: { company, action, name: body.name }, code: r.ok ? 0 : 1, status: r.status });
        return h.text(say(r), 6000);
      }
      if (!team_uuid || !UUIDISH.test(team_uuid)) return h.fail("team_uuid is needed (the id in the team's page address)");
      const cur = await api.attempt("GET", `/teams/${encodeURIComponent(team_uuid)}`);
      if (!cur.ok) return h.fail(`team not readable: HTTP ${cur.status} ${cur.errorMessage ?? ""}`);
      const team = cur.data?.team ?? cur.data ?? {};
      if (!isQa(team.name)) return h.fail(`"${String(team.name ?? "?").slice(0, 60)}" is not a QA team — only teams whose name starts 'QA ' may be changed`);
      if (action === "read") return h.text(team, 8000);
      if (body?.name !== undefined && !isQa(body.name)) return h.fail("a QA team keeps a name that starts 'QA '");
      const before = join(h.runDir(run), `team-before-${team_uuid.replace(/[^A-Za-z0-9]/g, "_")}.json`);
      if (!existsSync(before)) writeFileSync(before, JSON.stringify(team, null, 1));
      const r = await api.attempt("PATCH", `/teams/${encodeURIComponent(team_uuid)}`, { body: { name: team.name, team_type: team.team_type, ...(body ?? {}) } });
      h.log(run, "helpers", { tool: "qa_team", args: { company, action, team: team.name, keys: Object.keys(body ?? {}) }, code: r.ok ? 0 : 1, status: r.status });
      return h.text({ ...say(r), team: team.name, saved_state_before_first_change: before, note: r.ok ? "The save went through — put the team back with another save when the check is done." : "The save was refused — nothing changed." }, 6000);
    } catch (e: any) { return h.fail(String(e?.message ?? e).slice(0, 300)); }
  });

  server.registerTool("vendor_form", {
    description: "Fill / submit a QA vendor's onboarding form through the vendor app's own requests (vendor_signup first; the vendor answers only its own form). mode opts = what each required dropdown offers; fill = save every page with test values; submit = send; loop = fill → submit → add the field the form still asks for → repeat until it goes through. extra_fields = optional field names to fill too. For what the SCREEN does, use screen_snippet vendor-fillform instead.",
    inputSchema: { run: z.string(), who: z.string(), trade_uuid: z.string(), vendor_company_uuid: z.string(), response_uuid: z.string(), mode: z.enum(["opts", "fill", "submit", "loop"]), extra_fields: z.array(z.string()).optional() },
  }, async ({ run, who, trade_uuid, vendor_company_uuid, response_uuid, mode, extra_fields }: any) => {
    const W = h.runDir(run);
    if (!KEY.test(who) || !who2(W, who)?.vendor) return h.fail(`${who} is not a QA vendor signed up in this run (vendor_signup first)`);
    if (![trade_uuid, vendor_company_uuid, response_uuid].every((u: string) => UUIDISH.test(u))) return h.fail("bad uuid");
    const env = { VFILL_EXTRA: JSON.stringify(extra_fields ?? []) };
    const r = mode === "loop"
      ? await runHelper(run, "bash", [join(HELP, "vendor", "vfill-loop.sh"), who, trade_uuid, vendor_company_uuid, response_uuid], env, 900)
      : await runHelper(run, TSX, [join(HELP, "vendor", "vfill.ts"), who, trade_uuid, vendor_company_uuid, response_uuid, mode], env, 300);
    return done(run, "vendor_form", { who, trade_uuid, mode }, r);
  });

  server.registerTool("vendor_form_read", {
    description: "A vendor's saved onboarding form, field by field: field | value | draft value — as `who` sees it (the vendor itself, or a buyer signed in with helper_signin). Read-only.",
    inputSchema: { run: z.string(), who: z.string(), trade_uuid: z.string(), response_uuid: z.string() },
  }, async ({ run, who, trade_uuid, response_uuid }: any) => {
    const W = h.runDir(run);
    if (!KEY.test(who) || !existsSync(join(W, `h-${who}.txt`))) return h.fail(`${who} is not signed in in this run`);
    if (!UUIDISH.test(trade_uuid) || !UUIDISH.test(response_uuid)) return h.fail("bad uuid");
    const qd = join(W, `qd-${who}.json`);
    const a = await runHelper(run, "bash", [join(HELP, "api", "call.sh"), who, "GET", `v1/trade/${trade_uuid}/quote_details/${encodeURIComponent(response_uuid)}`], { OUT: qd }, 60);
    if (!/^2\d\d/.test(a.out.trim())) return done(run, "vendor_form_read", { who, trade_uuid }, { code: 1, out: a.out });
    return done(run, "vendor_form_read", { who, trade_uuid }, await runHelper(run, "bash", [join(HELP, "vendor", "draftvals.sh"), qd], {}, 30));
  });

  server.registerTool("start_onboarding", {
    description: "Start vendor onboarding for chosen vendor companies from a template, the way the screen's Start Onboarding does. `who` = a buyer signed in with helper_signin for an APPROVED company; title must start 'QA '. Creates the onboarding event(s) — record what it made.",
    inputSchema: { run: z.string(), who: z.string(), template_uuid: z.string(), vendor_company_uuids: z.array(z.string()).min(1).max(10), title: z.string() },
  }, async ({ run, who, template_uuid, vendor_company_uuids, title }: any) => {
    const W = h.runDir(run);
    const w = who2(W, who);
    if (!KEY.test(who) || !w?.company) return h.fail(`${who} is not a buyer signed in with helper_signin in this run`);
    if (!h.approved().has(Number(w.company))) return h.fail(`company ${w.company} is not approved for runs`);
    if (!/^QA /.test(title)) return h.fail("title must start 'QA '");
    if (![template_uuid, ...vendor_company_uuids].every((u: string) => UUIDISH.test(u))) return h.fail("bad uuid");
    const t = await runHelper(run, "bash", [join(HELP, "api", "call.sh"), who, "GET", `templates/${template_uuid}`], { OUT: join(W, "template-detail.json") }, 60);
    if (!/^2\d\d/.test(t.out.trim())) return done(run, "start_onboarding", { who, template_uuid }, { code: 1, out: `template not readable: ${t.out}` });
    return done(run, "start_onboarding", { who, template_uuid, vendor_company_uuids, title }, await runHelper(run, "bash", [join(HELP, "vendor", "start-onboarding.sh"), who, vendor_company_uuids.join(","), title], {}, 120));
  });

  server.registerTool("vendor_bulk_sheet", {
    description: "Fill the company's vendor bulk-upload format with test rows: first download the format on the screen (Vendors > Bulk Upload), then pass its file name — the tool finds it in the run folder, the browser's download folder or Downloads (saved in the last 2 hours); writes out_name into the run folder for upload on the screen. rows = [{\"<exact column header>\": value}, …]; a column starting 'QA Extra' is added to test unknown columns. Changes nothing in Procol.",
    inputSchema: { run: z.string(), format_file: z.string(), rows: z.array(z.record(z.string(), z.any())).min(1).max(200), out_name: z.string(), sheet: z.string().optional(), header_row: z.number().optional() },
  }, async ({ run, format_file, rows, out_name, sheet, header_row }: any) => {
    const W = h.runDir(run);
    // the screen's download lands in the case browser's output folder or Chrome's Downloads, not the run folder (22 Dec,
    // VOT on Amity): look for THAT file name there too — only a file saved in the last 2 hours, never "the latest file"
    const name = basename(format_file);
    const places = format_file.startsWith("/") ? [format_file] : [join(W, name), join(W, "..", "agent", "browser", name), join(homedir(), "Downloads", name)];
    const fresh = (f: string) => { try { return existsSync(f) && Date.now() - statSync(f).mtimeMs < 2 * 3600_000; } catch { return false; } };
    const fmt = places.find((f) => (f === format_file ? existsSync(f) : fresh(f)));
    if (!fmt) return h.fail(`no format file "${name}" (looked in the run folder, the browser's download folder and Downloads, last 2 hours) — download it from Vendors > Bulk Upload first`);
    const rf = join(W, `bulk-rows-${Date.now()}.json`); writeFileSync(rf, JSON.stringify(rows));
    const out = join(W, basename(out_name.endsWith(".xlsx") ? out_name : `${out_name}.xlsx`));
    return done(run, "vendor_bulk_sheet", { format_file, out }, await runHelper(run, "python3", [join(HELP, "vendor", "bulk-sheet.py"), fmt, rf, out, ...(sheet ? [sheet] : []), ...(header_row ? [String(header_row)] : [])], {}, 60));
  });

  server.registerTool("screen_snippet", {
    description: "A ready Playwright snippet for a screen that fights the usual clicks, with your arguments filled in — run the returned code with the browser's run-code tool (browser_run_code_unsafe). Names: pr-add-po-close (tick PR line items on Open, Actions > Add PO & Close, PO number/date/file, submit — ONLY line items of PRs this run made), publish-event (publish from the create screen and untick 'Publish as open tender'), field-shots (close-up picture of each named field), vendor-fillform (fill / submit a vendor form on screen), vendor-typefield (type a value by hand — the control), vendor-readform (read every field as the screen shows it). args = the snippet's settings object (see agents/recipes/helper-scripts.md).",
    inputSchema: { name: z.enum(Object.keys(SNIPPETS) as [string, ...string[]]), args: z.any().optional() },
  }, async ({ name, args }: any) => {
    const [file, ph] = SNIPPETS[name];
    // the usage comments mention the placeholder too: drop them first, then fill every remaining placeholder
    let code = readFileSync(join(HELP, file), "utf8").split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n").trim();
    if (ph) { if (args === undefined) return h.fail(`${name} needs args (${ph})`); code = code.split(ph).join(JSON.stringify(args)); }
    if (/__[A-Z]+__/.test(code)) return h.fail(`${name}: a placeholder was left unfilled`);
    return h.text(code, 30000);
  });
}
