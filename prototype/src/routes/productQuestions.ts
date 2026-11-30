/**
 * PRODUCT QUESTIONS (public/questions.js, #/questions) — the team confirms what Procol does, one tap at a time.
 *
 *   GET  /api/product/questions                     the bank module by module, each question with its answer (if any)
 *   POST /api/product/questions/answer {key, answer:[…], note?, unsure?}   saved at once → a product fact
 *   POST /api/product/questions/confirm {module}    "spine is right" for every unanswered guess of a module
 *   POST /api/product/questions/clear {key}         take an answer back
 *   GET  /api/product/knows?q=                      what spine finds in its product knowledge for a question
 */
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
  if (ctx.path === "/api/product/questions/clear") { clearAnswer(String(b.key ?? "")); return ctx.json({ ok: true, progress: bankProgress() }), true; }
  return ctx.json({ why: "Not found." }, 404), true;
};
