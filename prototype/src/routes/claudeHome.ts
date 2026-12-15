/**
 * Claude on Home (16 Dec 2026): Claude writes the test cases from a PRD or a typed journey, live; the cases then run
 * with Claude through /api/headless/start (routes/headlessRuns.ts).
 *   POST /api/claude/write {text | file: {name, data base64}, company, companyName, account}  → { job }
 *   GET  /api/claude/write?job=                → the job: state, plain-English lines, cases when done
 *   POST /api/claude/write/stop {job}
 * From this computer only (it starts Claude Code on this Mac's sign-in).
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { RouteHandler } from "./index.js";
import { getWriteJob, startWriteJob, stopWriteJob } from "../claude/claudeWriter.js";
import { PRD_FILE, readPrdText } from "../checks/prdDocs.js";

const RCA = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const LOCAL = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const accountDir = (name: string): string | undefined => {
  try { return JSON.parse(readFileSync(join(RCA, "agents", "headless", "accounts.json"), "utf8")).accounts?.[name]?.configDir; } catch { return undefined; }
};

export const handle: RouteHandler = async (ctx) => {
  if (!ctx.path.startsWith("/api/claude/")) return false;
  if (ctx.path === "/api/claude/write" && ctx.req.method === "GET") {
    const j = getWriteJob(ctx.url.searchParams.get("job") ?? "");
    return ctx.json(j ?? { why: "no such job" }, j ? 200 : 404), true;
  }
  if (ctx.req.method !== "POST") return false;
  if (!LOCAL.has(ctx.req.socket.remoteAddress ?? "")) return ctx.json({ why: "only from this computer" }, 403), true;
  const body = await ctx.body();
  if (ctx.path === "/api/claude/write/stop") return ctx.json({ stopped: stopWriteJob(String(body.job ?? "")) }), true;
  if (ctx.path === "/api/claude/write") {
    let text = String(body.text ?? "").trim();
    let name = "Typed journey";
    if (body.file?.name && body.file?.data) {
      if (!PRD_FILE.test(String(body.file.name))) return ctx.json({ why: "a PRD file is .docx, .pdf, .md or .txt" }, 400), true;
      try { text = readPrdText(String(body.file.name), Buffer.from(String(body.file.data), "base64")).trim(); name = String(body.file.name); }
      catch (e) { return ctx.json({ why: `could not read the file: ${(e as Error).message}` }, 400), true; }
    }
    if (text.length < 20) return ctx.json({ why: "give a PRD file, or type a few sentences about the journey to test" }, 400), true;
    const account = typeof body.account === "string" ? body.account : "";
    const dir = account ? accountDir(account) : undefined;
    if (account && !dir) return ctx.json({ why: `no Claude account named "${account}"` }, 400), true;
    const job = startWriteJob({ text, name, company: Number(body.company) || 198678, companyName: String(body.companyName ?? ""), account, accountDir: dir, prefix: body.prefix });
    return ctx.json({ job: job.id }), true;
  }
  return false;
};
