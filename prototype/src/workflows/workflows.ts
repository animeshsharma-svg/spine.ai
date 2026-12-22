/**
 * CLIENT WORKFLOWS → MAP → TEST CASES → RUN (19 Dec 2026, Aanya: "for testing a new client i will provide you
 * workflows … build a system to understand the workflows, you can ask the user if you're confused").
 * Her choices: flowcharts (images), documents and typed text; map + cases + run; ask as it goes.
 *
 *   1. READ    Claude Code on this Mac's plan reads every file (it sees flowchart images) and the typed words, and
 *              checks them against the client's real Procol set-up (read-only DB: approval workflows, users, the
 *              document types and their statuses). Out comes a MAP: roles, flows step by step (who, does what,
 *              where in Procol, which document, the status after), branches and approvals — and its DOUBTS.
 *   2. ASK     each doubt is a question card, one at a time, with its options and its own guess; the job waits for
 *              the tester (this is the set-up, not a run, so "Unattended runs" does not cut it short). "Use your
 *              guess" takes the guess and says so. When all are answered the map is read again with the answers;
 *              new doubts are asked the same way (at most 3 rounds).
 *   3. WRITE   test cases from the map — every flow end to end, every branch and condition, approvals approved and
 *              rejected, limits at the edge — into a sheet of their own (wf-<job>).
 *   4. RUN     the sheet runs whole (sheetCampaign), unattended, with its summary at the end.
 * A job lives in data/workflows/<id>.json; its files in data/workflows/<id>-files/.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { addSheetCases, renameSheet } from "../checks/sheetCases.js";
import { startCampaign } from "../checks/sheetCampaign.js";
import { textOf } from "../routes/prd.js";
import { notify } from "../checks/watchdog.js";
import { toolServers } from "../claude/toolServers.js";

const PROTO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const RCA = join(PROTO, "..");
const DIR = join(PROTO, "data", "workflows");
const MAX_ROUNDS = 3;

export interface Doubt { id: string; question: string; why: string; options: string[]; guess: string; answer?: string; how?: "answered" | "guess"; round: number }
export interface WfStep { n: number; who: string; does: string; where: string; document?: string; statusAfter?: string; condition?: string; approval?: string; next?: string }
export interface WfFlow { name: string; trigger: string; steps: WfStep[]; branches: Array<{ at: string; when: string; goes: string }>; ends: string }
export interface WorkflowMap { summary: string; roles: Array<{ role: string; who: string }>; flows: WfFlow[]; checked: Array<{ what: string; found: string }>; doubts: Array<Omit<Doubt, "round" | "answer" | "how">> }
export interface WorkflowJob {
  id: string; companyId: number; companyName: string; title: string; createdAt: string;
  status: "reading" | "asking" | "writing" | "running" | "done" | "failed";
  files: Array<{ name: string; file: string; kind: "image" | "doc" }>; text: string;
  round: number; lines: string[]; map?: WorkflowMap; doubts: Doubt[];
  sheet?: string; cases?: number; campaignId?: string; error?: string; failedAt?: "read" | "write"; noRun?: boolean;
}

const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const IMAGE = /\.(png|jpe?g|gif|webp|heic|bmp)$/i;
const file = (id: string) => join(DIR, `${id}.json`);
export function loadJob(id: string): WorkflowJob | null { try { return /^wf-[a-z0-9]+$/.test(id) ? JSON.parse(readFileSync(file(id), "utf8")) : null; } catch { return null; } }
function save(j: WorkflowJob): void { mkdirSync(DIR, { recursive: true }); writeFileSync(file(j.id), JSON.stringify(j, null, 1)); }
function say(j: WorkflowJob, line: string): void { j.lines = [...j.lines, line].slice(-200); save(j); }
export function listJobs(): Array<Pick<WorkflowJob, "id" | "title" | "companyName" | "status" | "createdAt" | "cases" | "sheet">> {
  if (!existsSync(DIR)) return [];
  return readdirSync(DIR).filter((f) => /^wf-[a-z0-9]+\.json$/.test(f)).map((f) => loadJob(f.slice(0, -5))).filter((j): j is WorkflowJob => !!j)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30)
    .map(({ id, title, companyName, status, createdAt, cases, sheet }) => ({ id, title, companyName, status, createdAt, cases, sheet }));
}

// ── one Claude Code call (this Mac's plan, never an API key), JSON out, its own sentences streamed to the page ──────
async function claudeJson(j: WorkflowJob, prompt: string, system: string, schema: object, opts: { maxTurns?: number; db?: boolean } = {}): Promise<any> {
  const dirs = ["--add-dir", join(DIR, `${j.id}-files`)];
  let mcp: string[] = [];
  if (opts.db) {
    try {
      const f = join(DIR, `${j.id}-files`, ".mcp.json");
      writeFileSync(f, JSON.stringify({ mcpServers: { procol: toolServers().procol } }), { mode: 0o600 }); // this checkout's (toolServers.ts)
      mcp = ["--mcp-config", f, "--strict-mcp-config"];
    } catch { /* no DB check: the map says so */ }
  }
  const args = ["-p", prompt, "--output-format", "stream-json", "--verbose", "--json-schema", JSON.stringify(schema), "--model", process.env.SPINE_AGENT_MODEL ?? "claude-opus-5-5",
    "--max-turns", String(opts.maxTurns ?? 40), "--permission-mode", "dontAsk", "--allowedTools", "Read", "Glob", ...(opts.db ? ["mcp__procol__db_select"] : []),
    "--disallowedTools", "Bash", "Write", "Edit", "NotebookEdit", "WebFetch", "WebSearch", ...mcp, ...(mcp.length ? [] : ["--strict-mcp-config"]),
    "--append-system-prompt", system, ...dirs];
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
  const last: any = await new Promise((res) => {
    const child = spawn("claude", args, { cwd: RCA, env, stdio: ["ignore", "pipe", "pipe"] });
    let pending = "", result: any = null;
    const killer = setTimeout(() => { try { child.kill("SIGTERM"); } catch { /* gone */ } }, 25 * 60_000);
    child.stdout.on("data", (b) => {
      pending += b;
      let nl: number;
      while ((nl = pending.indexOf("\n")) >= 0) {
        const raw = pending.slice(0, nl); pending = pending.slice(nl + 1);
        let ev: any; try { ev = JSON.parse(raw); } catch { continue; }
        if (ev.type === "result") { result = ev; continue; }
        if (ev.type !== "assistant") continue;
        for (const blk of ev.message?.content ?? []) if (blk.type === "text" && blk.text?.trim() && !blk.text.trim().startsWith("{")) say(j, clean(blk.text).slice(0, 240));
      }
    });
    child.on("error", () => { clearTimeout(killer); res(null); });
    child.on("close", () => { clearTimeout(killer); res(result); });
  });
  if (last?.subtype === "error_max_turns") throw new Error("Claude ran out of moves before it finished");
  const out = last?.structured_output ?? (() => { const m = String(last?.result ?? "").match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } })();
  if (!out) throw new Error(/limit/i.test(String(last?.result ?? "")) ? "the Claude plan's limit was reached — it carries on after the reset" : "Claude gave no answer");
  return out;
}

