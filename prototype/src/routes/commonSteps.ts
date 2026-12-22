import { commonStepsFor, saveCommonSteps } from "../checks/commonSteps.js";
import type { RouteHandler } from "./index.js";

/**
 * A client's common steps (checks/commonSteps.ts, 22 Dec 2026).
 *   GET  /api/common-steps?c=47053        → { company, blocks: [{ code, title, body }], updatedAt } or { blocks: [] }
 *   POST /api/common-steps { c, text }    → saves the blocks in the text (same code = replaced)
 */
export const handle: RouteHandler = async (ctx) => {
  if (ctx.path !== "/api/common-steps") return false;
  if (ctx.req.method === "POST") {
    const b = await ctx.body();
    const company = Number(b?.c);
    if (!company || !String(b?.text ?? "").trim()) return ctx.json({ why: "Send c (the company) and text (the blocks)." }, 400), true;
    return ctx.json(saveCommonSteps(company, String(b.text))), true;
  }
  const company = Number(ctx.url.searchParams.get("c"));
  return ctx.json(commonStepsFor(company) ?? { company, blocks: [] }), true;
};
