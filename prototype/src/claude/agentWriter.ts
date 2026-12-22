/**
 * THE AGENT WRITES HOME'S TEST CASES (16 Dec 2026) — in front of the module writer (session/moduleWriter.ts), same screen.
 *
 * One headless Claude Code session (the Claude plan sign-in, read-only tools) writes the cases from the PRD, the flows and
 * rules Home already found, with the team's prd-brain method + lessons, and the company's own facts (its test vendors,
 * its mandatory settings). While it works it says what it is doing in plain English ("» …" lines, shown on Home). Its
 * cases come back grouped by module and are saved and shown exactly like the module writer's rows. Returns null when it
 * cannot run or brings nothing back, so the caller falls back to the module writer.
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { addSheetCases } from "../checks/sheetCases.js";
import { claudeEnv, effortArgs } from "./account.js";
import type { Session } from "../session/store.js";

const PROTO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RCA = resolve(PROTO, "..");
const BRAIN = join(RCA, ".claude", "skills", "prd-brain");
const read = (p: string, max = 50_000) => { try { return readFileSync(p, "utf8").slice(0, max); } catch { return ""; } };
const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const TARGET: Record<string, number> = { quick: 20, standard: 40, deep: 60 };

const SCHEMA = {
  type: "object", required: ["modules"],
  properties: {
    openQuestions: { type: "array", items: { type: "string" } },
    modules: {
      type: "array",
      items: {
        type: "object", required: ["name", "cases"],
        properties: {
          name: { type: "string", description: "module name in flow order, e.g. '1. Create the PO'" },
          cases: {
            type: "array",
            items: {
              type: "object", required: ["title", "steps", "expected"],
              properties: {
                scenario: { type: "string" }, title: { type: "string" }, role: { type: "string" }, portal: { type: "string" },
                preconditions: { type: "string" }, configs: { type: "string" }, data: { type: "string" },
                steps: { type: "array", items: { type: "string" } }, expected: { type: "string" },
                priority: { type: "string", enum: ["High", "Medium", "Low"] }, type: { type: "string", enum: ["Positive", "Negative", "Edge", "Permission", "Regression"] },
                lane: { type: "string", enum: ["ui", "api", "both"] },
              },
            },
          },
        },
      },
    },
  },
};

export async function runAgentModuleGeneration(
  s: Session, card: any, prd: string, depth: string, emit: (e: any) => void, fix?: (row: any) => void, codeFrom = 0,
): Promise<{ total: number; modules: Array<{ name: string; code: string; count: number }>; asked: number; notes: string[] } | null> {
  const env: any = (s as any).env ?? {};
  const target = TARGET[depth] ?? 30;
  const company = env.companyName ?? (env.companyId ? `company ${env.companyId}` : "the company");
  const vendors: string[] = env.snapshot?.vendors?.names ?? [];
  const mandatory: string[] = (env.snapshot?.settings?.mandatory ?? []).map((m: any) => (typeof m === "string" ? m : m.name ?? m.key ?? "")).filter(Boolean);
  const system = `You are Procol's senior manual QA writing test cases for ${company} on Procol's UAT.
Method (the team's prd-brain method — follow it):
${read(join(BRAIN, "references", "method.md"))}
Lessons from earlier PRDs (each applies unless it names another module):
${read(join(BRAIN, "brain", "lessons.md"))}
This company: ${vendors.length ? `its vendors that can quote include ${vendors.slice(0, 5).join(", ")}` : "use the company's existing vendors"}; use its existing vendors and team users (no separate QA team).${mandatory.length ? ` It makes these mandatory: ${mandatory.slice(0, 12).join("; ")}.` : ""}
Rules for the output (the cases are run step by step by an execution agent, then shown to the tester):
- About ${target} cases, grouped in modules in the order a person meets them (set-up first). Dense, not padded.
- Expected results from the document only. Procol's own screen words ("line items", never "lines"); one action per step; menus with ">".
- Pre-conditions say exactly what must exist so it can be built. configs: settings by their Manage configurations name, or "None".
HOW YOU TALK while you work (the tester watches these lines live on screen): short plain-English sentences — "Reading the PRD: it is about …", "Planning 5 modules: …", "Writing the refusal cases for …", "Checking every rule has a case." No tool names or JSON in them.
Your final answer is ONLY the JSON object of the schema.`;
  const flows = (card.flows ?? []).map((f: any, i: number) => `${i + 1}. ${f.name}: ${(f.steps ?? []).join(" → ")}`).join("\n");
  const rules = (card.rules ?? []).map((r: any) => `- ${r.id ?? ""} ${r.text ?? ""}`).join("\n");
  // the tester's review of the last write of this feature (learn/caseFeedback.ts; generation.ts puts it on the card)
  const review = typeof card.reviewFeedback === "string" && card.reviewFeedback ? `\n\n${card.reviewFeedback}` : "";
  const prompt = `Write the test cases for "${card.title ?? "this requirement"}".\n\nFLOWS FOUND IN IT:\n${flows}\n\nRULES FOUND IN IT:\n${rules}${review}\n\nTHE DOCUMENT:\n${prd.slice(0, 100_000)}`;
  const args = ["-p", prompt, "--output-format", "stream-json", "--verbose", "--json-schema", JSON.stringify(SCHEMA), "--model", process.env.SPINE_AGENT_MODEL ?? "claude-opus-5-5", ...effortArgs("write"),
    "--max-turns", "20", "--permission-mode", "dontAsk", "--allowedTools", "Read", "Grep", "Glob", "--disallowedTools", "Bash", "Write", "Edit", "NotebookEdit", "WebFetch", "WebSearch",
    "--strict-mcp-config", "--append-system-prompt", system, "--add-dir", join(PROTO, "knowledge"), "--add-dir", BRAIN];
  const pe = claudeEnv(); // the Claude plan, the active account (claude/account.ts)
  emit({ type: "line", line: "» Reading the document and the flows to plan the test cases." });
  const last: any = await new Promise((res) => {
    const child = spawn("claude", args, { cwd: RCA, env: pe, stdio: ["ignore", "pipe", "pipe"] });
    let pending = "", result: any = null;
    const killer = setTimeout(() => { try { child.kill("SIGTERM"); } catch { /* gone */ } }, 20 * 60_000);
    child.stdout.on("data", (b) => {
      pending += b;
      let nl: number;
      while ((nl = pending.indexOf("\n")) >= 0) {
        const raw = pending.slice(0, nl); pending = pending.slice(nl + 1);
        let ev: any; try { ev = JSON.parse(raw); } catch { continue; }
        if (ev.type === "result") { result = ev; continue; }
        if (ev.type !== "assistant") continue;
        for (const blk of ev.message?.content ?? []) if (blk.type === "text" && blk.text?.trim() && !blk.text.trim().startsWith("{")) for (const t of blk.text.trim().split("\n").map((x: string) => x.trim()).filter(Boolean).slice(0, 2)) emit({ type: "line", line: `» ${t.slice(0, 240)}` });
      }
    });
    child.on("error", () => { clearTimeout(killer); res(null); });
    child.on("close", () => { clearTimeout(killer); res(result); });
  });
  const out = last?.structured_output ?? (() => { const m = String(last?.result ?? "").match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } })();
  const mods: any[] = Array.isArray(out?.modules) ? out.modules : [];
  if (!mods.some((m) => Array.isArray(m.cases) && m.cases.length)) { emit({ type: "line", line: "» The cases did not come back, so the built-in writer takes over." }); return null; }

  const sheet = `gen-${s.id}`;
  const prefix = (clean(card.title).match(/[A-Za-z]+/g) ?? ["CASE"]).slice(0, 4).map((w) => w[0]).join("").toUpperCase() || "CASE";
  const done: Array<{ name: string; code: string; count: number }> = [];
  let total = 0;
  const seen = new Set<string>();
  for (const [mi, m] of mods.entries()) {
    const name = clean(m.name) || `${mi + 1}. Module`;
    const code = String(codeFrom + mi + 1).padStart(2, "0");
    const cases = (Array.isArray(m.cases) ? m.cases : []);
    emit({ type: "section-start", kind: "module", basis: name, planned: cases.length, label: name.replace(/^\d+\.\s*/, ""), how: "" });
    const written: any[] = [];
    for (const c of cases) {
      const title = clean(c.title);
      const steps = (Array.isArray(c.steps) ? c.steps : String(c.steps ?? "").split(/\n/)).map((x: unknown) => clean(x).replace(/^\d+[.)]\s*/, "")).filter(Boolean);
      if (!title || steps.length < 2 || !clean(c.expected) || seen.has(title.toLowerCase())) continue;
      seen.add(title.toLowerCase());
      total++;
      const row: any = {
        id: `${prefix}-${code}-${String(written.length + 1).padStart(3, "0")}`, module: name, scenario: clean(c.scenario), title,
        role: clean(c.role) || "Buyer", portal: clean(c.portal) || "Buyer portal", preconditions: clean(c.preconditions) || "-",
        configs: clean(c.configs) || "None", testData: clean(c.data) || "-", steps, expected: clean(c.expected),
        priority: ["High", "Medium", "Low"].includes(c.priority) ? c.priority : "Medium", testType: clean(c.type) || "Positive",
        why: `Module “${name}”: ${title}`, source: `module: ${name}`, layer: c.lane === "api" ? "api" : "ui",
      };
      fix?.(row);
      written.push(row);
      emit({ type: "case", row });
    }
    if (written.length) addSheetCases(written.map((r) => ({ ...r, status: "", reference: `generated for session ${s.id}; ${r.source}` })) as any, sheet);
    done.push({ name, code, count: written.length });
    emit({ type: "section-done", kind: "module", count: written.length, existing: 0 });
  }
  return { total, modules: done, asked: 0, notes: Array.isArray(out?.openQuestions) ? out.openQuestions.map((q: unknown) => `Open question: ${clean(q)}`) : [] };
}