const STR = { type: "string" };
const MAP_SCHEMA = {
  type: "object", required: ["summary", "roles", "flows", "checked", "doubts"],
  properties: {
    summary: STR,
    roles: { type: "array", items: { type: "object", required: ["role", "who"], properties: { role: STR, who: STR } } },
    flows: { type: "array", items: { type: "object", required: ["name", "trigger", "steps", "branches", "ends"], properties: {
      name: STR, trigger: STR, ends: STR,
      steps: { type: "array", items: { type: "object", required: ["n", "who", "does", "where"], properties: { n: { type: "number" }, who: STR, does: STR, where: STR, document: STR, statusAfter: STR, condition: STR, approval: STR, next: STR } } },
      branches: { type: "array", items: { type: "object", required: ["at", "when", "goes"], properties: { at: STR, when: STR, goes: STR } } },
    } } },
    checked: { type: "array", items: { type: "object", required: ["what", "found"], properties: { what: STR, found: STR } } },
    doubts: { type: "array", items: { type: "object", required: ["id", "question", "why", "options", "guess"], properties: { id: STR, question: STR, why: STR, options: { type: "array", items: STR }, guess: STR } } },
  },
};
const CASES_SCHEMA = {
  type: "object", required: ["modules"],
  properties: { modules: { type: "array", items: { type: "object", required: ["name", "cases"], properties: { name: STR, cases: { type: "array", items: { type: "object",
    required: ["title", "scenario", "role", "portal", "preconditions", "testData", "steps", "expected", "priority", "type"],
    properties: { title: STR, scenario: STR, role: STR, portal: STR, preconditions: STR, testData: STR, steps: { type: "array", items: STR }, expected: STR, priority: STR, type: STR, configs: STR } } } } } } },
};

