import { answerDoubt, listJobs, loadJob, retryJob, startJob } from "../workflows/workflows.js";
import { exportWorkflow } from "../workflows/export.js";
import type { RouteHandler } from "./index.js";

/**
 * CLIENT WORKFLOWS (workflows/workflows.ts, page public/workflows.js at #/workflows).
 *   POST /api/workflows        { companyId, companyName?, title?, text?, files?: [{name, data(base64)}] } → { id }
 *   GET  /api/workflows        → { jobs }            GET /api/workflows?id=wf-… → the job (map, doubts, lines)
 *   POST /api/workflows/answer { id, doubt, answer | null (= take the guess) }
 *   POST /api/workflows/retry  { id }
 */
export const handle: RouteHandler = async (ctx) => {
  if (!ctx.path.startsWith("/api/workflows")) return false;
  const sp = ctx.url.searchParams;
  // GET /api/workflows/export?id=wf-…&format=html|xlsx|md → a file to share (workflows/export.ts)
  if (ctx.path === "/api/workflows/export" && ctx.req.method === "GET") {
    const j = loadJob(sp.get("id") ?? "");
    if (!j) return ctx.json({ error: "No such workflow." }, 404), true;
    const f = sp.get("format");
    const out = exportWorkflow(j, f === "xlsx" || f === "md" ? f : "html");
    ctx.res.writeHead(200, { "content-type": out.mime, "content-disposition": `attachment; filename="${out.name.replace(/"/g, "")}"`, "cache-control": "no-store" });
    ctx.res.end(out.body);
    return true;
  }
  if (ctx.path === "/api/workflows" && ctx.req.method === "GET") {
    const id = sp.get("id");
    if (!id) return ctx.json({ jobs: listJobs() }), true;
    const j = loadJob(id);
    return j ? ctx.json(j) : ctx.json({ error: "No such workflow." }, 404), true;
  }
  if (ctx.path === "/api/workflows" && ctx.req.method === "POST") {
    const b = await ctx.body();
    const companyId = Number(b?.companyId);
    if (!(companyId > 0)) return ctx.json({ error: "Pick the client (company) first." }, 400), true;
    if (!String(b?.text ?? "").trim() && !(Array.isArray(b?.files) && b.files.length)) return ctx.json({ error: "Add a flowchart, a document, or type the workflow." }, 400), true;
    const j = startJob({ companyId, companyName: b?.companyName, title: b?.title, text: b?.text, files: Array.isArray(b?.files) ? b.files : [], noRun: b?.noRun === true });
    return ctx.json({ id: j.id }), true;
  }
  if (ctx.path === "/api/workflows/answer" && ctx.req.method === "POST") {
    const b = await ctx.body();
    return ctx.json(answerDoubt(String(b?.id ?? ""), String(b?.doubt ?? ""), b?.answer == null ? null : String(b.answer))), true;
  }
  if (ctx.path === "/api/workflows/retry" && ctx.req.method === "POST") {
    const b = await ctx.body();
    return ctx.json({ ok: retryJob(String(b?.id ?? "")) }), true;
  }
  return false;
};
