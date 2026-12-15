/**
 * Export API automations for CI/CD (16 Dec 2026).
 *   POST /api/export/postman {ids?: string[], titles?: {id: title}}  → { collection, environment, exported, skipped, variables }
 * ids = the API cases picked on the regression page (none = every API case that is one plain request). The page saves
 * the collection and the environment as two files, ready for `newman run` in the developers' pipeline.
 */
import type { RouteHandler } from "./index.js";
import { buildPostmanExport } from "../checks/postmanExport.js";

export const handle: RouteHandler = async (ctx) => {
  if (ctx.path !== "/api/export/postman" || ctx.req.method !== "POST") return false;
  const body = await ctx.body();
  const ids = Array.isArray(body.ids) ? body.ids.map(String).filter((x: string) => /^[A-Za-z0-9][A-Za-z0-9_.·-]{1,60}$/.test(x)).slice(0, 20000) : null;
  const titles = body.titles && typeof body.titles === "object" ? body.titles : undefined;
  const out = buildPostmanExport(ids, { titles });
  return ctx.json(out), true;
};