function inputsText(j: WorkflowJob): string {
  const docs = j.files.filter((f) => f.kind === "doc").map((f) => {
    let t = "";
    try { t = textOf(f.name, readFileSync(join(DIR, `${j.id}-files`, f.file))); } catch { t = ""; }
    return `--- ${f.name} ---\n${t.slice(0, 40_000)}`;
  });
  const imgs = j.files.filter((f) => f.kind === "image").map((f) => `- ${join(DIR, `${j.id}-files`, f.file)} (${f.name})`);
  return [j.text ? `WHAT THE TESTER TYPED:\n${j.text}` : "", docs.length ? `DOCUMENTS:\n${docs.join("\n\n")}` : "", imgs.length ? `FLOWCHART IMAGES — open every one with Read and read every box, arrow and label:\n${imgs.join("\n")}` : ""].filter(Boolean).join("\n\n");
}

// ── 1. read (and read again with the answers) ──────────────────────────────────────────────────────────────────────
async function read(j: WorkflowJob): Promise<void> {
  j.status = "reading"; j.round += 1; save(j);
  say(j, j.round === 1 ? "Reading the workflows you gave." : `Reading them again with your ${j.doubts.filter((d) => d.answer).length} answers.`);
  const answered = j.doubts.filter((d) => d.answer).map((d) => `Q: ${d.question}\nA: ${d.answer}${d.how === "guess" ? " (the tester let my guess stand)" : ""}`).join("\n\n");
  const system = `You are a senior QA lead at Procol (a procurement platform: purchase requests, approvals, sourcing events / RFQs, awards, purchase orders, ASN, GRN, invoices, payments). A new client, ${j.companyName} (company ${j.companyId}), gave its business workflows. Understand them exactly, as a map a tester can test from.
- Read every input. For a flowchart image, Read the image and read every box, diamond (decision), arrow and label; a swimlane is a role.
- Check against the client's real set-up in Procol with db_select (read-only SQL on the client's database; tenant / company id ${j.companyId}): their document types (fx_datasources where tenant_id=${j.companyId}, statuses in fx_datasource_fields.field_type->'options'), approval workflows, users and roles. Put what you checked and found in "checked". Never change anything.
- "where" = the Procol screen or module the step happens on, in Procol's words.
- DOUBTS: ask ONLY what blocks testing it right and that the inputs and the set-up cannot answer (an unlabelled branch, a threshold with no number, who approves, what happens on reject, which document a step makes). Each: one short plain question (≤15 words), why it matters (≤12 words), 2-4 options a person would say, and your own best guess (one of the options). At most 5. Never ask again what was answered below.${answered ? "" : " If everything is clear, doubts = []."}
HOW YOU TALK while working: short plain sentences the tester watches live ("Reading the PR approval chart: 3 lanes…", "Checking GMMCO's approval workflows in Procol…"). Final answer: ONLY the JSON of the schema.`;
  const prev = j.map ? `\n\nYOUR MAP SO FAR:\n${JSON.stringify({ ...j.map, doubts: undefined }).slice(0, 30_000)}` : "";
  const prompt = `${inputsText(j)}${prev}${answered ? `\n\nTHE TESTER'S ANSWERS:\n${answered}` : ""}\n\nWrite the map of these workflows.`;
  const map: WorkflowMap = await claudeJson(j, prompt, system, MAP_SCHEMA, { db: true, maxTurns: 60 });
  j.map = map;
  const asked = new Set(j.doubts.map((d) => clean(d.question).toLowerCase()));
  const fresh = (map.doubts ?? []).filter((d) => clean(d.question) && !asked.has(clean(d.question).toLowerCase())).slice(0, 5)
    .map((d, i) => ({ id: `r${j.round}-${i + 1}`, question: clean(d.question), why: clean(d.why), options: (d.options ?? []).map(clean).filter(Boolean).slice(0, 4), guess: clean(d.guess), round: j.round }));
  j.doubts = [...j.doubts, ...fresh];
  say(j, `Map: ${map.flows.length} flow${map.flows.length === 1 ? "" : "s"}, ${map.flows.reduce((n, f) => n + f.steps.length, 0)} steps, ${map.roles.length} roles.${!fresh.length ? " Nothing unclear." : j.round < MAX_ROUNDS ? ` ${fresh.length} thing${fresh.length === 1 ? "" : "s"} I need to ask you.` : ` ${fresh.length} small doubt${fresh.length === 1 ? "" : "s"} left — I took my guess (listed under your answers) so as not to ask a fourth round.`}`);
  if (fresh.length && j.round < MAX_ROUNDS) { j.status = "asking"; save(j); return; }
  if (fresh.length) for (const d of j.doubts.filter((x) => !x.answer)) { d.answer = d.guess; d.how = "guess"; }
  await write(j);
}

