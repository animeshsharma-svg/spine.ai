/**
 * PRODUCT QUESTIONS (public/questions.js, #/questions) — the team confirms what Procol does, one tap at a time.
 *
 *   GET  /api/product/questions                     the bank module by module, each question with its answer (if any)
 *   POST /api/product/questions/answer {key, answer:[…], note?, unsure?}   saved at once → a product fact
 *   POST /api/product/questions/confirm {module}    "spine is right" for every unanswered guess of a module
 *   POST /api/product/questions/clear {key}         take an answer back
 *   GET  /api/product/knows?q=                      what spine finds in its product knowledge for a question
 *   GET  /api/product/questions/sheet               the same questions as one sheet with dropdowns (scripts/product_questions_sheet.py)
 *   POST /api/product/questions/sheet {data}        the filled sheet (base64) → its answers saved like taps on the page
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as XLSX from "xlsx";
import type { RouteHandler } from "./index.js";
import { answerQuestion, bankProgress, clearAnswer, factAnswers, questionBank, YN } from "../rag/productFacts.js";
import { knowledgeStats, productSearch, warmKnowledge } from "../rag/productRag.js";

const view = () => {
  const ans = factAnswers();
  return {
    progress: bankProgress(),
    knowledge: knowledgeStats(),
    modules: questionBank().map((m) => ({
      code: m.code, name: m.name,
      questions: m.questions.map((q) => ({ key: q.key, n: q.n, type: q.type, text: q.text, options: q.options, thinks: q.thinks ?? null, answer: ans[q.key] ? { picked: ans[q.key].answer, unsure: !!ans[q.key].unsure, note: ans[q.key].note ?? "" } : null })),
    })),
  };
};
/** the option a guess stands for ("Depends on the template" → the "Depends on the company" chip, with the guess kept as a note) */
const guessOf = (q: { type: string; options: string[]; thinks?: string }): { answer: string[]; note?: string } | null => {
  if (!q.thinks) return null;
  if (q.type === "multi") { const a = q.thinks.split(";").map((x) => x.trim()).filter((x) => q.options.includes(x)); return a.length ? { answer: a } : null; }
  if (q.type === "text") return { answer: [q.thinks] };
  const exact = q.options.find((o) => o.toLowerCase() === q.thinks!.toLowerCase());
  if (exact) return { answer: [exact] };
  if (q.type === "yn" && /^(depends|only)/i.test(q.thinks)) return { answer: [YN[2]], note: q.thinks };
  return null;
};

const BUILDER = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts", "product_questions_sheet.py");

