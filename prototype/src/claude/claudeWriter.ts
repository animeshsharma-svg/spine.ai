/**
 * CLAUDE WRITES THE TEST CASES (16 Dec 2026) — Home's "Write test cases with Claude".
 *
 * One headless Claude Code session (claude -p, on the Claude plan — never an API key) reads the PRD (or a typed journey)
 * with the prd-brain method and lessons (.claude/skills/prd-brain: rules → scenarios → cases, prove don't confirm,
 * Procol's own screen words), narrates what it is doing in plain English while it works (shown live on Home), and
 * returns cases in the shape the agents run (id, title, module, role, portal, preconditions, configs, data, steps[],
 * expected, priority, type, lane, rules[]). Read-only tools only: it may read the method, the lessons and spine's
 * product knowledge, nothing else, and it never touches Procol.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PROTO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RCA = resolve(PROTO, "..");
const JOBS = join(PROTO, "data", "evidence", "claude-write");
const BRAIN = join(RCA, ".claude", "skills", "prd-brain");

export interface WriteJob {
  id: string; name: string; company: number; account: string; model: string;
  state: "reading" | "writing" | "done" | "failed" | "stopped";
  startedAt: string; updatedAt: string; lines: Array<{ t: string; note?: string; tool?: string }>;
  result?: { rules: Array<{ id: string; text: string }>; cases: any[]; openQuestions: string[] };
  error?: string; minutes?: number; turns?: number; sessionId?: string; pid?: number;
}

const jobs = new Map<string, WriteJob>();
const tick = () => new Date().toTimeString().slice(0, 8);

const CASES_SCHEMA = {
  type: "object",
  required: ["rules", "cases"],
  properties: {
    rules: { type: "array", items: { type: "object", required: ["id", "text"], properties: { id: { type: "string" }, text: { type: "string" } } } },
    openQuestions: { type: "array", items: { type: "string" } },
    cases: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "title", "preconditions", "steps", "expected"],
        properties: {
          id: { type: "string" }, module: { type: "string" }, scenario: { type: "string" }, title: { type: "string" },
          role: { type: "string" }, portal: { type: "string" }, preconditions: { type: "string" },
          configs: { type: "string", description: "settings that must be on/off, by their name on Manage configurations, or None" },
          data: { type: "string" }, steps: { type: "array", items: { type: "string" } }, expected: { type: "string" },
          priority: { type: "string", enum: ["High", "Medium", "Low"] },
          type: { type: "string" }, lane: { type: "string", enum: ["ui", "api", "both"] }, rules: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

function read(p: string, max = 60_000): string { try { return readFileSync(p, "utf8").slice(0, max); } catch { return ""; } }

export function getWriteJob(id: string): WriteJob | null {
  if (jobs.has(id)) return jobs.get(id)!;
  const f = join(JOBS, id.replace(/[^\w.-]/g, ""), "job.json");
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as WriteJob) : null;
}

export function startWriteJob(o: { text: string; name: string; company: number; companyName?: string; account?: string; accountDir?: string; model?: string; prefix?: string }): WriteJob {
  const id = `w-${Date.now().toString(36)}`;
  const dir = join(JOBS, id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "prd.md"), o.text);
  const job: WriteJob = { id, name: o.name, company: o.company, account: o.account || "default", model: o.model || "claude-opus-5-5", state: "reading", startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), lines: [{ t: tick(), note: "Starting Claude and handing it the document…" }] };
  jobs.set(id, job);
  const save = () => { job.updatedAt = new Date().toISOString(); try { writeFileSync(join(dir, "job.json"), JSON.stringify(job)); } catch { /* best effort */ } };
  save();

  const method = read(join(BRAIN, "references", "method.md"));
  const lessons = read(join(BRAIN, "brain", "lessons.md"));
  const prefix = (o.prefix || "CLD").replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 6) || "CLD";
  const system = `You are Procol's senior manual QA writing test cases from a PRD (or a short journey description) for the company ${o.companyName ?? o.company}.
Follow this method exactly (the team's prd-brain method):
${method}

Lessons learned from earlier PRDs — every one applies unless it names another module:
${lessons}

Rules for THIS output (the cases are run by an execution agent, step by step):
- Expected results come from the document only, never from code or guesses. Anything the document leaves open goes in openQuestions.
- Only Procol's own screen words ("line items", never "lines"; buttons and menus exactly as on screen, in quotes). One action per step; menus with ">".
- Pre-conditions say exactly what must exist (event type, line items with quantities, QA vendors Vendor A / Vendor B, quotes, award state) so it can be built.
- configs: the company settings that must be on/off, by their name on Manage configurations, or "None".
- lane: "api" when the expected result is a rule behind the screen (refusal and its message, permissions, quantities, statuses), "ui" when it is what the screen shows, "both" when a screen action is proven in the records.
- Case ids: ${prefix}-001, ${prefix}-002 … in order. At most 40 cases; dense, not padded.
HOW YOU TALK while you work (the tester watches these lines live): short plain-English sentences — "Reading the PRD: it is about …", "Found 9 rules; the riskiest is …", "Writing the refusal cases for …", "Checking every rule has a case." No tool names, no JSON in these sentences.
Your final answer is ONLY the JSON object of the schema.`;
  const prompt = `Write the test cases for this document ("${o.name}"):\n\n${o.text.slice(0, 120_000)}`;
  const args = ["-p", prompt, "--output-format", "stream-json", "--verbose", "--json-schema", JSON.stringify(CASES_SCHEMA), "--model", job.model, "--max-turns", "30",
    "--permission-mode", "dontAsk", "--allowedTools", "Read", "Grep", "Glob", "--disallowedTools", "Bash", "Write", "Edit", "NotebookEdit", "WebFetch", "WebSearch",
    "--strict-mcp-config", "--append-system-prompt", system, "--add-dir", join(PROTO, "knowledge"), "--add-dir", BRAIN];
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN; // the Claude plan, never API billing
  if (o.accountDir) env.CLAUDE_CONFIG_DIR = o.accountDir;
  const started = Date.now();
  const child = spawn("claude", args, { cwd: RCA, env, stdio: ["ignore", "pipe", "pipe"] });
  job.pid = child.pid;
  let pending = "", last: any = null, err = "";
  child.stdout.on("data", (d) => {
    pending += d;
    let nl: number;
    while ((nl = pending.indexOf("\n")) >= 0) {
      const line = pending.slice(0, nl); pending = pending.slice(nl + 1);
      let ev: any; try { ev = JSON.parse(line); } catch { continue; }
      if (ev.type === "result") { last = ev; continue; }
      if (ev.type !== "assistant") continue;
      for (const b of ev.message?.content ?? []) {
        if (b.type === "text" && b.text?.trim() && !b.text.trim().startsWith("{")) { job.lines.push({ t: tick(), note: b.text.trim().split("\n")[0].slice(0, 220) }); job.state = "writing"; }
        else if (b.type === "tool_use") { job.lines.push({ t: tick(), tool: b.name === "Read" ? `reading ${String(b.input?.file_path ?? "").split("/").slice(-2).join("/")}` : b.name === "Grep" ? `searching the product notes for “${String(b.input?.pattern ?? "").slice(0, 60)}”` : `looking through ${String(b.input?.pattern ?? "files")}` }); }
      }
      if (job.lines.length > 120) job.lines.splice(0, job.lines.length - 120);
      save();
    }
  });
  child.stderr.on("data", (d) => { err += d; });
  child.on("close", (code) => {
    job.minutes = Math.round((Date.now() - started) / 600) / 100;
    job.turns = last?.num_turns; job.sessionId = last?.session_id;
    const out = last?.structured_output ?? (() => { const m = String(last?.result ?? "").match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } })();
    if (job.state === "stopped") { save(); return; }
    if (out && Array.isArray(out.cases)) {
      job.result = { rules: out.rules ?? [], cases: out.cases, openQuestions: out.openQuestions ?? [] };
      job.state = "done";
      job.lines.push({ t: tick(), note: `Done: ${out.cases.length} test cases from ${(out.rules ?? []).length} rules${(out.openQuestions ?? []).length ? `, and ${(out.openQuestions ?? []).length} questions the document leaves open` : ""}.` });
      writeFileSync(join(dir, "spine-cases.json"), JSON.stringify({ prd: o.name, writtenBy: "Claude (prd-brain method)", date: new Date().toISOString().slice(0, 10), ...job.result }, null, 1));
    } else {
      job.state = "failed";
      const text = `${last?.result ?? ""} ${err}`;
      job.error = /limit|rate/i.test(text) ? "Claude's plan limit was reached — try again after it resets, or pick another account."
        : /authenticate|OAuth|log ?in/i.test(text) ? "Claude Code is not signed in on this computer — run `claude auth login` in a terminal, then try again."
        : `Claude did not return the cases (${String(last?.result ?? err ?? `exit ${code}`).slice(0, 200)}).`;
      job.lines.push({ t: tick(), note: job.error });
    }
    save();
  });
  return job;
}

export function stopWriteJob(id: string): boolean {
  const j = jobs.get(id);
  if (!j?.pid || (j.state !== "reading" && j.state !== "writing")) return false;
  try { process.kill(j.pid, "SIGTERM"); } catch { /* gone */ }
  j.state = "stopped"; j.lines.push({ t: tick(), note: "Stopped." });
  return true;
}