// ── 2. an answer to one doubt; the last answer of a round reads the map again ──────────────────────────────────────
export function answerDoubt(id: string, doubtId: string, answer: string | null): { ok: boolean; why?: string } {
  const j = loadJob(id);
  if (!j) return { ok: false, why: "No such workflow." };
  const d = j.doubts.find((x) => x.id === doubtId);
  if (!d || d.answer) return { ok: false, why: "That question is already answered." };
  d.answer = clean(answer) || d.guess;
  d.how = clean(answer) ? "answered" : "guess";
  say(j, d.how === "answered" ? `You said: ${d.answer}` : `Taking my guess: ${d.guess}`);
  if (!j.doubts.some((x) => !x.answer)) void step(j.id, () => read(loadJob(j.id)!));
  return { ok: true };
}

// ── 3. write the cases into a sheet; 4. run it ─────────────────────────────────────────────────────────────────────
async function write(j: WorkflowJob): Promise<void> {
  j.status = "writing"; save(j);
  say(j, "Writing the test cases from the map.");
  const system = `You are Procol's senior manual QA writing test cases for ${j.companyName} (company ${j.companyId}) on Procol's UAT from the workflow map below. They are run step by step by an execution agent.
Cover: every flow end to end (happy path); every branch and condition (both sides, values at and just past each limit); every approval approved AND rejected (and sent back, if the map has it); every role seeing only what it should; a status after each step checked on screen. Dense, no padding; group cases in modules in the order a person meets them.
Rules: one action per step, Procol's own screen words, menus with ">"; expected results from the map and the tester's answers only; pre-conditions say exactly what must exist (a document in a given status, a user with a role); role + portal = who acts (Buyer / Vendor / Approver) and where (Buyer portal / Vendor portal); priority High for the main path, Medium for branches, Low for the rest; type Positive / Negative / Boundary.
HOW YOU TALK while working: short plain sentences. Final answer: ONLY the JSON of the schema.`;
  const answers = j.doubts.map((d) => `- ${d.question} → ${d.answer}${d.how === "guess" ? " (my guess, the tester did not change it)" : ""}`).join("\n");
  const out = await claudeJson(j, `THE MAP:\n${JSON.stringify({ ...j.map, doubts: undefined })}\n\nTHE TESTER'S ANSWERS:\n${answers || "(none needed)"}\n\nWrite the test cases.`, system, CASES_SCHEMA, { maxTurns: 20 });
  const sheet = `wf-${j.id.slice(3)}`;
  const prefix = (clean(j.companyName).match(/[A-Za-z]+/g) ?? ["WF"]).slice(0, 2).map((w) => w.slice(0, 3)).join("").toUpperCase() || "WF";
  const rows: any[] = [];
  for (const [mi, m] of (out.modules ?? []).entries()) for (const c of m.cases ?? []) {
    const steps = (Array.isArray(c.steps) ? c.steps : []).map((x: unknown) => clean(x).replace(/^\d+[.)]\s*/, "")).filter(Boolean);
    if (!clean(c.title) || steps.length < 1 || !clean(c.expected)) continue;
    rows.push({ id: `WF-${prefix}-${String(rows.length + 1).padStart(3, "0")}`, module: `${mi + 1}. ${clean(m.name).replace(/^\d+[.)]\s*/, "")}`, scenario: clean(c.scenario), title: clean(c.title), role: clean(c.role), portal: clean(c.portal),
      preconditions: clean(c.preconditions), configs: clean(c.configs) || "None", testData: clean(c.testData), steps, expected: clean(c.expected), priority: clean(c.priority) || "Medium", testType: clean(c.type), status: "", reference: `workflow ${j.id} (${j.title})` });
  }
  if (!rows.length) throw new Error("no test cases came back");
  addSheetCases(rows, sheet);
  renameSheet(sheet, `${j.companyName} — ${j.title} (workflows)`);
  j.sheet = sheet; j.cases = rows.length;
  say(j, `Wrote ${rows.length} test cases in ${(out.modules ?? []).length} modules, in the sheet "${j.companyName} — ${j.title} (workflows)".`);
  // 4. run the whole sheet, unattended (noRun: written only — for trying the reader without touching the client)
  if (j.noRun) { j.status = "done"; say(j, "Written only (not run, as asked). Start the run from Test sheets."); }
  else try {
    const c = startCampaign({ sheet, companyId: j.companyId });
    j.campaignId = c.id; j.status = "running";
    say(j, "Running them now, one after another. The Test sheets page shows it live; you get a summary when it ends.");
  } catch (e) {
    j.status = "done";
    say(j, `The cases are written; the run did not start (${(e as Error).message}). Start it from Test sheets.`);
  }
  save(j);
  notify(`spine · ${j.companyName} workflows`, `${rows.length} test cases written from "${j.title}"${j.campaignId ? " and running now" : ""}.`, { kind: "workflow", id: j.id });
}

