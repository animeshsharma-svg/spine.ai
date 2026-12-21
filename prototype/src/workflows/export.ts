/**
 * EXPORT A WORKFLOW JOB (21 Dec 2026, Aanya: "give an export button … so i can share with dev to check").
 * What a developer needs to check the understanding: the map (flows step by step, branches, ends, roles), the
 * questions and the tester's answers (guesses marked), what was checked in the client's Procol set-up, and the test
 * cases written from it. Three shapes: a one-page document (html — opens anywhere, prints to PDF), Excel (one tab
 * each), Markdown (pastes into Jira / Slack / a PR).
 */
import * as XLSX from "xlsx";
import { sheetCases, type SheetCase } from "../checks/sheetCases.js";
import type { WorkflowJob } from "./workflows.js";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const flowName = (n: unknown) => clean(n).replace(/^\d+[.)]\s*/, "");
const fileBase = (j: WorkflowJob) => `${j.companyName} - ${j.title} - workflow`.replace(/[^\w .()-]+/g, "").replace(/\s+/g, " ").trim().slice(0, 90);

function casesOf(j: WorkflowJob): SheetCase[] { return j.sheet ? sheetCases(j.sheet) : []; }

export function exportWorkflow(j: WorkflowJob, format: "html" | "xlsx" | "md"): { body: Buffer | string; mime: string; name: string } {
  const m = j.map;
  const cases = casesOf(j);
  const answered = j.doubts.filter((d) => d.answer);
  if (format === "xlsx") {
    const wb = XLSX.utils.book_new();
    const flows = (m?.flows ?? []).flatMap((f, fi) => [
      ...(f.steps ?? []).map((s) => ({ Flow: `${fi + 1}. ${flowName(f.name)}`, Step: s.n, Who: s.who, Does: s.does, Where: s.where, Document: s.document ?? "", Condition: s.condition ?? "", Approval: s.approval ?? "", "Status after": s.statusAfter ?? "" })),
      ...(f.branches ?? []).map((b) => ({ Flow: `${fi + 1}. ${flowName(f.name)}`, Step: "branch", Who: "", Does: `At ${b.at}, when ${b.when} → ${b.goes}`, Where: "", Document: "", Condition: "", Approval: "", "Status after": "" })),
      { Flow: `${fi + 1}. ${flowName(f.name)}`, Step: "ends", Who: "", Does: f.ends, Where: "", Document: "", Condition: "", Approval: "", "Status after": "" },
    ]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ Field: "Client", Value: `${j.companyName} (${j.companyId})` }, { Field: "Workflow", Value: j.title }, { Field: "Summary", Value: m?.summary ?? "" },
      ...(m?.roles ?? []).map((r) => ({ Field: `Role: ${r.role}`, Value: r.who }))]), "Summary");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flows.length ? flows : [{ Flow: "(no map yet)" }]), "Flows");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(answered.length ? answered.map((d) => ({ Question: d.question, "Why it matters": d.why, Answer: d.answer, "Answered by": d.how === "guess" ? "platform's guess (not changed by the tester)" : "tester" })) : [{ Question: "(none asked)" }]), "Questions");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet((m?.checked ?? []).length ? m!.checked.map((c) => ({ "Checked in Procol": c.what, Found: c.found })) : [{ "Checked in Procol": "(nothing)" }]), "Checked in Procol");
    if (cases.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cases.map((c) => ({ "Test Case ID": c.id, Module: c.module, Scenario: c.scenario, Title: c.title, Role: c.role, Portal: c.portal, "Pre-conditions": c.preconditions, "Test Data": c.testData, "Test Steps": c.steps.map((s, i) => `${i + 1}. ${s}`).join("\n"), "Expected Result": c.expected, Priority: c.priority, Type: c.testType }))), "Test cases");
    return { body: XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer, mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name: `${fileBase(j)}.xlsx` };
  }
  if (format === "md") {
    const L: string[] = [`# ${j.title} — ${j.companyName} (${j.companyId})`, "", m?.summary ?? "(no map yet)", ""];
    if (m?.roles?.length) L.push("## Who does what", ...m.roles.map((r) => `- **${r.role}** — ${clean(r.who)}`), "");
    for (const [fi, f] of (m?.flows ?? []).entries()) {
      L.push(`## Flow ${fi + 1}. ${flowName(f.name)}`, `Starts when ${clean(f.trigger)}`, "");
      for (const s of f.steps ?? []) L.push(`${s.n}. **${s.who}** — ${clean(s.does)}  `, `   _${[s.where, s.document, s.condition && `if ${s.condition}`, s.approval && `approval: ${s.approval}`, s.statusAfter && `→ ${s.statusAfter}`].filter(Boolean).map(clean).join(" · ")}_`);
      if (f.branches?.length) L.push("", "**Branches**", ...f.branches.map((b) => `- At ${clean(b.at)}, when ${clean(b.when)} → ${clean(b.goes)}`));
      L.push("", `Ends: ${clean(f.ends)}`, "");
    }
    if (answered.length) L.push("## Questions and answers", ...answered.map((d) => `- ${d.question} → **${d.answer}**${d.how === "guess" ? " _(platform's guess)_" : ""}`), "");
    if (m?.checked?.length) L.push("## Checked in the client's Procol set-up", ...m.checked.map((c) => `- **${clean(c.what)}** — ${clean(c.found)}`), "");
    if (cases.length) {
      L.push(`## Test cases (${cases.length})`, "");
      for (const c of cases) L.push(`### ${c.id} — ${c.title}`, `${c.role} · ${c.portal} · ${c.priority}`, `Pre-conditions: ${clean(c.preconditions)}`, ...c.steps.map((s, i) => `${i + 1}. ${clean(s)}`), `Expected: ${clean(c.expected)}`, "");
    }
    return { body: L.join("\n"), mime: "text/markdown; charset=utf-8", name: `${fileBase(j)}.md` };
  }
  // html: one light page, readable by anyone, prints to PDF
  const flowHtml = (m?.flows ?? []).map((f, fi) => `
    <section class="flow"><h2><span class="n">${fi + 1}</span>${esc(flowName(f.name))}</h2><p class="muted">Starts when ${esc(f.trigger)}</p>
      <table><thead><tr><th>#</th><th>Who</th><th>Does</th><th>Where</th><th>Rule / approval</th><th>Status after</th></tr></thead><tbody>
      ${(f.steps ?? []).map((s) => `<tr><td>${esc(s.n)}</td><td><b>${esc(s.who)}</b></td><td>${esc(s.does)}${s.document ? `<div class="muted">${esc(s.document)}</div>` : ""}</td><td>${esc(s.where)}</td><td>${s.condition ? `<div>if ${esc(s.condition)}</div>` : ""}${s.approval ? `<div class="ap">approval: ${esc(s.approval)}</div>` : ""}</td><td>${s.statusAfter ? `<span class="st">${esc(s.statusAfter)}</span>` : ""}</td></tr>`).join("")}
      </tbody></table>
      ${f.branches?.length ? `<div class="br"><b>Branches</b><ul>${f.branches.map((b) => `<li>At ${esc(b.at)}, when ${esc(b.when)} → ${esc(b.goes)}</li>`).join("")}</ul></div>` : ""}
      <p class="muted">Ends: ${esc(f.ends)}</p></section>`).join("");
  const body = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(j.title)} — ${esc(j.companyName)}</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#1f1c17;background:#fff;max-width:1080px;margin:32px auto;padding:0 24px}
