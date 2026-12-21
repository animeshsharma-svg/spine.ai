/**
 * THE INTERVIEW — what a tester finds out before testing, asked the way a careful colleague asks.
 *
 * After the document is read, the platform thinks about what it still needs to know (prompts/qa-method.md,
 * part "ask", plus the feature notes in prompts/knowledge/) and asks: a few questions at most, one thing each, with
 * choices a person would say and the one it would pick first. EVERY CHOICE CHANGES SOMETHING — the flows that are
 * tested, a rule the test cases are written from, how deep the cases go — so an answer is never just noted:
 *
 *   drops   the flows left out when this choice is made
 *   rule    what becomes true for the test cases ("Emails are written for a person to check")
 *   depth   quick | standard | deep
 *
 * A typed answer becomes a rule in the tester's own words; when one was typed, the platform thinks once more and
 * may ask up to two follow-up questions (followUp). A skipped question takes the suggested choice.
 * The questions live with the session's other questions (questions.ts, source "interview").
 */
import { chat } from "../ai/llm.js";
import { jsonOf } from "../agents/deriveCases.js";
import { askLater, isOpen, onAnswer, questionsOf, type SessionQuestion } from "./questions.js";
import { knowledgeFor, knowledgeText, method } from "./skill.js";
import { productBrief, rememberAnswer, warmKnowledge } from "../rag/productRag.js";
import { answerQuestion, bankMatch, bankQuestion, modulesOf, openQuestionsFor } from "../rag/productFacts.js";
import { updateSession, type Session } from "./store.js";
import { useProfile } from "./environment.js";
import type { Understanding } from "./understanding.js";

type Depth = "quick" | "standard" | "deep";
interface Effect { drops?: string[]; rule?: string; depth?: Depth; /** test on this saved place instead (an environment profile's id) */ place?: string }
interface Asked { text: string; why: string; options: Array<{ label: string; means: string } & Effect>; suggested: number }

const MAX = 5;
const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const cardOf = (s: Session) => s.understanding as unknown as (Understanding & { said?: string[] }) | undefined;

const SHAPE = `Answer with JSON only:
{"questions":[{"text":"one short question, one thing only","why":"one short sentence: what goes wrong in the testing if nobody answers",
  "options":[{"label":"what the person would say (2 to 6 words)","means":"what I will then do, in one short sentence","drops":["ids of the flows left out if this is chosen, else []"],"rule":"what is then true for the test cases, as one plain sentence, else \\"\\"","depth":"quick|standard|deep or \\"\\"","place":"only when the facts give a [place:…] id for a company and this choice means testing there: that id, else \\"\\""}],
  "suggested":0}]}
"suggested" is the position of the choice you would pick (0 = the first). Put that choice first.
Every question needs 2 to 4 choices, and at least one choice of every question must change something (drops, rule or depth).
Write like a colleague talking, in very simple words: the question at most 15 words, one thing only, the screen's own words, never a code word, a setting key or an id; "why" at most 15 words.
Keep it short: "means" and "rule" are at most 16 words each; leave "rule", "depth" and "place" out of a choice when they are empty.
If nothing is worth asking, answer {"questions":[]}.`;

function system(): string {
  return `You are a senior tester at Procol about to test a feature with a colleague's help. You have read the requirement. Before you start you ask your colleague only what you truly need.

${method("ask")}

${SHAPE}`;
}

/**
 * Where the feature is switched on: its company setting (the feature note names it) read for the company in hand and
 * for every saved place — the first thing a tester checks before testing a new feature. SELECT only.
 */
