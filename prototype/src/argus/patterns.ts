/**
 * ARGUS — the pattern finder.
 *
 * 1. FINGERPRINT. A failure's words with everything that changes run to run taken
 *    out (numbers, ids, emails, the names inside quotes) — so "no event titled
 *    spine-ui-automation-8812" and "…-9034" are the same issue.
 * 2. BUCKET. Whose problem it is. Plain rules, no AI: the words a failure leaves
 *    already say most of it. What the rules can't place is "Needs your call", and
 *    the tester's answer wins over every rule from then on.
 *
 *      platform     spine.ai itself — goes to Claude Code
 *      procol       a real Procol bug — belongs on the bug sheet, not Claude Code
 *      setup        test setup or data (event config, vendor pick, PR choice)
 *      environment  VPN, sign-in codes, AI budget, rate limits, the network
 *      stopped      someone pressed Stop — not a failure
 *      unsure       the rules can't tell — Argus asks
 *
 * 3. GROUP. Same fingerprint = same issue: how many runs it cost, how many
 *    minutes, which clients, first and last seen.
 */
import type { Family, Outcome } from "./sources.js";
import { readDiagnoses } from "./diagnoses.js";

export type Bucket = "platform" | "procol" | "setup" | "environment" | "stopped" | "unsure";

export const BUCKET_LABEL: Record<Bucket, string> = {
  platform: "Platform problem",
  procol: "Procol bug",
  setup: "Test setup or data",
  environment: "Environment",
  stopped: "Stopped on purpose",
  unsure: "Needs your call",
};

/* ------------------------------------------------------------ fingerprint */

/** The words with run-to-run noise removed. Same issue → same string. */
export function normalise(reason: string): string {
  return (
    reason
      // camel-ish ids before lower-casing hides them: TmRYZFpaWg==, ZFhYY2RO
      .replace(/\b(?=[A-Za-z0-9]*[a-z][A-Za-z0-9]*[A-Z])[A-Za-z0-9]{6,}={0,2}/g, "<id>")
      .toLowerCase()
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<email>")
      .replace(/https?:\/\/\S+/g, "<url>")
      // Text inside quotes is a name, a title or a message. A Procol message ("Please add
      // Evaluator…") is the issue itself, so keep its first words; drop the rest.
      .replace(/[“"«]([^”"»]{1,200})[”"»]/g, (_m, inner: string) => `"${inner.replace(/\d+/g, "#").split(/\s+/).slice(0, 5).join(" ")}"`)
      // base64-ish ids (WGNna2dj, TmRYZFpaWg==) and hex ids
      .replace(/\b(?=[a-z0-9]*\d)[a-z0-9]{6,}={0,2}(?![a-z])/gi, "<id>")
      .replace(/\b[0-9a-f]{8,}\b/g, "<id>")
      .replace(/\d+(?:[.,]\d+)*/g, "#")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 90)
  );
}

/** FNV-1a → 5 base-36 characters. Stable across restarts and checkouts. */
export function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).toUpperCase().padStart(5, "0").slice(-5);
}

/** API journeys and checks are one family for grouping; the step tells them apart. */
const famGroup = (f: Family): string => (f === "api-check" ? "api" : f);

/** An undecided check's verdict, without the per-check detail after " — ". */
export function verdictHead(reason: string): string {
  return reason.replace(/^(Known bug [^:]+: )?Undecided: /, "").split(" — ")[0].trim();
}

/** Undecided checks share a cause across check ids ("rejected, but for a DIFFERENT reason" on 57
 *  checks is one problem with how the platform sets checks up), so they group by verdict, not id. */
export const CHECKS = "(checks)";
const isClusteredCheck = (o: Outcome) => o.family === "api-check" && o.failureClass === "inconclusive";

/** The step of an issue made by the triage: "(root cause: <key>)". */
export const DIAG_STEP = /^\(root cause: (.+)\)$/;
export function fingerprint(o: Outcome): string {
  // an agent-run case the triage diagnosed: the root cause is the issue, whatever words each case used (22 Dec)
  if (o.diag) return `sheet|diag|${o.diag.key}`;
  if (isClusteredCheck(o)) return `api|${CHECKS}|${normalise(verdictHead(o.reason ?? ""))}`;
  return `${famGroup(o.family)}|${o.step ?? ""}|${normalise(o.reason ?? "")}`;
}

/* ----------------------------------------------------------------- bucket */

interface Rule {
  bucket: Bucket;
  test: RegExp;
  why: string;
}

