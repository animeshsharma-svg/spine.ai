/**
 * ARGUS — the platform's own watcher (src/argus/).
 *
 *   GET  /api/argus               the eye's state + everything the drawer shows
 *   GET  /api/argus/issue?id=     one issue with its runs
 *   POST /api/argus/decide        {id, bucket?, sameWords?, note?, status?, fix?} — the tester's call
 *   POST /api/argus/brief         {id} → writes docs/argus/inbox/<id>.md for Claude Code
 *   POST /api/argus/rescan        read every run record again now
 *   GET  /api/argus/report        the one-page report (light, shareable)
 */
import type { RouteHandler } from "./index.js";
import {
  decide,
  healTick,
  live,
  noticeOutsideWrites,
  questionsOf,
  recentEvents,
  scan,
  snapshot,
  startArgus,
  writeBrief,
  type ArgusIssue,
  type Status,
} from "../argus/argus.js";
import { BUCKET_LABEL, repeats, type Bucket } from "../argus/patterns.js";
import { argusReportHtml } from "../argus/report.js";

startArgus();

const BUCKETS = Object.keys(BUCKET_LABEL) as Bucket[];
const STATUSES: Status[] = ["open", "sent", "fix-ready", "verified", "came-back", "ignored"];

/** What a list row needs — no run list, so 300+ issues stay a small payload. */
const slim = (i: ArgusIssue) => ({
  id: i.id,
  title: i.title,
  sample: i.sample.slice(0, 260),
  family: i.family,
  step: i.step,
  cases: i.cases,
  caseIds: i.caseIds,
  bucket: i.bucket,
  bucketLabel: i.bucketLabel,
  placedBy: i.placedBy,
  status: i.status,
  statusLabel: i.statusLabel,
  runs: i.runs,
  recent: i.recent,
  minutesLost: i.minutesLost,
  lastSeen: i.lastSeen,
  clients: i.clients,
  note: i.note,
  brief: i.brief,
  fix: i.fix,
  since: i.since,
});

export const handle: RouteHandler = async (ctx) => {
  const p = ctx.path;
  if (!p.startsWith("/api/argus")) return false;
  noticeOutsideWrites();

  if (p === "/api/argus" && ctx.req.method === "GET") {
    const s = await snapshot();
    const now = live();
    const repeating = s.issues.filter((i) => repeats(i) && i.status !== "ignored" && i.bucket !== "stopped");
    const questions = questionsOf(s.issues);
    const handed = s.issues.filter((i) => i.status === "sent" || i.status === "fix-ready" || i.status === "came-back" || i.status === "verified");
    const platformOpen = repeating.filter((i) => i.bucket === "platform" && i.status === "open");
    const cameBack = s.issues.filter((i) => i.status === "came-back");
    const state = now.alert ? "red" : questions.length ? "blue" : platformOpen.length || cameBack.length ? "amber" : "green";
    const counts: Record<string, number> = {};
    for (const i of repeating) counts[i.bucket] = (counts[i.bucket] ?? 0) + 1;
    if (ctx.url.searchParams.get("lite") === "1") {
      // The eye polls this every 20 s: just enough to colour it.
      ctx.json({ at: s.at, state, badge: platformOpen.length + cameBack.length, questions: questions.length, live: now, runs: s.runs.total, issues: repeating.length });
      return true;
    }
    ctx.json({
      at: s.at,
      state,
      badge: platformOpen.length + cameBack.length,
      live: now,
      runs: s.runs,
      files: s.files,
      counts,
      questions: questions.map((q) => ({ ...slim(q), alike: q.alike })),
      unsureTotal: repeating.filter((i) => i.bucket === "unsure" && i.status === "open").length,
      repeating: repeating.map(slim),
      handed: handed.map(slim),
      events: recentEvents(40),
      buckets: BUCKET_LABEL,
    });
    return true;
  }

  if (p === "/api/argus/issue" && ctx.req.method === "GET") {
    const s = await snapshot();
    const i = s.issues.find((x) => x.id === ctx.url.searchParams.get("id"));
    if (!i) {
      ctx.json({ error: "no such issue" }, 404);
      return true;
    }
    ctx.json(i);
    return true;
  }

  if (p === "/api/argus/decide" && ctx.req.method === "POST") {
    const b = await ctx.body();
    const id = String(b.id ?? "");
    if (!/^ARG-[A-Z0-9]{5}$/.test(id)) {
      ctx.json({ error: "id must look like ARG-XXXXX" }, 400);
      return true;
    }
    if (b.bucket && !BUCKETS.includes(b.bucket)) {
      ctx.json({ error: `bucket must be one of ${BUCKETS.join(", ")}` }, 400);
      return true;
    }
    if (b.status && !STATUSES.includes(b.status)) {
      ctx.json({ error: `status must be one of ${STATUSES.join(", ")}` }, 400);
      return true;
    }
    const saved = decide(id, {
      bucket: b.bucket,
      sameWords: b.sameWords === true,
      note: typeof b.note === "string" ? b.note.slice(0, 2000) : undefined,
      status: b.status,
      fix: typeof b.fix === "string" ? b.fix.slice(0, 1000) : undefined,
    });
    ctx.json({ ok: true, decision: saved });
    return true;
  }

  if (p === "/api/argus/brief" && ctx.req.method === "POST") {
    const b = await ctx.body();
    try {
      const r = await writeBrief(String(b.id ?? ""));
      ctx.json({ ok: true, path: r.path });
    } catch (e) {
      ctx.json({ error: (e as Error).message }, 404);
    }
    return true;
  }

  // the healing loop by hand: diagnose the waiting agent-run cases now, then hand platform gaps over (22 Dec)
  if (p === "/api/argus/heal" && ctx.req.method === "POST") {
    const r = await healTick(true);
    ctx.json({ ok: true, ...r });
    return true;
  }
  if (p === "/api/argus/rescan" && ctx.req.method === "POST") {
    const s = await scan();
    ctx.json({ ok: true, at: s.at, files: s.files, issues: s.issues.length });
    return true;
  }

  if (p === "/api/argus/report" && ctx.req.method === "GET") {
    const s = await snapshot();
    ctx.res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    ctx.res.end(argusReportHtml(s.issues, s.runs, recentEvents(200)));
    return true;
  }
  return false;
};