async function switches(s: Session, card: Understanding): Promise<string> {
  const notes = knowledgeFor(`${card.title} ${card.summary} ${card.features.map((f) => f.name).join(" ")}`).filter((k) => k.setting);
  if (!notes.length || s.env?.kind !== "uat") return "";
  const lines: string[] = [];
  const { currentValue } = await import("../checks/companySettings.js");
  const { listProfiles } = await import("./environment.js");
  const places = listProfiles().filter((p) => p.kind === "uat");
  for (const k of notes) {
    const on = async (companyId: number) => { const v = await currentValue(companyId, k.setting!).catch(() => null); return v ? v.value === true || v.value === "true" : null; };
    const here = await on(s.env.companyId);
    const elsewhere: string[] = [];
    for (const p of places) if (p.companyId !== s.env.companyId && (await on(p.companyId)) === true) elsewhere.push(`${p.companyName ?? p.label} [place:${p.id}]`);
    lines.push(`“${k.title}” is switched ${here === true ? "ON" : here === false ? "OFF" : "in an unknown state"} on ${s.env.companyName ?? "the company in hand"}.` +
      (here === true ? "" : elsewhere.length ? ` Of the other companies I can test on, it is ON at: ${elsewhere.join("; ")}.` : " It is not on at any other company I can test on; another company would have to be added first.") +
      (here === false ? " With it off the feature is not shown, so its flows cannot be tried here." : ""));
  }
  return `WHERE THE FEATURE IS SWITCHED ON (I looked it up; do not ask whether it is on, ask what to do about it if it is off):\n${lines.join("\n")}`;
}

/** the words spine looks up in its product knowledge for a requirement */
const lookUp = (card: Understanding) => `${card.title}. ${card.summary} ${card.features.map((f) => f.name).join(". ")} ${card.questions.map((q) => q.text).join(" ")}`;
/** What the platform already knows, as the prompt's facts. */
function facts(s: Session, card: Understanding): string {
  const env = s.env;
  const snap = env?.snapshot;
  const off = card.features.filter((f) => f.off).map((f) => f.name);
  const kn = knowledgeFor(`${card.title} ${card.summary} ${card.features.map((f) => f.name).join(" ")}`);
  return [
    `COMPANY IN HAND: ${env?.companyName ?? "not chosen"} on ${env?.kind === "uat" ? "Procol's UAT" : env?.url ?? "an unknown site"}.` +
      ` Test vendors I can quote as: ${snap?.vendors?.count ?? 0}. I act as the company's own test buyer; I have no second buyer, no approver, no inbox and no phone unless you tell me.` +
      (env?.companyId === 198678 ? " On this company I may switch settings for a test and put them back." : " On this company I do not switch settings.") +
      (off.length ? ` Switched off here (I already ask about these, do not ask again): ${off.join("; ")}.` : ""),
    `THE REQUIREMENT, AS I READ IT\nTitle: ${card.title}\n${card.summary}`,
    `People in it: ${card.roles.map((r) => r.name).join("; ") || "the buyer"}`,
    `Flows (id — name — who — where it starts):\n${card.flows.map((f) => `${f.id} — ${f.name} — ${f.role} — ${f.preconditions.join(" ") || "nothing said"}`).join("\n")}`,
    `Rules it states (${card.rules.length}):\n${card.rules.slice(0, 40).map((r) => `- ${r.text}`).join("\n")}`,
    card.questions.length ? `What the document leaves open (pick at most two that turn a pass into a fail, or none):\n${card.questions.filter((q) => !q.answer && !q.skipped).slice(0, 14).map((q) => `- ${q.text}`).join("\n")}` : "",
    card.outOfScope.length ? `Out of scope, by the document: ${card.outOfScope.join("; ")}` : "",
    kn.length ? `WHAT THE TEAM ALREADY KNOWS ABOUT THIS PART OF PROCOL\n${knowledgeText(kn)}` : "",
    // the product knowledge base (src/rag): the Notion knowledge base, the team's own sheets and chats, and what testers
    // answered before — what it says is NOT asked; a question is only for what neither the document nor this answers
    (() => { const k = productBrief(lookUp(card), { k: 8, maxChars: 420 }); return k ? `WHAT I ALREADY KNOW ABOUT THESE PARTS OF PROCOL (never ask what this answers — least of all a line "confirmed by the team"; you may say "I found that …" in a question's why; a line I only believe may be asked about when a pass or fail hangs on it):\n${k}` : ""; })(),
  ].filter(Boolean).join("\n\n");
}