/** First match wins, so the order matters: "stopped" before everything, a crash before setup words. */
export const RULES: Rule[] = [
  { bucket: "stopped", test: /you asked me to stop|stopped by the tester|cancelled by (the )?(user|tester)|the run was stopped before this case/i, why: "someone pressed Stop" },
  {
    bucket: "environment",
    test: /\bvpn\b|econnrefused|etimedout|enotfound|getaddrinfo|socket hang up|net::err_|\b429\b|rate.?limit|over (the |its )?budget|budget (cap|limit)|quota|env-no-reply|could not sign in|sign-in failed|one-time code|\botp\b|no reply from|database is not reachable|connect timeout/i,
    why: "network, sign-in, VPN or AI-budget words",
  },
  {
    bucket: "procol",
    test: /oops! something broke down|procol crashed|server error 5\d\d|5xx is always a defect|internal server error|http 5\d\d|def-5xx|error page/i,
    why: "Procol answered with a crash or a 5xx",
  },
  {
    bucket: "setup",
    test: /please add evaluator|not eligible for approval|approval_applicable=false|no flow on it|qa test vendors|configs needed|setting could not be switched|already been placed by your team|appears only for a vendor|pick a pr|greyed out|not offering|not enabled for this (client|company)|you are not author|no (open )?pr (is |was )?(found|available)|no vendor (is |was )?invited/i,
    why: "the event, PR, vendor or account wasn't set up for this step",
  },
  {
    bucket: "platform",
    test: /did not finish within|stopped waiting|never wrote an ending|before any step ran|no step says why|ended without a result|no usable plan|has no step yet|no event titled|could not find|couldn't find|no step (for|to)|not in the catalog|failed to compile|compile (error|failed)|plan (failed|was empty)|typeerror|referenceerror|cannot read propert|is not a function|strict mode violation|timeout \d+ms exceeded|locator\.|waiting for (locator|selector)|left no (words|message)/i,
    why: "the platform lost its way, timed out or crashed itself",
  },
  {
    bucket: "unsure",
    test: /does not meet the check|for a different reason|the case expects|accepted input that should have been rejected|refused it/i,
    why: "Procol and the case disagree — either can be wrong",
  },
];

export function autoBucket(o: Pick<Outcome, "reason" | "failureClass" | "step" | "diag">): { bucket: Bucket; why: string } {
  if (o.diag) return { bucket: o.diag.bucket, why: "the triage read the agent's run" };
  const fc = o.failureClass;
  if (fc === "environment") return { bucket: "environment", why: "the run marked it an environment failure" };
  if (fc === "product-defect") return { bucket: "procol", why: "the run marked it a product defect" };
  if (fc === "known-bug") return { bucket: "procol", why: "already on a bug sheet as a known Procol bug" };
  if (fc === "inconclusive") return { bucket: "platform", why: "the check could not decide — it didn't exercise what it claims" };
  if (fc === "broken") return { bucket: "platform", why: "the step never finished" };
  const text = `${o.step ?? ""} ${o.reason ?? ""}`;
  for (const r of RULES) if (r.test.test(text)) return { bucket: r.bucket, why: r.why };
  return { bucket: "unsure", why: "no rule recognises these words" };
}

/* ------------------------------------------------------------------ group */

export interface Issue {
  /** ARG-XXXXX, from the fingerprint. */
  id: string;
  fp: string;
  family: string;
  step: string;
  /** One plain line. */
  title: string;
  /** The words of the latest run that hit it, as the run left them. */
  sample: string;
  bucket: Bucket;
  autoBucket: Bucket;
  why: string;
  runs: number;
  /** Runs in the last 14 days. */
  recent: number;
  minutesLost: number;
  firstSeen: string;
  lastSeen: string;
  clients: string[];
  /** Latest first, at most 12. */
  runIds: Array<{ runId: string; at: string; from: string; family: Family; client?: string }>;
  /** Ranking: recent runs weigh most. */
  score: number;
  /** For grouped undecided checks: which check ids. */
  checks?: string[];
  /** Regression issues: how many cases hit it, and which. */
  cases?: number;
  caseIds?: string[];
  /** Triage issues: the root-cause key, its kind, and what is needed (platform: what spine must be able to do). */
  diagKey?: string;
  kind?: string;
  need?: string;
}

