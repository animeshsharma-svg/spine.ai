import { agentControlState, agentInput, setAgentHold, type AgentInput } from "../claude/claudeCase.js";
import type { RouteHandler } from "./index.js";

/**
 * Take control of the AGENT's browser (claude/claudeCase.ts, 21 Dec 2026) — the old runner's is /api/live/control.
 *   GET  /api/agent/control          → { live: caseId | null, held }
 *   POST /api/agent/control { held } → take (true) or hand back (false)
 *   POST /api/agent/input { events } → click / wheel / key / type / nav, positions as fractions of the picture
 */
export const handle: RouteHandler = async (ctx) => {
  if (ctx.path === "/api/agent/control") {
    if (ctx.req.method === "GET") return ctx.json(agentControlState()), true;
    const b = await ctx.body();
    const r = setAgentHold(b?.held === true);
    return ctx.json(r, r.ok ? 200 : 409), true;
  }
  if (ctx.path === "/api/agent/input" && ctx.req.method === "POST") {
    const b = await ctx.body();
    const r = await agentInput(Array.isArray(b?.events) ? (b.events as AgentInput[]) : []);
    return ctx.json(r, r.ok ? 200 : 409), true;
  }
  return false;
};