function parse(raw: string, card: Understanding, max: number, places = new Set<string>()): Asked[] {
  const j = jsonOf(raw) as { questions?: unknown[] } | null;
  let list = (Array.isArray(j?.questions) ? j!.questions : []) as any[];
  // an answer cut short (or with a stray word after it) still holds whole questions: keep each complete one
  if (!list.length) {
    const start = raw.indexOf("[");
    let depth = 0, from = -1, inStr = false, esc = false;
    for (let i = start + 1; start >= 0 && i < raw.length; i++) {
      const ch = raw[i];
      if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true;
      else if (ch === "{") { if (depth === 0) from = i; depth++; }
      else if (ch === "}") { depth--; if (depth === 0 && from >= 0) { try { list.push(JSON.parse(raw.slice(from, i + 1))); } catch { /* not whole */ } from = -1; } }
    }
  }
  const ids = new Set(card.flows.map((f) => f.id));
  const out: Asked[] = [];
  for (const q of list) {
    const text = clean(q?.text);
    const options = (Array.isArray(q?.options) ? q.options : []).map((o: any) => ({
      label: clean(o?.label), means: clean(o?.means),
      drops: (Array.isArray(o?.drops) ? o.drops.map(String) : []).filter((x: string) => ids.has(x)),
      rule: clean(o?.rule), depth: (["quick", "standard", "deep"].includes(o?.depth) ? o.depth : undefined) as Depth | undefined,
      place: places.has(clean(o?.place).replace(/^\[?place:|\]$/g, "")) ? clean(o?.place).replace(/^\[?place:|\]$/g, "") : undefined,
    })).filter((o: { label: string }) => o.label).slice(0, 4);
    if (!text || text.length > 220 || options.length < 2) continue;
    // a choice that leaves every flow out is not a choice
    for (const o of options) if (o.drops.length >= card.flows.length) o.drops = [];
    if (!options.some((o: Effect) => o.drops?.length || o.rule || o.depth || o.place)) continue;
    if (out.some((x) => x.text.toLowerCase() === text.toLowerCase())) continue;
    out.push({ text: /\?$/.test(text) ? text : `${text}?`, why: clean(q?.why), options, suggested: Math.min(Math.max(Number(q?.suggested) || 0, 0), options.length - 1) });
    if (out.length >= max) break;
  }
  return out;
}

function ask(s: Session, list: Asked[], round: number): number {
  let n = 0;
  for (const q of list) {
    const effects: Record<string, Effect> = {};
    const options = q.options.map((o, i) => { const value = `o${i + 1}`; effects[value] = { ...(o.drops?.length ? { drops: o.drops } : {}), ...(o.rule ? { rule: o.rule } : {}), ...(o.depth ? { depth: o.depth } : {}), ...(o.place ? { place: o.place } : {}) }; return { value, label: o.label, means: o.means }; });
    askLater(s, { step: "requirement", source: "interview", kind: "one", text: q.text, why: q.why, options, suggested: `o${q.suggested + 1}`, ref: { effects: JSON.stringify(effects), round: String(round) } });
    n++;
  }
  return n;
}

/** Think about what to ask, and ask it. Returns how many questions were asked (0 when the model had none, or did not answer). */
export async function runInterview(s: Session): Promise<number> {
  const card = cardOf(s);
  if (!card?.flows?.length) return 0;
  const sw = await switches(s, card).catch(() => "");
  await warmKnowledge(lookUp(card)).catch(() => {});
  const { listProfiles } = await import("./environment.js");
  const places = new Set(listProfiles().map((p) => p.id));
  const raw = await chat([{ role: "system", content: system() }, { role: "user", content: `${facts(s, card)}${sw ? `\n\n${sw}` : ""}\n\nAsk your questions (at most ${MAX}).` }], { tier: "reason", temperature: 0.2, maxTokens: 6000 }).catch(() => "");
  // what the team already confirmed on "Product questions" is never asked again, whatever the model wrote
  const mine = parse(raw, card, MAX, places).filter((q) => !bankMatch(q.text)?.fact);
  return ask(s, mine, 1) + askProduct(s, card, mine.map((q) => q.text));
}

