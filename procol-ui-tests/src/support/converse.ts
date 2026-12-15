import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { takeTold } from "./liveControl.js";
import { pauseWatchdogs } from "./watchdog.js";

/**
 * A RUN YOU TALK TO (Aanya, 29 Oct: "if the user says something then it continues with the same step the user asks
 * it to do"). What the tester types in the session is turned into steps by the server (/api/live/say →
 * prototype/src/agents/converse.ts) and queued here as a patch, one JSON line each in .plans/<run>-patch.jsonl:
 *
 *   { n, op: "insert" | "replace" | "append", steps: [{ step, args }], said, reply }
 *
 *   insert   these steps run next, before the plan's own next step
 *   replace  these steps take the place of every step not run yet
 *   append   these steps run after the plan's last one
 *
 * The run applies them between steps, in this browser, on the screen it is on — never a restart. When its steps are
 * done, a run started from the session (UI_CONVERSE=1) keeps the browser open and waits for the next instruction.
 * It writes where it is (.plans/<run>-state.json) so the server can place what is said next.
 */

const PLANS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".plans");
const runFile = (suffix: string) => join(PLANS, `${String(process.env.QA_RUN_ID ?? "none").replace(/[^\w.-]+/g, "_")}-${suffix}`);

export type PlanPatch = { n: number; op: "insert" | "replace" | "append"; steps: Array<{ step: string; args?: Record<string, unknown> }>; said: string; reply?: string; before?: string; after?: string };

let patchOffset = 0;
/** Patches queued since the last look, oldest first. */
export function takePatches(): PlanPatch[] {
  const file = runFile("patch.jsonl");
  try {
    if (!existsSync(file)) return [];
    const size = statSync(file).size;
    if (size <= patchOffset) return [];
    const text = readFileSync(file, "utf8").slice(patchOffset);
    // only whole lines: a line still being written is read next time
    const upto = text.lastIndexOf("\n");
    if (upto < 0) return [];
    patchOffset += Buffer.byteLength(text.slice(0, upto + 1));
    return text
      .slice(0, upto)
      .split("\n")
      .map((l) => {
        try {
          return JSON.parse(l) as PlanPatch;
        } catch {
          return null;
        }
      })
      .filter((p): p is PlanPatch => !!p && Array.isArray(p.steps) && p.steps.length > 0);
  } catch {
    return [];
  }
}

/** Where the run is, for the server to place what the tester says next. */
export function writeRunState(state: {
  at: number;
  steps: Array<{ step: string; args?: unknown; status?: string; detail?: string }>;
  waiting: boolean;
  title?: string;
  projectId?: string;
  eventTitle?: string;
  url?: string;
}): void {
  try {
    writeFileSync(runFile("state.json"), JSON.stringify({ ...state, updatedAt: Date.now() }));
  } catch {
    /* the server then places the message at "next" */
  }
}

/** The run's plan as the session should now show it, from step `from` on. */
export function announcePlan(steps: Array<{ step: string; args?: unknown }>, from: number, said: string, op: string): void {
  console.log(`[plan-update] ${JSON.stringify({ from, op, said: said.slice(0, 200), steps: steps.map((s) => ({ step: s.step, args: s.args ?? {} })) })}`);
}

/** "done", "that's all", "close it": the tester is finished with this run. */
export const SAYS_DONE = /^\s*(done|finish(ed)?|that'?s (all|it)|all done|close( it| the (browser|run|session))?|end( it| the (run|session))?|stop|no(thing)?( more)?|we'?re done|bye)\s*[.!]*\s*$/i;

/**
 * After the last step: wait for the tester's next instruction with the browser where it is. Answers the patches to
 * run, or null when they are done (they said so, or `ms` passed with nothing said).
 */
export async function waitForInstruction(ms: number, onTick?: () => void): Promise<PlanPatch[] | null> {
  const until = Date.now() + ms;
  console.log(`[converse] ${JSON.stringify({ waiting: true, until })}`);
  pauseWatchdogs(true);
  try {
    return await waitLoop(until, ms, onTick);
  } finally {
    pauseWatchdogs(false);
  }
}

async function waitLoop(until: number, ms: number, onTick?: () => void): Promise<PlanPatch[] | null> {
  while (Date.now() < until) {
    if (takeTold((t) => SAYS_DONE.test(t)).length) {
      console.log(`[converse] ${JSON.stringify({ waiting: false, why: "you said you are done" })}`);
      return null;
    }
    const got = takePatches();
    if (got.length) {
      console.log(`[converse] ${JSON.stringify({ waiting: false, why: "continuing as you said" })}`);
      return got;
    }
    onTick?.();
    await new Promise((r) => setTimeout(r, 1_200));
  }
  console.log(`[converse] ${JSON.stringify({ waiting: false, why: `nothing was said for ${Math.round(ms / 60_000)} min` })}`);
  return null;
}
