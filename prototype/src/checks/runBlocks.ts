/**
 * WHY CASES DO NOT RUN — read as causes, not one by one.
 *
 * 24–25 Nov 2026, the regression sheet on Blue Star: 3,389 cases in 18 hours, and only 201 really ran. The rest
 * were marked "Not run" one at a time for three reasons that each applied to hundreds of cases at once:
 *   · the model that turns steps into actions had stopped answering (2,539 cases, ~1,700 with no saved steps);
 *   · the company may not be reconfigured by the agent (418 cases — most needed values it already had);
 *   · the test site dropped off the network for a while (118 cases).
 * A tester would have noticed after the third one, stopped, and asked. This file is that noticing:
 *   causeOf      one result's reason → the cause behind it
 *   groupBlocks  a run's results → one line per cause, with the count and what to do about it
 *   modelAnswers / appAnswers   is the cause still there? (asked before waiting, and before giving up)
 *
 * Nothing here decides a verdict. It only names causes in plain words, so a run can wait, put cases aside,
 * or ask ONE question instead of failing a thousand cases with the same sentence.
 */
import { chat, lastProviderUsed, llmMode, slingringOverBudget } from "../ai/llm.js";
import { openClientContext } from "../executor.js";

export type BlockCause =
  | "model" // the model that writes the steps did not answer
  | "network" // the test site could not be reached
  | "setting-here" // a setting needs switching, and this company is not one the agent may reconfigure
  | "setting-hidden" // only a Procol employee can change it
  | "setting-other" // the app would not save it / no such setting
  | "no-step" // the automation has no step for what the case does
  | "start-state" // the starting event could not be built
  | "second-person" // needs another person signed in
  | "for-a-person" // written for a person to check (an email, a colleague's screen)
  | "stopped"; // the run was stopped

export interface BlockGroup {
  cause: BlockCause;
  /** what happened, in the tester's words */
  title: string;
  /** what would let these cases run */
  fix: string;
  count: number;
  ids: string[];
  /** for the setting causes: which settings, and for how many cases */
  settings?: Array<{ key: string; cases: number }>;
}

const WORDS: Record<BlockCause, { title: string; fix: string }> = {
  model: { title: "The model that turns steps into actions was not answering", fix: "Run these again later. Nothing is wrong with the cases." },
  network: { title: "The test site could not be reached", fix: "Check the VPN, then run these again." },
  "setting-here": { title: "A setting needs switching, and settings may not be switched on this company", fix: "Allow the switch for one run (each setting is put back after its case), or run on a company already set up this way." },
  "setting-hidden": { title: "A setting only a Procol employee can change", fix: "Ask a Procol employee to switch it, or run on a company that already has it." },
  "setting-other": { title: "A setting could not be switched", fix: "Look at the setting named in the case: the app did not take it." },
  "no-step": { title: "The automation cannot do one of the steps yet", fix: "Run these by hand for now; each missing step is on the list of steps to build." },
  "start-state": { title: "The starting point could not be built", fix: "Run the case that sets it up first, or give the title of an event already in that state." },
  "second-person": { title: "Needs a second person signed in", fix: "Run these with a second test user, or by hand." },
  "for-a-person": { title: "Written for a person to check", fix: "Open the email or the other person's screen and look." },
  stopped: { title: "The run was stopped before these", fix: "Run them again." },
};

/** The model did not answer AT ALL — not "the model answered and named a gap" (that names the gap). */
const MODEL = /could not be turned into browser actions \(the model gave no usable plan\)|no valid API plan could be compiled from the words|API test could not be written from these steps|model (that turns steps into actions )?was not answering/i;
const NETWORK = /ENETUNREACH|EHOSTUNREACH|ENOTFOUND|ECONNRESET|ECONNREFUSED|EAI_AGAIN|getaddrinfo|No session could be opened|could not be reached|net::ERR_(INTERNET|NAME_NOT|CONNECTION|NETWORK)/i;

