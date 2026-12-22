import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";

/**
 * ASKING THE TESTER, MID-RUN.
 *
 * A question goes out as one stdout line, "[ask] {json}", on the same pipe the
 * step log and the live frames already use (launch() in uiFlowRunner.ts turns
 * it into an "ask" event in the session chat). The answer comes back as a file
 * the server writes when the tester clicks an option or types a reply
 * (POST /api/explore/answer): .plans/<run>-answer-<n>.json. A file, not a
 * socket, so nothing has to stay connected while a person thinks; the browser
 * keeps streaming frames meanwhile.
 *
 * Every question offers its options AND lets the tester type anything else,
 * the way a chat assistant asks. An option has an id the explorer acts on
 * ("stop", "yes", "always"...) and a label the tester reads.
 */

export interface Option {
  id: string;
  label: string;
}

export interface Question {
  /** question: the explorer needs a choice · stuck: it cannot go on · confirm: before a step with effects · budget: many steps already */
  kind: "question" | "stuck" | "confirm" | "budget" | "done";
  question: string;
  options: Option[];
  /** a line under the question: what it is about to do, or why it stopped */
  detail?: string;
  /** a screenshot of the screen as it is asked (file under evidence/<run>/) */
  shot?: string;
}

export interface Answer {
  /** the option picked, or null when the tester typed their own reply */
  option: string | null;
  text: string;
}

let asked = 0;

/**
 * LOGIN DETAILS A TESTER TYPES ARE USED, NEVER SHOWN.
 *
 * Aanya, 21 Oct: when a run has no step for something it asks the tester for
 * the steps or a login. The run needs the real values to type them; every log
 * line, screenshot name, result and saved route gets them masked: a phone
 * keeps its last four digits ("…2199"), a code, password or email is "•••".
 */
const secrets = new Map<string, string>();
export function noteSecrets(text: string): void {
  const t = String(text ?? "");
  for (const m of t.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) secrets.set(m[0], "•••");
  for (const m of t.matchAll(/(?<![\d])\+?\d[\d -]{8,}\d(?![\d])/g)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= 10) secrets.set(m[0], `…${digits.slice(-4)}`);
  }
  for (const m of t.matchAll(/\b(?:otp|code|password|passcode|pin|pwd)\b\s*(?:is|:|=|-)?\s*([^\s,;]{4,})/gi)) secrets.set(m[1], "•••");
}
export function mask(text: string): string {
  let out = String(text ?? "");
  for (const [secret, shown] of [...secrets].sort((x, y) => y[0].length - x[0].length)) out = out.split(secret).join(shown);
  return out;
}

/**
 * Move the Playwright test's time limit by `ms` (negative gives time back). Outside a test (a script run) there is
 * no limit to move. The time a person takes to answer is theirs, not the run's: a plan has 12 minutes, and three
 * runs on 14 Dec spent them waiting on questions, hit the limit mid-question and ended with nothing saved
 * (Argus ARG-FT9LM, "browser runs end before any step").
 */
function shiftLimit(ms: number): void {
  try {
    const t = test.info();
    if (t.timeout > 0) t.setTimeout(Math.max(1, t.timeout + ms));
  } catch {
    /* not inside a Playwright test */
  }
}

/** Ask and wait. Null when there is nobody to ask (not started from the dashboard) or no answer came in time. */
export async function askTester(q: Question, timeoutMs = Number(process.env.UI_EXPLORE_ASK_MS) || 15 * 60_000): Promise<Answer | null> {
  const dir = process.env.UI_EXPLORE_DIR;
  const runId = process.env.QA_RUN_ID;
  if (!dir || !runId) return null;
  const n = ++asked;
  const file = join(dir, `${runId}-answer-${n}.json`);
  rmSync(file, { force: true });
  console.log(`[ask] ${JSON.stringify({ runId, n, ...q })}`);
  // the open question also as a file (16 Dec 2026): a campaign run shows no question card, so whoever watches the
  // run (and answers it with the answer file) can see that it is waiting and what for
  const asking = join(dir, `${runId}-asking-${n}.json`);
  try { writeFileSync(asking, JSON.stringify({ runId, n, at: Date.now(), until: Date.now() + timeoutMs, ...q })); } catch { /* only a signal */ }
  const until = Date.now() + timeoutMs;
  // The whole wait is added before it starts (the limit must not fire mid-question); what the person did not use
  // is given back once they answer, so the run gets exactly the time it waited.
  shiftLimit(timeoutMs);
  try {
    while (Date.now() < until) {
      if (existsSync(file)) {
        try {
          const a = JSON.parse(readFileSync(file, "utf8"));
          const text = String(a?.text ?? "").trim();
          const option = a?.option ? String(a.option) : null;
          if (text || option) {
            noteSecrets(text);
            console.log(`[ask-answered] ${JSON.stringify({ n, option, text: mask(text).slice(0, 300) })}`);
            return { option, text: text || q.options.find((o) => o.id === option)?.label || "" };
          }
        } catch {
          /* half-written: read it again next tick */
        }
      }
      await new Promise((r) => setTimeout(r, 700));
    }
    console.log(`[ask-answered] ${JSON.stringify({ n, option: null, text: "", timedOut: true })}`);
    return null;
  } finally {
    shiftLimit(-Math.max(0, until - Date.now()));
    rmSync(asking, { force: true });
  }
}

/** Options the model offered, as ids the tester's pick comes back with. */
export function offered(labels: string[] | undefined): Option[] {
  return (labels ?? []).filter(Boolean).slice(0, 4).map((label, i) => ({ id: `opt${i + 1}`, label }));
}

/**
 * A typed reply that means "stop", and only that. The whole reply must be the
 * stop: "Stop clicking New, the rows are there already" is an instruction,
 * and reading its first word as "stop the run" ended a live run that had
 * just been told how to carry on.
 */
export const SAYS_STOP =
  /^\s*(?:no[,.!]?\s*)?(?:(?:please\s+)?(?:stop|cancel|abort|quit|end)(?:\s+(?:it|here|now|the run|this|please|there))*|leave it|mark (?:it )?(?:as )?failed)[\s.!]*$/i;