/** words of bidding and sourcing events: a bank question with them is off topic for an ask without them ("removed after the event is published", "grouped into lots" on a PO ask, 16 Dec) */
const BIDDING = /\b(bids?|bidding|bidders?|auctions?|floor price|ceiling price|rfq|rfp|rfi|quotes?|quotations?|l1|h1|negotiat\w*|counter[- ]?offers?|events?|lots?|price sheets?)\b/i;

/** how many product questions (knowledge/product-questions.md) one session may ask */
const PRODUCT_MAX = Number(process.env.SPINE_PRODUCT_ASK ?? 2);
/**
 * PRODUCT KNOWLEDGE ASKED AS THE TESTING MOVES ON: the unanswered questions of the product question bank that are
 * closest to this requirement that the document does not answer itself — two per session here, two more while the
 * cases are written (moduleWriter.ts) — in the same conversation. An answer becomes a product fact for
 * every later session (rag/productFacts.ts) and a rule of this one. No model is needed for these.
 */
export function askProduct(s: Session, card: Understanding, already: string[] = []): number {
  const text = `${card.title}. ${card.summary} ${card.features.map((f) => f.name).join(". ")} ${card.flows.map((f) => f.name).join(". ")} ${card.rules.slice(0, 30).map((r) => r.text).join(" ")}`;
  const seen = new Set(questionsOf(s).map((q) => q.ref?.bank).filter(Boolean));
  let n = 0;
  // what the document itself says is not asked: its rules, its summary and its own sentences answer those
  for (const b of openQuestionsFor(text, PRODUCT_MAX * 3, { answeredBy: [card.summary, ...card.rules.map((r) => r.text), ...card.flows.map((f) => f.name)], modules: modulesOf(text, 2) })) {
    if (n >= PRODUCT_MAX) break;
    if (b.type !== "yn" && b.type !== "one") continue;
    // on topic only (16 Dec: "Can the buyer set a lowest price a vendor may bid (floor price)?" was asked for "make a
    // Purchase Order with 2 line items" — the "line items" module matched, but a PO has no bids)
    if (BIDDING.test(b.text) && !BIDDING.test(text)) continue;
    if (seen.has(b.key) || already.some((a) => bankMatch(a)?.q.key === b.key)) continue;
    const labels = b.type === "yn" ? ["Yes", "No", "It depends on the company"] : b.options;
    const options = [...labels.map((label, i) => ({ value: `o${i + 1}`, label, means: "" })), { value: "unsure", label: "I am not sure", means: "I write a case that records what happens." }];
    const thinks = b.thinks ? labels.findIndex((l) => l.toLowerCase().startsWith(b.thinks!.toLowerCase().slice(0, 6))) : -1;
    const effects: Record<string, Effect> = {};
    labels.forEach((label, i) => { effects[`o${i + 1}`] = { rule: `${b.text.replace(/\?$/, "")}: ${label}` }; });
    askLater(s, {
      step: "requirement", source: "interview", kind: "one", text: b.text,
      why: `About “${b.moduleName}” in Procol — I keep your answer and never ask this again.${b.thinks && thinks < 0 ? ` I think: ${b.thinks}.` : ""}`,
      options, suggested: thinks >= 0 ? `o${thinks + 1}` : "unsure", ref: { effects: JSON.stringify(effects), round: "1", bank: b.key },
    });
    n++;
  }
  return n;
}

