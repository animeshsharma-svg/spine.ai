import { sheetCaseById, updateSheetCase } from "../checks/sheetCases.js";
import { restartLiveCase, sheetLive } from "../checks/sheetRunner.js";
import { addCorrection, corrections } from "../claude/stepCorrections.js";
import type { RouteHandler } from "./index.js";

/**
 * "Correct the steps" on the run screen (claude/stepCorrections.ts, 21 Dec 2026).
 *   POST /api/sheets/correct { sheet, caseId, steps: string[], note?, restart? } → { ok, restarted }
 *   GET  /api/sheets/corrections → the last corrections
 */
export const handle: RouteHandler = async (ctx) => {
  if (ctx.path === "/api/sheets/corrections" && ctx.req.method === "GET") return ctx.json({ corrections: corrections().slice(-50).reverse() }), true;
  if (ctx.path !== "/api/sheets/correct" || ctx.req.method !== "POST") return false;
  const b = await ctx.body();
  const sheet = String(b?.sheet ?? ""), caseId = String(b?.caseId ?? "");
  const steps = (Array.isArray(b?.steps) ? b.steps : []).map((x: unknown) => String(x).replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean).slice(0, 40);
  const note = String(b?.note ?? "").replace(/\s+/g, " ").trim().slice(0, 600);
  const c = sheetCaseById(caseId, sheet || undefined);
  if (!c) return ctx.json({ ok: false, error: "That case is not in the sheet any more." }, 404), true;
  if (!steps.length) return ctx.json({ ok: false, error: "Write at least one step." }, 400), true;
  addCorrection({ companyId: Number(b?.companyId) || sheetLive.companyId || 0, sheet: c.sheet, caseId: c.id, before: [...c.steps], after: steps, note, plan: sheetLive.caseId === c.id ? sheetLive.plan : undefined });
  updateSheetCase(c.sheet, c.id, { steps });
  if (sheetLive.caseId === c.id) sheetLive.written = steps;
  const restarted = b?.restart === true ? restartLiveCase(c.id) : false;
  return ctx.json({ ok: true, restarted }), true;
};