export function stepLabel(step: string): string {
  const root = step.match(DIAG_STEP);
  if (root) return `Root cause: ${root[1].replace(/-/g, " ")}`;
  if (/^\(.*\)$/.test(step)) return step.slice(1, -1).replace(/^./, (c) => c.toUpperCase());
  if (step === CHECKS) return "API checks";
  if (/^[A-Z]+[-_][A-Z0-9-·]+$/.test(step)) return `Check ${step}`; // API-EG-012
  const s = step.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function titleFor(family: string, step: string, sample: string): string {
  const where = family === "browser" ? "Browser" : family === "po" ? "PO run" : family === "sheet" ? "Regression" : "API";
  if (family === "sheet" && step === "(not run)") {
    const said = sample.replace(/^[\s—–-]+/, "").split(/[.;]\s|\s—\s/)[0].trim();
    return `Regression cases not run: ${(said || "no reason given").slice(0, 90)}`;
  }
  if (step === "(never finished)") return `${where} runs start and never finish`;
  if (step === "(before any step)") return `${where} runs end before any step, with no reason`;
  if (step === CHECKS) return `API checks left undecided: ${verdictHead(sample).slice(0, 90)}`;
  const said = sample.replace(/^the app does not meet the check:\s*/i, "").split(/[.;—]\s/)[0].slice(0, 90);
  return `${where} · ${stepLabel(step)}: ${said}`;
}

const DAY = 86_400_000;

export function weightOf(at: string, now: number): number {
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return 0.2;
  const age = now - t;
  return age <= 14 * DAY ? 1 : age <= 45 * DAY ? 0.5 : 0.2;
}

/** Seen more than once: in two runs, or in two cases of one regression run. */
export const repeats = (i: Pick<Issue, "runs" | "cases">): boolean => i.runs > 1 || (i.cases ?? 0) > 1;

/** Group failed outcomes into issues. `clientName` turns a company id into a name when the run kept only the id. */
export function group(outcomes: Outcome[], opts: { now?: number; clientName?: (id: number) => string | undefined } = {}): Issue[] {
  const now = opts.now ?? Date.now();
  const by = new Map<string, { list: Outcome[] }>();
  for (const o of outcomes) {
    if (o.passed) continue;
    const fp = fingerprint(o);
    let g = by.get(fp);
    if (!g) by.set(fp, (g = { list: [] }));
    g.list.push(o);
  }
  const issues: Issue[] = [];
  for (const [fp, { list }] of by) {
    list.sort((a, b) => (b.at || "").localeCompare(a.at || ""));
    const latest = list[0];
    const { bucket, why } = autoBucket(latest);
    const clients = [
      ...new Set(list.map((o) => o.client || (o.companyId != null ? opts.clientName?.(o.companyId) || `client ${o.companyId}` : "")).filter(Boolean)),
    ];
    // Only a whole run that failed costs its minutes; a failed check inside a run doesn't.
    const minutesLost = Math.round(list.reduce((n, o) => n + (o.family === "api-check" ? 0 : (o.ms ?? 0)), 0) / 60_000);
    const score = list.reduce((n, o) => n + weightOf(o.at, now) * (1 + (o.family === "api-check" ? 0 : Math.min(o.ms ?? 0, 30 * 60_000) / (10 * 60_000))), 0);
    const clustered = isClusteredCheck(latest);
    // a root-cause issue keeps the title and need it was FIRST given (the store's), whatever the newest case said
    const dg = latest.diag ? { ...latest.diag, ...(readDiagnoses().issues[latest.diag.key] ?? {}) } : undefined;
    const step = dg ? `(root cause: ${dg.key})` : clustered ? CHECKS : (latest.step ?? "");
    const checks = clustered ? [...new Set(list.map((o) => o.step ?? ""))].filter(Boolean).sort() : undefined;
    issues.push({
      id: `ARG-${shortHash(fp)}`,
      fp,
      family: latest.family === "api-check" ? "api" : latest.family,
      step,
      title: dg ? dg.title : titleFor(latest.family, step, latest.reason ?? ""),
      diagKey: dg?.key, kind: dg?.kind, need: dg?.need,
      sample: latest.reason ?? "",
      bucket,
      autoBucket: bucket,
      why,
      // A regression run holds many cases: "runs" counts runs, "cases" counts the cases inside them.
      runs: clustered || latest.family === "sheet" ? new Set(list.map((o) => o.runId)).size : list.length,
      recent: latest.family === "sheet" ? new Set(list.filter((o) => now - Date.parse(o.at) <= 14 * DAY).map((o) => o.runId)).size : list.filter((o) => now - Date.parse(o.at) <= 14 * DAY).length,
      cases: latest.family === "sheet" ? list.length : undefined,
      caseIds: latest.family === "sheet" ? [...new Set(list.map((o) => (o.ask ?? "").split(" · ")[0]).filter(Boolean))].sort().slice(0, 30) : undefined,
      minutesLost,
      firstSeen: list[list.length - 1].at,
      lastSeen: latest.at,
      clients: clients.slice(0, 6),
      // One line per run: a grouped check issue hits the same run once per check.
      runIds: [...new Map(list.map((o) => [o.runId, o] as const)).values()]
        .slice(0, 12)
        .map((o) => ({ runId: o.runId, at: o.at, from: o.from, family: o.family, client: o.client || (o.companyId != null ? opts.clientName?.(o.companyId) || `client ${o.companyId}` : undefined) })),
      score: Math.round(score * 100) / 100,
      checks,
    });
  }
  return issues.sort((a, b) => b.score - a.score || b.runs - a.runs);
}