/** run one stage in the background; a failure is said in plain words and kept on the job, with the stage it hit */
async function step(id: string, work: () => Promise<void>): Promise<void> {
  try { await work(); } catch (e) {
    const j = loadJob(id);
    if (!j) return;
    j.failedAt = j.status === "writing" ? "write" : "read";
    j.status = "failed"; j.error = (e as Error).message.slice(0, 300);
    say(j, `Stopped: ${j.error}. Press "Try again" to carry on from here.`);
  }
}

/** Start a job from what the tester gave: files ({name, data base64}) and typed words. */
export function startJob(input: { companyId: number; companyName?: string; title?: string; text?: string; files?: Array<{ name: string; data: string }>; noRun?: boolean }): WorkflowJob {
  const id = `wf-${Date.now().toString(36)}`;
  const dir = join(DIR, `${id}-files`);
  mkdirSync(dir, { recursive: true });
  const files = (input.files ?? []).slice(0, 20).map((f, i) => {
    const ext = extname(f.name || "").toLowerCase() || ".bin";
    const name = `${String(i + 1).padStart(2, "0")}${ext}`;
    writeFileSync(join(dir, name), Buffer.from(String(f.data).replace(/^data:[^,]+,/, ""), "base64"));
    return { name: clean(f.name) || name, file: name, kind: (IMAGE.test(ext) ? "image" : "doc") as "image" | "doc" };
  });
  const j: WorkflowJob = { id, companyId: input.companyId, companyName: clean(input.companyName) || `company ${input.companyId}`, title: clean(input.title) || "Workflows", createdAt: new Date().toISOString(),
    status: "reading", files, text: String(input.text ?? "").trim().slice(0, 20_000), round: 0, lines: [], doubts: [], ...(input.noRun ? { noRun: true } : {}) };
  save(j);
  void step(id, () => read(j));
  return j;
}

/** "Try again" after a failure: read again (or write again, when the map was done). */
export function retryJob(id: string): boolean {
  const j = loadJob(id);
  if (!j || j.status !== "failed") return false;
  const at = j.failedAt;
  j.error = undefined; j.failedAt = undefined;
  if (at !== "write") j.round = Math.max(0, j.round - 1); // the failed read does not count as a round
  save(j);
  void step(id, () => (at === "write" ? write(j) : read(j)));
  return true;
}

// a server restart ends whatever Claude call was in hand: say so, and let "Try again" pick it up from there
for (const f of existsSync(DIR) ? readdirSync(DIR).filter((x) => /^wf-[a-z0-9]+\.json$/.test(x)) : []) {
  const j = loadJob(f.slice(0, -5));
  if (!j || (j.status !== "reading" && j.status !== "writing")) continue;
  j.failedAt = j.status === "writing" ? "write" : "read";
  j.status = "failed"; j.error = "the server restarted while it was working";
  say(j, 'Stopped: the server restarted. Press "Try again" to carry on.');
}
