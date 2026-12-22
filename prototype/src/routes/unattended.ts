import { setUnattended, unattendedState } from "../checks/unattended.js";
import type { RouteHandler } from "./index.js";

/**
 * THE "UNATTENDED RUNS" SWITCH — sidebar Settings (home.js initUnattended). See checks/unattended.ts.
 *   GET  /api/unattended          → { on, source }
 *   POST /api/unattended { on }   → for every wait that starts after this, no restart
 */
export const handle: RouteHandler = async (ctx) => {
  if (ctx.path !== "/api/unattended") return false;
  if (ctx.req.method === "GET") return ctx.json(unattendedState()), true;
  if (ctx.req.method !== "POST") return ctx.json({ error: "GET or POST" }, 405), true;
  const body = await ctx.body();
  if (typeof body?.on !== "boolean") return ctx.json({ error: "send { on: true | false }" }, 400), true;
  setUnattended(body.on);
  console.log(`[unattended] runs now ${body.on ? "never wait for a person (questions listed at the end)" : "wait for answers again"}`);
  return ctx.json(unattendedState()), true;
};