h1{font-size:24px;margin:0 0 4px}h2{font-size:17px;margin:28px 0 4px;display:flex;align-items:center;gap:10px}h3{font-size:14px;margin:18px 0 6px}
.muted{color:#6e685b}.n{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:8px;background:#e7f1fc;color:#0e58ab;font-size:12px}
.sum{padding:14px 16px;border:1px solid #e9e1cf;border-radius:10px;background:#fcf9f2}
.roles{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px}.roles div{padding:9px 11px;border:1px solid #e9e1cf;border-radius:9px;font-size:13px;color:#6e685b}.roles b{display:block;color:#1f1c17}
table{width:100%;border-collapse:collapse;margin-top:8px;font-size:13px}th,td{text-align:left;vertical-align:top;padding:7px 9px;border-bottom:1px solid #eee}th{font-size:11.5px;text-transform:uppercase;letter-spacing:.4px;color:#6e685b;background:#faf7f0}
.ap{color:#9a3412}.st{display:inline-block;padding:1px 8px;border-radius:999px;background:#d1fae5;color:#065f46;font-weight:600;font-size:12px}
.br{margin:10px 0;padding:10px 12px;border-radius:9px;background:#f2ebdc;font-size:13px}.br ul{margin:4px 0 0;padding-left:18px}
.guess{color:#6e685b;font-size:12px}.case{padding:10px 0;border-top:1px solid #eee}.case ol{margin:4px 0;padding-left:20px}
@media print{body{margin:0}.flow{break-inside:avoid-page}}
</style></head><body>
<h1>${esc(j.title)}</h1><p class="muted">${esc(j.companyName)} (${j.companyId}) · exported ${new Date().toISOString().slice(0, 10)} from spine.ai · ${(m?.flows ?? []).length} flows, ${(m?.flows ?? []).reduce((n, f) => n + (f.steps?.length ?? 0), 0)} steps${cases.length ? `, ${cases.length} test cases` : ""}</p>
<p class="sum">${esc(m?.summary ?? "No map yet.")}</p>
${m?.roles?.length ? `<h2>Who does what</h2><div class="roles">${m.roles.map((r) => `<div><b>${esc(r.role)}</b>${esc(r.who)}</div>`).join("")}</div>` : ""}
${flowHtml}
${answered.length ? `<h2>Questions and answers</h2><table><thead><tr><th>Question</th><th>Answer</th></tr></thead><tbody>${answered.map((d) => `<tr><td>${esc(d.question)}${d.why ? `<div class="muted">${esc(d.why)}</div>` : ""}</td><td><b>${esc(d.answer)}</b>${d.how === "guess" ? `<div class="guess">platform's guess — not changed by the tester</div>` : ""}</td></tr>`).join("")}</tbody></table>` : ""}
${m?.checked?.length ? `<h2>Checked in the client's Procol set-up</h2><table><tbody>${m.checked.map((c) => `<tr><td><b>${esc(c.what)}</b></td><td>${esc(c.found)}</td></tr>`).join("")}</tbody></table>` : ""}
${cases.length ? `<h2>Test cases (${cases.length})</h2>${cases.map((c) => `<div class="case"><b>${esc(c.id)}</b> — ${esc(c.title)} <span class="muted">· ${esc(c.role)} · ${esc(c.portal)} · ${esc(c.priority)}</span>${c.preconditions ? `<div class="muted">Before: ${esc(c.preconditions)}</div>` : ""}<ol>${c.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><div><b>Expected:</b> ${esc(c.expected)}</div></div>`).join("")}` : ""}
</body></html>`;
  return { body, mime: "text/html; charset=utf-8", name: `${fileBase(j)}.html` };
}