/** After a typed answer: think once more; up to two follow-up questions, or none. Only one such round per reading. */
export async function followUp(s: Session): Promise<number> {
  const card = cardOf(s);
  if (!card) return 0;
  const mine = questionsOf(s).filter((q) => q.source === "interview" && !q.closed);
  if (!mine.length || mine.some(isOpen) || mine.some((q) => q.ref?.round === "2")) return 0;
  const typed = mine.filter((q) => q.answer && !(q.options ?? []).some((o) => o.value === q.answer));
  if (!typed.length) return 0;
  await warmKnowledge(lookUp(card)).catch(() => {});
  const talk = mine.map((q) => `You asked: ${q.text}\nThey said: ${(q.options ?? []).find((o) => o.value === (q.skipped ? q.suggested : q.answer))?.label ?? q.answer}`).join("\n\n");
  const raw = await chat([
    { role: "system", content: system() },
    { role: "user", content: `${facts(s, card)}\n\nWHAT YOU ASKED AND WHAT THEY SAID\n${talk}\n\nSome answers were in their own words. If one of them opens something you must know before testing, ask it now: at most 2 questions, none if you have what you need. Do not repeat a question.` },
  ], { tier: "reason", temperature: 0.2, maxTokens: 2000 }).catch(() => "");
  return ask(s, parse(raw, card, 2), 2);
}

/** What an answer changes. */
onAnswer("interview", (s, q) => apply(s, q));

function apply(s: Session, q: SessionQuestion): string {
  let effects: Record<string, Effect> = {};
  try { effects = JSON.parse(q.ref?.effects ?? "{}"); } catch { /* none */ }
  const said = clean(q.answer);
  const picked = q.skipped ? q.suggested ?? "" : (q.options ?? []).find((o) => o.value === said || o.label.toLowerCase() === said.toLowerCase())?.value ?? "";
  const label = (q.options ?? []).find((o) => o.value === picked)?.label;
  const e: Effect = picked ? effects[picked] ?? {} : { rule: `${q.text.replace(/\?$/, "")}: ${said}` };
  const did: string[] = [];
  updateSession(s, (f) => {
    const c = cardOf(f);
    if (!c) return;
    if (e.drops?.length) {
      const out = c.flows.filter((fl) => e.drops!.includes(fl.id) && !fl.skip);
      for (const fl of out) fl.skip = true;
      if (out.length) did.push(`left out ${out.length === 1 ? `“${out[0].name}”` : `${out.length} flows`}`);
    }
    if (e.rule) {
      c.rules.push({ id: `R${c.rules.length + 1}`, text: e.rule, kind: "other", source: `the tester's answer to “${q.text.slice(0, 80)}”` });
      did.push("noted for the test cases");
    }
    c.said = [...(c.said ?? []), `${q.text} — ${label ?? said}${e.rule && label ? ` (${e.rule})` : ""}`];
    if (e.depth) { f.guide = { ...(f.guide ?? {}), depth: e.depth }; did.push(`${e.depth} depth`); }
  });
  // a question of the product question bank: the answer is a product fact from now on (the page "Product questions" shows it)
  if (q.ref?.bank && !q.skipped && said) {
    const b = bankQuestion(q.ref.bank);
    const fixed = label === "It depends on the company" ? "Depends on the company" : label;
    if (b && picked === "unsure") answerQuestion(b.key, [], { unsure: true, from: s.id });
    else if (b && fixed && b.options.includes(fixed)) answerQuestion(b.key, [fixed], { from: s.id });
    else if (b) answerQuestion(b.key, [], { note: said, from: s.id });
    return picked === "unsure" ? "Noted — I will record what the screen does." : "Got it. I keep this as a product fact and use it from now on.";
  }
  // a person's answer about the product is kept, so the next session that needs it looks it up instead of asking
  if (!q.skipped && said) rememberAnswer({ question: q.text, answer: label ? `${label}${e.rule ? ` — ${e.rule}` : ""}` : said, topic: cardOf(s)?.title, session: s.id });
  // "test it where it is switched on": the saved place becomes the company in hand (its last check is reused)
  if (e.place) { const moved = useProfile(s, e.place); if (moved?.env) did.push(`now testing on ${moved.env.companyName ?? "that company"}`); }
  const lead = q.skipped ? `I went with “${label ?? ""}”` : "Got it";
  return did.length ? `${lead}: ${did.join(", ")}.` : `${lead}.`;
}

/** The questions still open are closed with their suggested choice (the tester pressed Start without answering). */
export function settleInterview(s: Session, answer: (qid: string) => void): number {
  const open = questionsOf(s).filter((q) => q.source === "interview" && isOpen(q));
  for (const q of open) answer(q.qid);
  return open.length;
}