/** the questions as an xlsx with dropdowns, answers so far filled in */
export function questionsSheet(): Buffer {
  const dir = mkdtempSync(join(tmpdir(), "pq-"));
  try {
    writeFileSync(join(dir, "view.json"), JSON.stringify(view()));
    execFileSync("python3", [BUILDER, join(dir, "view.json"), join(dir, "out.xlsx")], { timeout: 60_000 });
    return readFileSync(join(dir, "out.xlsx"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** a filled sheet → answers. Only changed answers are saved; an empty cell never takes an answer back. */
export function readQuestionsSheet(buf: Buffer): { saved: number; same: number; skipped: number; unknown: number } {
  const wb = XLSX.read(buf, { type: "buffer" });
  const ws = wb.Sheets["Questions"] ?? wb.Sheets[wb.SheetNames.find((n) => /question/i.test(n)) ?? ""];
  if (!ws) throw new Error("This sheet has no tab called “Questions”. Use the sheet downloaded from this page.");
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });
  const head = (rows[0] ?? []).map((x) => String(x).trim().toLowerCase());
  const col = (n: string) => head.indexOf(n);
  const [cA, cN, cK] = [col("answer"), col("note"), col("key")];
  if (cA < 0 || cK < 0) throw new Error("I cannot find the Answer column or the hidden column. Use the sheet downloaded from this page.");
  const bank = new Map(questionBank().flatMap((m) => m.questions).map((q) => [q.key, q]));
  const single = new Map<string, { answer: string; note: string }>();
  const multi = new Map<string, { yes: string[]; any: boolean; note: string }>();
  let unknown = 0;
  for (const r of rows.slice(1)) {
    const key = String(r[cK] ?? "").trim();
    if (!key) continue;
    const ans = String(r[cA] ?? "").trim(), note = cN >= 0 ? String(r[cN] ?? "").trim() : "";
    const [qk, opt] = key.includes("#") ? [key.slice(0, key.indexOf("#")), key.slice(key.indexOf("#") + 1)] : [key, ""];
    const q = bank.get(qk);
    if (!q) { if (ans) unknown++; continue; }
    if (q.type === "multi") {
      const e = multi.get(qk) ?? { yes: [], any: false, note: "" };
      if (!opt) e.note = note;
      else if (/^(yes|y|✓|x|true)$/i.test(ans)) { e.yes.push(opt); e.any = true; }
      else if (/^(no|n|false)$/i.test(ans)) e.any = true;
      multi.set(qk, e);
    } else single.set(qk, { answer: ans, note });
  }
  const have = factAnswers();
  let saved = 0, same = 0, skipped = 0;
  const put = (key: string, answer: string[], note: string, unsure: boolean) => {
    const was = have[key];
    if (was && !!was.unsure === unsure && was.answer.join("|") === answer.join("|") && (was.note ?? "") === note) { same++; return; }
    if (answerQuestion(key, answer, { note: note || undefined, unsure, from: "the sheet Product questions" })) saved++; else unknown++;
  };
  for (const [key, v] of single) {
    const q = bank.get(key)!;
    if (!v.answer) { if (v.note && have[key]) put(key, have[key].answer, v.note, !!have[key].unsure); else skipped++; continue; }
    if (/^not sure$/i.test(v.answer)) { put(key, [], v.note, true); continue; }
    const choices = q.type === "yn" ? YN : q.options;
    const hit = q.type === "text" ? v.answer : choices.find((o) => o.toLowerCase() === v.answer.toLowerCase())
      ?? (q.type === "yn" ? ({ y: "Yes", n: "No", d: "Depends on the company", depends: "Depends on the company" } as Record<string, string>)[v.answer.toLowerCase()] : undefined);
    if (!hit) { skipped++; continue; }
    put(key, [hit], v.note, false);
  }
  for (const [key, v] of multi) {
    if (!v.any) { skipped++; continue; }
    const q = bank.get(key)!;
    put(key, v.yes.length ? q.options.filter((o) => v.yes.includes(o)) : ["None of these"], v.note, false);
  }
  return { saved, same, skipped, unknown };
}

export const handle: RouteHandler = async (ctx) => {
  if (!ctx.path.startsWith("/api/product/questions") && ctx.path !== "/api/product/knows") return false;
  const m = ctx.req.method ?? "GET";
  if (ctx.path === "/api/product/questions" && m === "GET") return ctx.json(view()), true;
  if (ctx.path === "/api/product/knows") {
    const q = (ctx.url.searchParams.get("q") ?? "").trim();
    if (q.length < 3) return ctx.json({ hits: [] }), true;
    await warmKnowledge(q).catch(() => {});
    const label = (h: { kind: string; shelf: string }) => h.kind === "confirmed-fact" ? "Confirmed by the team" : h.kind === "belief" ? "Spine thinks (not confirmed)" : h.shelf === "answer" ? "A tester answered" : h.kind === "message" ? "The app's own message"
      : h.shelf === "house" ? "The team's test cases" : h.shelf === "product" ? "Product knowledge" : "The team's notes";
    return ctx.json({ hits: productSearch(q, { k: 6, shelves: ["answer", "product", "house", "chat"] }).map((h) => ({ from: label(h), title: h.title.slice(0, 140), text: h.text.replace(/\s+/g, " ").slice(0, 420) })) }), true;
  }
  if (ctx.path === "/api/product/questions/sheet" && m === "GET") {
    const body = questionsSheet();
    ctx.res.writeHead(200, { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": 'attachment; filename="Spine_Product_Questions.xlsx"', "cache-control": "no-store" });
    ctx.res.end(body);
    return true;
  }
  if (m !== "POST") return ctx.json({ why: "Not found." }, 404), true;
  const b = await ctx.body();
  if (ctx.path === "/api/product/questions/answer") {
    const a = answerQuestion(String(b.key ?? ""), Array.isArray(b.answer) ? b.answer : [], { note: typeof b.note === "string" ? b.note : undefined, unsure: !!b.unsure, from: "the page Product questions" });
    if (!a) return ctx.json({ why: "I do not know this question." }, 404), true;
    return ctx.json({ ok: true, progress: bankProgress() }), true;
  }
  if (ctx.path === "/api/product/questions/confirm") {
    const mod = questionBank().find((x) => x.code === String(b.module ?? ""));
    if (!mod) return ctx.json({ why: "I do not know this module." }, 404), true;
    const ans = factAnswers();
    let n = 0;
    for (const q of mod.questions) { if (ans[q.key]) continue; const g = guessOf(q); if (g) { answerQuestion(q.key, g.answer, { note: g.note, from: "the page Product questions (spine's guess confirmed)" }); n++; } }
    return ctx.json({ ok: true, confirmed: n, ...view() }), true;
  }
  if (ctx.path === "/api/product/questions/sheet") {
    const buf = Buffer.from(String(b.data ?? ""), "base64");
    if (!buf.length) return ctx.json({ why: "The file is empty." }, 400), true;
    if (buf.length > 10 * 1024 * 1024) return ctx.json({ why: "The file is larger than 10 MB." }, 400), true;
    try { return ctx.json({ ok: true, ...readQuestionsSheet(buf), ...view() }), true; }
    catch (e) { return ctx.json({ why: (e as Error).message }, 400), true; }
  }
  if (ctx.path === "/api/product/questions/clear") { clearAnswer(String(b.key ?? "")); return ctx.json({ ok: true, progress: bankProgress() }), true; }
  return ctx.json({ why: "Not found." }, 404), true;
};
