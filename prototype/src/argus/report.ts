/**
 * ARGUS — the report. One light page, like the other run reports (simpleReport):
 * how the runs are going, the issues that keep failing them, where each one stands
 * with Claude Code, and what was fixed and held.
 */
import type { ArgusEvent, ArgusIssue } from "./argus.js";
import { BUCKET_LABEL, repeats, type Bucket } from "./patterns.js";

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const ORDER: Bucket[] = ["platform", "unsure", "setup", "environment", "procol"];

export function argusReportHtml(
  issues: ArgusIssue[],
  runs: { total: number; failed: number; since14: number; failed14: number },
  events: ArgusEvent[],
): string {
  const rep = issues.filter((i) => repeats(i) && i.status !== "ignored" && i.bucket !== "stopped");
  const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
  const top = rep.filter((i) => i.bucket === "platform" || i.bucket === "unsure").slice(0, 12);
  const handed = issues.filter((i) => ["sent", "fix-ready", "verified", "came-back"].includes(i.status));
  const lost = rep.reduce((n, i) => n + i.minutesLost, 0);
  const counts = ORDER.map((b) => ({ b, n: rep.filter((i) => i.bucket === b).length }));
  const fixes = events.filter((e) => e.kind === "verified" || e.kind === "came-back").slice(0, 10);
  const row = (i: ArgusIssue) => `<tr>
      <td class="id">${esc(i.id)}</td>
      <td><b>${esc(i.title)}</b><div class="said">${esc(i.sample.slice(0, 220))}</div></td>
      <td><span class="b b-${i.bucket}">${esc(i.bucketLabel)}</span></td>
      <td class="n">${i.runs}<small>${i.recent ? ` · ${i.recent} recent` : ""}</small></td>
      <td class="n">${i.minutesLost ? `${i.minutesLost} min` : "—"}</td>
      <td>${esc(i.statusLabel)}</td>
    </tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Argus report</title>
<style>
  :root { --page:#f7f5ef; --card:#fff; --line:#e6e0d2; --ink:#1f1c17; --soft:#6e685b; --blue:#0e58ab; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--page); color:var(--ink); font:14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  main { max-width:1040px; margin:0 auto; padding:28px 16px 60px; }
  h1 { font-size:22px; margin:0 0 4px; } h2 { font-size:15px; margin:28px 0 10px; }
  .sub { color:var(--soft); margin:0 0 18px; }
  .tiles { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:10px; }
  .tile { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:12px 14px; }
  .tile b { display:block; font-size:22px; } .tile span { color:var(--soft); font-size:12.5px; }
  table { width:100%; border-collapse:collapse; background:var(--card); border:1px solid var(--line); border-radius:12px; overflow:hidden; }
  th, td { text-align:left; padding:9px 10px; border-top:1px solid var(--line); vertical-align:top; }
  th { background:#f1ede3; font-size:12px; color:var(--soft); border-top:0; }
  .id { font-family:ui-monospace, Menlo, monospace; font-size:12px; white-space:nowrap; }
  .n { white-space:nowrap; } .n small { color:var(--soft); }
  .said { color:var(--soft); font-size:12.5px; margin-top:2px; }
  .b { font-size:11.5px; padding:2px 8px; border-radius:99px; white-space:nowrap; background:#eee; }
  .b-platform { background:#e7f1fc; color:#0b4689; } .b-unsure { background:#ffedd5; color:#9a3412; }
  .b-procol { background:#fee2e2; color:#991b1b; } .b-setup { background:#ede9fe; color:#5b21b6; }
  .b-environment { background:#e0f2fe; color:#075985; }
  ul { margin:0; padding-left:18px; } .empty { color:var(--soft); }
  .wrap { overflow-x:auto; }
</style></head><body><main>
<h1>Argus report</h1>
<p class="sub">${esc(new Date().toISOString().slice(0, 10))} · what keeps failing the platform's runs, and what was done about it.</p>
<div class="tiles">
  <div class="tile"><b>${runs.total}</b><span>runs read</span></div>
  <div class="tile"><b>${pct(runs.total - runs.failed, runs.total)}%</b><span>passed, all time</span></div>
  <div class="tile"><b>${runs.since14 ? pct(runs.since14 - runs.failed14, runs.since14) + "%" : "—"}</b><span>passed, last 14 days (${runs.since14} runs)</span></div>
  <div class="tile"><b>${rep.length}</b><span>repeating issues</span></div>
  <div class="tile"><b>${Math.round(lost / 60)} h</b><span>run time lost to them</span></div>
</div>
<h2>Whose problem</h2>
<div class="tiles">${counts.map((c) => `<div class="tile"><b>${c.n}</b><span>${esc(BUCKET_LABEL[c.b])}</span></div>`).join("")}</div>
<h2>Top issues for the platform</h2>
<div class="wrap"><table><tr><th>Issue</th><th>What happens</th><th>Whose</th><th>Runs</th><th>Time lost</th><th>Status</th></tr>
${top.map(row).join("") || `<tr><td colspan="6" class="empty">Nothing repeating.</td></tr>`}</table></div>
<h2>With Claude Code</h2>
<div class="wrap"><table><tr><th>Issue</th><th>What happens</th><th>Whose</th><th>Runs</th><th>Time lost</th><th>Status</th></tr>
${handed.map(row).join("") || `<tr><td colspan="6" class="empty">Nothing sent yet.</td></tr>`}</table></div>
<h2>Fixes checked</h2>
${fixes.length ? `<ul>${fixes.map((e) => `<li>${esc(e.at.slice(0, 10))} — ${esc(e.text)}</li>`).join("")}</ul>` : `<p class="empty">No fix has been checked yet.</p>`}
</main></body></html>`;
}
