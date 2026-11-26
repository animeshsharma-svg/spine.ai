/**
 * LEARNING FROM THE BUGS A RUN FINDS — "which action, and which other place?"
 *
 * Most bugs are not on the screen where the tester clicked: the click worked and something else went wrong
 * because of it. After a run, each new bug is read once by the model and, when it is of that kind, kept as a
 * side-effect row (session/skill.ts → data/learned/side-effects.json, this machine only). The next requirement
 * that does the same action gets a test case for that other place.
 *
 * The seed rows a person wrote are in prompts/side-effects.md; this only adds to them, never edits them.
 */
import { chat } from "../ai/llm.js";
import { learnSideEffect, sideEffects } from "./skill.js";

export interface BugToRead { title: string; whatHappened?: string; expected?: string; steps?: string[]; module?: string; caseId?: string }

const SYSTEM = `You read one bug found on Procol (a procurement product: Purchase Request → event (RFQ / auction) → bids → counter offer → award → approval → Purchase Order) and decide whether it is a SIDE EFFECT: the tester did one action, and a DIFFERENT place or feature ended up wrong because of it.

Answer with JSON only.
- Not a side effect (the wrong thing is on the very control the tester used, a server error with nothing else known, a missing validation on the field typed into, a wording or layout problem): {"side": false}
- A side effect: {"side": true, "when": "...", "check": "...", "should": "...", "words": "..."}
  when   — the action, one short sentence starting with who does it ("The buyer rejects a vendor's bid"), in the words on Procol's screens.
  check  — the OTHER place to open afterwards (a screen, tab, list, report, email), a few words.
  should — what must be true there, one or two short plain sentences. A rule, not the bug: "The other line items stay as they were."
  words  — 3 to 6 lower-case words or short phrases joined with | that would appear in a requirement about this action ("reject|price cap|auction").
Use simple words. No ids, no event numbers, no company names, no field names with underscores, no endpoints.`;

/** Read bugs (at most `max` model calls) and keep the side effects among them. Returns the rows kept. */
export async function learnFromBugs(bugs: BugToRead[], max = 4, say: (l: string) => void = () => {}): Promise<Array<{ when: string; check: string }>> {
  const kept: Array<{ when: string; check: string }> = [];
  for (const b of bugs.slice(0, max)) {
    const text = [`Bug: ${b.title}`, b.module ? `Part of Procol: ${b.module}` : "", b.steps?.length ? `Steps: ${b.steps.join(" → ").slice(0, 900)}` : "", b.whatHappened ? `What happened: ${b.whatHappened.slice(0, 700)}` : "", b.expected ? `Expected: ${b.expected.slice(0, 400)}` : ""].filter(Boolean).join("\n");
    try {
      const raw = await chat([{ role: "system", content: SYSTEM }, { role: "user", content: text }], { tier: "fast", temperature: 0, maxTokens: 400, timeoutMs: 40_000 });
      const j = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? "{}");
      if (!j.side || !j.when || !j.check || !j.should || !j.words) continue;
      // nothing that names a record or a client is kept
      if (/\b(RFX|RFQ|PO|IR|RA)-?\d{2,}|\b\d{5,}\b|_[a-z]+_|https?:|\/api\//i.test(`${j.when} ${j.check} ${j.should}`)) continue;
      const row = { when: String(j.when).trim(), check: String(j.check).trim(), should: String(j.should).trim(), words: String(j.words).toLowerCase().trim(), from: b.caseId ?? b.title.slice(0, 60) };
      if (learnSideEffect(row)) { kept.push({ when: row.when, check: row.check }); say(`Learned: when “${row.when}”, also check ${row.check}.`); }
    } catch { /* a bug the model could not read teaches nothing */ }
  }
  return kept;
}

export const sideEffectCount = () => ({ total: sideEffects().length, learned: sideEffects().filter((r) => r.learned).length });

/** The bugs of a finished run, read for side effects (at most `max`). Never throws: learning is extra. */
export async function learnFromRun(run: { cases: Array<{ id: string; module?: string; bug?: unknown; case?: { steps?: string[] } }> }, say: (l: string) => void = () => {}, max = 4): Promise<number> {
  try {
    const bugs = run.cases.filter((c) => c.bug).map((c) => { const b = c.bug as any; return { title: String(b.title ?? ""), whatHappened: String(b.whatHappened ?? ""), expected: String(b.expected ?? ""), steps: c.case?.steps, module: c.module, caseId: c.id }; }).filter((b) => b.title && !/server answered with an error|500/i.test(b.title));
    if (!bugs.length) return 0;
    return (await learnFromBugs(bugs, max, say)).length;
  } catch {
    return 0;
  }
}