/** The cause behind a case that did not run (or could not be told). Null when the reason is the case's own. */
export function causeOf(status: string, why: string): BlockCause | null {
  if (status === "Pass" || status === "Fail" || status === "Partly checked") return null;
  const w = String(why ?? "");
  if (/run was stopped before this case/i.test(w)) return "stopped";
  if (/hidden setting|Procol-employee|\b1103\b/i.test(w)) return "setting-hidden";
  if (/is not one the agent may reconfigure/i.test(w)) return "setting-here";
  if (/setting could not be switched|setting cannot be switched|no company setting in Procol's settings catalogue|is not a company setting/i.test(w)) return NETWORK.test(w) ? "network" : "setting-other";
  if (MODEL.test(w)) return "model";
  if (NETWORK.test(w)) return "network";
  if (/^It starts from this:|^Set-up did not work\b|starting event (was )?not built|could not be built/i.test(w)) return "start-state";
  if (/second (buyer|user|person|session)|another (person|user) signed in|two people/i.test(w)) return "second-person";
  if (/for a person to check/i.test(w)) return "for-a-person";
  if (/automation has no step yet|no step yet for|^Blocked at step \d+ .*it was not done/i.test(w)) return "no-step";
  return null;
}

/** Only these two are about the moment, not about the case: a run waits for them instead of marking cases. */
export const isPassing = (c: BlockCause | null): c is "model" | "network" => c === "model" || c === "network";

/** A run's results → one line per cause, biggest first. Cases whose reason is their own are not listed. */
export function groupBlocks(cases: Array<{ id: string; status: string; why: string }>): BlockGroup[] {
  const by = new Map<BlockCause, BlockGroup>();
  const keys = new Map<BlockCause, Map<string, number>>();
  for (const c of cases) {
    const cause = causeOf(c.status, c.why);
    if (!cause) continue;
    const g = by.get(cause) ?? { cause, ...WORDS[cause], count: 0, ids: [] };
    g.count++;
    if (g.ids.length < 400) g.ids.push(c.id);
    by.set(cause, g);
    if (cause.startsWith("setting")) {
      const m = keys.get(cause) ?? new Map<string, number>();
      for (const k of new Set(String(c.why).match(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+){1,}\b/g) ?? [])) m.set(k, (m.get(k) ?? 0) + 1);
      keys.set(cause, m);
    }
  }
  for (const [cause, m] of keys) by.get(cause)!.settings = [...m].map(([key, n]) => ({ key, cases: n })).sort((a, b) => b.cases - a.cases).slice(0, 12);
  return [...by.values()].sort((a, b) => b.count - a.count);
}

export const blockWords = (cause: BlockCause) => WORDS[cause];

/**
 * Is the model answering? A tiny question, 25 s at most. "Yes" only when the main model answered: when the
 * gateway's budget is gone the small fallback still says OK to a one-line question and then fails every real
 * compile (that was the whole night of 24 Nov), so a fallback's answer counts as "no".
 */
export async function modelAnswers(): Promise<{ ok: boolean; why: string }> {
  if (slingringOverBudget()) return { ok: false, why: "the model's budget is used up for now" };
  try {
    const t = await chat([{ role: "user", content: "Reply with the single word OK." }], { tier: "fast", maxTokens: 8, temperature: 0, timeoutMs: 25_000 });
    if (!t.trim()) return { ok: false, why: slingringOverBudget() ? "the model's budget is used up for now" : "no model answered" };
    if (llmMode() === "slingring" && !/^slingring/.test(lastProviderUsed)) return { ok: false, why: slingringOverBudget() ? "the model's budget is used up for now" : "the main model did not answer" };
    return { ok: true, why: "" };
  } catch (e) {
    return { ok: false, why: /budget/i.test((e as Error).message) ? "the model's budget is used up for now" : "the model did not answer" };
  }
}

/** Can the test site be reached and signed in to for this company? */
export async function appAnswers(companyId: number): Promise<{ ok: boolean; why: string }> {
  try {
    const client = await openClientContext(companyId);
    await client.dispose().catch(() => {});
    return { ok: true, why: "" };
  } catch (e) {
    return { ok: false, why: (e as Error).message.split("\n")[0].slice(0, 140) };
  }
}

/** Wait until `up()` says yes, asking again after 1, 2, 4, 8… minutes, for at most `maxMin`. True when it came back. */
export async function waitFor(up: () => Promise<{ ok: boolean; why: string }>, maxMin: number, say: (l: string) => void, what: string, stopped: () => boolean, minuteMs = 60_000): Promise<boolean> {
  let waited = 0;
  for (let step = 1; waited < maxMin && !stopped(); step = Math.min(step * 2, 8)) {
    const mins = Math.min(step, maxMin - waited);
    say(`${what} Trying again in ${mins} minute${mins === 1 ? "" : "s"}.`);
    for (const until = Date.now() + mins * minuteMs; Date.now() < until && !stopped(); ) await new Promise((r) => setTimeout(r, Math.min(2000, minuteMs)));
    waited += mins;
    if (stopped()) return false;
    if ((await up()).ok) return true;
  }
  return false;
}
