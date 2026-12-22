/**
 * ARGUS — the engine. Watches the whole platform and keeps three things:
 *
 *   data/argus/decisions.json  what the TESTER decided, per issue (whose problem it is,
 *                              a note, where it stands with Claude Code). Kept apart
 *                              from the derived issues on purpose, like triageStore:
 *                              a re-scan recomputes every issue, a person's answer
 *                              must survive it.
 *   data/argus/events.jsonl    what Argus saw happen, newest last (runs ending, a run
 *                              going quiet, answers, briefs sent, fixes verified).
 *   docs/argus/inbox/ARG-*.md  briefs for Claude Code — written when the tester presses
 *                              "Send to Claude Code", and (22 Dec, the healing loop) by itself
 *                              for a PLATFORM gap the triage diagnosed in 2+ agent-run cases
 *                              (autoHandOff below; ARGUS_AUTO_SEND=off keeps the button only).
 *   data/argus/diagnoses.json  the triage's diagnoses (triage.ts / diagnoses.ts).
 *
 * Argus never edits code: it finds, groups, asks, hands over, and checks that a fix held.
 * The tester's own answer on an issue always wins over the triage and over every rule.
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { join, relative, resolve } from "node:path";
import { historyDirs, OWN_DATA, readAll, type Outcome } from "./sources.js";
import { BUCKET_LABEL, fingerprint, group, normalise, repeats, stepLabel, type Bucket, type Issue } from "./patterns.js";
import { slotState } from "../ui/browserSlot.js";
import { pendingTriage, triage } from "./triage.js";

const DIR = join(OWN_DATA, "argus");
const DECISIONS = join(DIR, "decisions.json");
const EVENTS = join(DIR, "events.jsonl");
const STATE = join(DIR, "state.json");
export const REPO = resolve(OWN_DATA, "..", "..");
export const INBOX = join(REPO, "docs", "argus", "inbox");

export type Status = "open" | "sent" | "fix-ready" | "verified" | "came-back" | "ignored";

export const STATUS_LABEL: Record<Status, string> = {
  open: "Open",
  sent: "With Claude Code",
  "fix-ready": "Fix ready — watching",
  verified: "Verified",
  "came-back": "Came back",
  ignored: "Ignored",
};

export interface Decision {
  bucket?: Bucket;
  note?: string;
  status?: Status;
  /** When the status last changed. A fix is judged by the runs after this. */
  statusAt?: string;
  /** What Claude Code said it changed. */
  fix?: string;
  brief?: string;
  answeredAt?: string;
}

interface Decisions {
  /** Per issue id. */
  issues: Record<string, Decision>;
  /** "Same answer for every issue with these words": normalised words → bucket. */
  words: Record<string, Bucket>;
}

export interface ArgusIssue extends Issue {
  status: Status;
  statusLabel: string;
  bucketLabel: string;
  /** Who placed it in its bucket: "you" or the rule's reason. */
  placedBy: string;
  note?: string;
  fix?: string;
  brief?: string;
  /** After a fix: runs that passed this step since, and runs that hit it again. */
  since?: { passed: number; again: number; at: string };
}

export interface ArgusEvent {
  at: string;
  kind: "run" | "quiet" | "long" | "answer" | "brief" | "fix-ready" | "verified" | "came-back" | "start" | "triage";
  text: string;
  issue?: string;
  runId?: string;
}

/* ---------------------------------------------------------------- storage */

function ensureDir() {
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true });
}

export function readDecisions(): Decisions {
  try {
    const d = JSON.parse(readFileSync(DECISIONS, "utf8"));
    return { issues: d.issues ?? {}, words: d.words ?? {} };
  } catch {
    return { issues: {}, words: {} };
  }
}

function writeDecisions(d: Decisions) {
  ensureDir();
  writeFileSync(DECISIONS, JSON.stringify(d, null, 2));
}

export function logEvent(e: Omit<ArgusEvent, "at"> & { at?: string }) {
  ensureDir();
  appendFileSync(EVENTS, JSON.stringify({ at: e.at ?? new Date().toISOString(), ...e }) + "\n");
}

export function recentEvents(n = 40): ArgusEvent[] {
  try {
    const lines = readFileSync(EVENTS, "utf8").trim().split("\n");
    return lines
      .slice(-n)
      .map((l) => {
        try {
          return JSON.parse(l) as ArgusEvent;
        } catch {
          return undefined;
        }
      })
      .filter((e): e is ArgusEvent => !!e)
      .reverse();
  } catch {
    return [];
  }
}

function readState(): { lastRunAt?: string } {
  try {
    return JSON.parse(readFileSync(STATE, "utf8"));
  } catch {
    return {};
  }
}

function writeState(s: { lastRunAt?: string }) {
  ensureDir();
  writeFileSync(STATE, JSON.stringify(s));
}

/* ------------------------------------------------------------------- scan */

interface Snapshot {
  at: string;
  outcomes: Outcome[];
  issues: ArgusIssue[];
  files: number;
  runs: { total: number; failed: number; since14: number; failed14: number; medianBrowserMs?: number };
}

let snap: Snapshot | undefined;
let scanning: Promise<Snapshot> | undefined;

const DAY = 86_400_000;

function clientNames(outcomes: Outcome[]): Map<number, string> {
  const m = new Map<number, string>();
  for (const o of outcomes) if (o.companyId != null && o.client && !/^\d+$/.test(o.client)) m.set(o.companyId, o.client);
  return m;
}

/**
 * Runs that got through the issue's step after `at`, and runs that hit the issue again.
 * A named step must appear among a later run's ok steps. A run-level issue ("ends before any
 * step", "never finished") has no step to pass: a later run of the same kind that ran at least
 * one step, and isn't this issue, counts.
 */
export function sinceFix(issue: Issue, at: string, outcomes: Outcome[]): { passed: number; again: number } {
  const t = Date.parse(at);
  let passed = 0;
  let again = 0;
  const fam = issue.family;
  // a root-cause issue (triage) has no one step: the fix held when the cases that hit it pass in a later run
  const steps = issue.diagKey ? (issue.caseIds ?? []) : (issue.checks ?? [issue.step]);
  const runLevel = !issue.diagKey && !issue.checks && /^\(.*\)$/.test(issue.step);
  for (const o of outcomes) {
    if (Date.parse(o.at) <= t) continue;
    const of = o.family === "api-check" ? "api" : o.family;
    if (of !== fam) continue;
    if (runLevel ? (o.okSteps?.length ?? 0) > 0 && fingerprint(o) !== issue.fp : steps.some((x) => o.okSteps?.includes(x))) passed++;
  }
  for (const r of issue.runIds) if (Date.parse(r.at) > t) again++;
  return { passed, again };
}

function decorate(issues: Issue[], outcomes: Outcome[], d: Decisions): ArgusIssue[] {
  return issues.map((i) => {
    const mine = d.issues[i.id] ?? {};
    const byWords = d.words[normalise(i.sample)];
    const bucket = mine.bucket ?? byWords ?? i.autoBucket;
    let status: Status = mine.status ?? "open";
    let since: ArgusIssue["since"];
    if ((status === "fix-ready" || status === "verified") && mine.statusAt) {
      const s = sinceFix(i, mine.statusAt, outcomes);
      since = { ...s, at: mine.statusAt };
      // The tester's "verified" stands unless the issue is seen again.
      if (s.again > 0) status = "came-back";
      else if (status === "fix-ready" && s.passed >= 3) status = "verified";
    }
    return {
      ...i,
      bucket,
      bucketLabel: BUCKET_LABEL[bucket],
      placedBy: mine.bucket ? "you" : byWords ? "you (same words)" : i.why,
      status,
      statusLabel: STATUS_LABEL[status],
      note: mine.note,
      fix: mine.fix,
      brief: mine.brief,
      since,
    };
  });
}

/** Turn automatic status moves (verified / came back) into events and saved decisions, once. */
function settleMoves(issues: ArgusIssue[], d: Decisions) {
  let changed = false;
  for (const i of issues) {
    const saved = d.issues[i.id]?.status;
    if (!saved || saved === i.status) continue;
    if (i.status === "came-back" || (i.status === "verified" && saved === "fix-ready")) {
      d.issues[i.id] = { ...d.issues[i.id], status: i.status, statusAt: new Date().toISOString() };
      changed = true;
      logEvent({
        kind: i.status,
        issue: i.id,
        text:
          i.status === "verified"
            ? `${i.id} verified — ${stepLabel(i.step)} passed in ${i.since?.passed ?? 3} runs since the fix.`
            : `${i.id} came back — seen again after the fix: ${i.title}`,
      });
    }
  }
  if (changed) writeDecisions(d);
}

export async function scan(): Promise<Snapshot> {
  if (scanning) return scanning;
  scanning = (async () => {
    const { outcomes, files } = await readAll();
    const names = clientNames(outcomes);
    const raw = group(outcomes, { clientName: (id) => names.get(id) });
    const d = readDecisions();
    const issues = decorate(raw, outcomes, d);
    settleMoves(issues, d);

    // Record every run that ended since the last scan (not the whole history on first start).
    const st = readState();
    const runs = outcomes.filter((o) => o.family !== "api-check");
    const newest = runs.reduce((m, o) => (o.at > m ? o.at : m), "");
    if (!st.lastRunAt) {
      logEvent({ kind: "start", text: `Argus read ${runs.length} past runs from ${files} records and found ${issues.filter(repeats).length} repeating issues.` });
    } else {
      const fresh = runs.filter((o) => o.at > st.lastRunAt!).sort((a, b) => a.at.localeCompare(b.at));
      const byFp = new Map(issues.map((i) => [i.fp, i] as const));
      for (const o of fresh.slice(-20)) {
        const hit = o.passed ? undefined : byFp.get(fingerprint(o));
        const what = o.family === "sheet" ? `Regression case ${(o.ask ?? "").split(" · ")[0]} (${o.runId})` : `${o.family === "browser" ? "Browser" : o.family === "po" ? "PO" : "API"} run ${o.runId}`;
        const seen = hit && repeats(hit) ? ` — ${hit.id}, seen ${hit.cases ? `${hit.cases} cases / ` : ""}${hit.runs} run${hit.runs === 1 ? "" : "s"}` : "";
        logEvent({
          at: o.at,
          kind: "run",
          runId: o.runId,
          issue: hit?.id,
          text: o.passed ? `${what} passed.` : `${what} failed at ${stepLabel(o.step ?? "?")}${seen}.`,
        });
      }
    }
    if (newest && newest !== st.lastRunAt) writeState({ lastRunAt: newest });

    const now = Date.now();
    const browserOk = runs.filter((o) => o.family === "browser" && o.passed && o.ms).map((o) => o.ms!).sort((a, b) => a - b);
    snap = {
      at: new Date().toISOString(),
      outcomes,
      issues,
      files,
      runs: {
        total: runs.length,
        failed: runs.filter((o) => !o.passed).length,
        since14: runs.filter((o) => now - Date.parse(o.at) <= 14 * DAY).length,
        failed14: runs.filter((o) => !o.passed && now - Date.parse(o.at) <= 14 * DAY).length,
        medianBrowserMs: browserOk.length ? browserOk[Math.floor(browserOk.length / 2)] : undefined,
      },
    };
    return snap;
  })().finally(() => {
    scanning = undefined;
  });
  return scanning;
}

export async function snapshot(maxAgeMs = 60_000): Promise<Snapshot> {
  if (snap && Date.now() - Date.parse(snap.at) < maxAgeMs) return snap;
  return scan();
}

/* ------------------------------------------------------------------- live */

/** What's happening right now: the browser run holding the slot, and whether it has gone quiet. */
interface Live {
  running?: { label: string; since: number; progress?: string; quietFor: number; minutes: number };
  waiting: string[];
  /** Regression / test-sheet runs going right now, on this server or the main checkout's. */
  sheets?: SheetLive[];
  alert?: "quiet" | "long";
  alertText?: string;
}
interface SheetLive {
  id: string;
  sheet: string;
  from: string;
  done: number;
  total: number;
  counts: Record<string, number>;
  last?: { id: string; status: string; why: string };
  minutes: number;
  quietFor: number;
  quietAfter: number;
}

/** A case that takes longer than this without the run's record changing = the run looks stuck. */
const SHEET_QUIET_MIN_MS = 12 * 60_000;
/** A record still "running" but untouched for this long belongs to a server that went away. */
const SHEET_GONE_MS = 3 * 3_600_000;
let sheetCache: { at: number; list: Array<{ file: string; from: string }> } | undefined;

/** Regression runs whose record says "running" and was written recently. Reads only the newest few files per folder. */
function liveSheets(): SheetLive[] {
  const now = Date.now();
  if (!sheetCache || now - sheetCache.at > 60_000) {
    const list: Array<{ file: string; from: string }> = [];
    for (const { dir, from } of historyDirs()) {
      const folder = join(dir, "sheet-runs");
      if (!existsSync(folder)) continue;
      try {
        const names = readdirSync(folder).filter((n) => n.endsWith(".json"));
        const recent = names.map((n) => ({ f: join(folder, n), t: statSync(join(folder, n)).mtimeMs })).filter((x) => now - x.t < SHEET_GONE_MS);
        for (const x of recent) list.push({ file: x.f, from });
      } catch {
        /* folder went away */
      }
    }
    sheetCache = { at: now, list };
  }
  // Typical case time, from finished cases Argus has read: a slow case is not a stuck one.
  const caseMs = (snap?.outcomes ?? []).filter((o) => o.family === "sheet" && o.ms && o.ms > 5000).map((o) => o.ms!).sort((a, b) => a - b);
  const median = caseMs.length ? caseMs[Math.floor(caseMs.length / 2)] : 4 * 60_000;
  const quietAfter = Math.max(SHEET_QUIET_MIN_MS, 3 * median);
  const out: SheetLive[] = [];
  for (const { file, from } of sheetCache.list) {
    try {
      const st = statSync(file);
      if (now - st.mtimeMs > SHEET_GONE_MS) continue;
      const r = JSON.parse(readFileSync(file, "utf8"));
      if (r.status !== "running" || r.endedAt) continue;
      const cases: any[] = Array.isArray(r.cases) ? r.cases : [];
      const counts: Record<string, number> = {};
      for (const c of cases) counts[c.status] = (counts[c.status] ?? 0) + 1;
      const l = cases[cases.length - 1];
      out.push({
        id: r.id,
        sheet: String(r.sheet ?? ""),
        from,
        done: cases.length,
        total: Number(r.total) || cases.length,
        counts,
        last: l ? { id: l.id, status: l.status, why: String(l.why ?? "").slice(0, 200) } : undefined,
        minutes: Math.round((now - Date.parse(r.startedAt)) / 60_000),
        quietFor: now - st.mtimeMs,
        quietAfter,
      });
    } catch {
      /* half-written: next tick */
    }
  }
  return out;
}

let lastProgress: { label: string; since: number; progress?: string; at: number } | undefined;
const alerted = new Set<string>();
/** No new progress line for this long = quiet. */
const QUIET_MS = 4 * 60_000;

export function live(): Live {
  const base = browserLive();
  const sheets = liveSheets();
  if (!sheets.length) return base;
  const out: Live = { ...base, sheets };
  for (const r of sheets) {
    if (r.quietFor < r.quietAfter) continue;
    const mins = Math.round(r.quietFor / 60_000);
    const where = `case ${r.done + 1} of ${r.total}`;
    const text = `Regression run "${r.sheet}" (${r.from}) has finished no case for ${mins} min — stuck on ${where}${r.last ? ` (last: ${r.last.id} ${r.last.status})` : ""}.`;
    if (!out.alert) Object.assign(out, { alert: "quiet", alertText: text });
    const key = `s:${r.id}:${r.done}`;
    if (!alerted.has(key)) {
      alerted.add(key);
      logEvent({ kind: "quiet", runId: r.id, text });
    }
  }
  return out;
}

/** The browser slot of this server. */
function browserLive(): Live {
  const { running, waiting } = slotState();
  if (!running) {
    lastProgress = undefined;
    return { waiting };
  }
  const key = `${running.label}@${running.since}`;
  if (!lastProgress || lastProgress.label !== running.label || lastProgress.since !== running.since || lastProgress.progress !== running.progress) {
    lastProgress = { label: running.label, since: running.since, progress: running.progress, at: Date.now() };
  }
  const quietFor = Date.now() - lastProgress.at;
  const minutes = Math.round((Date.now() - running.since) / 60_000);
  const median = snap?.runs.medianBrowserMs ?? 10 * 60_000;
  const longAfter = Math.max(15 * 60_000, 3 * median);
  const out: Live = { running: { label: running.label, since: running.since, progress: running.progress, quietFor, minutes }, waiting };
  if (quietFor >= QUIET_MS) {
    out.alert = "quiet";
    out.alertText = `No progress for ${Math.round(quietFor / 60_000)} min${running.progress ? ` — last: ${running.progress}` : ""}.`;
    if (!alerted.has(`q:${key}:${running.progress}`)) {
      alerted.add(`q:${key}:${running.progress}`);
      logEvent({ kind: "quiet", text: `"${running.label}" has shown no progress for ${Math.round(quietFor / 60_000)} min${running.progress ? ` (last: ${running.progress})` : ""}.` });
    }
  } else if (Date.now() - running.since >= longAfter) {
    out.alert = "long";
    out.alertText = `Running ${minutes} min — longer than ${Math.round(longAfter / 60_000)} min, 3× a usual browser run.`;
    if (!alerted.has(`l:${key}`)) {
      alerted.add(`l:${key}`);
      logEvent({ kind: "long", text: `"${running.label}" has run ${minutes} min, 3× longer than a usual browser run.` });
    }
  }
  return out;
}

/* ------------------------------------------------------------ the tester */

/** The questions: unsure issues that repeat, most costly first. */
export function questionsOf(issues: ArgusIssue[], n = 5): Array<ArgusIssue & { alike: number }> {
  // One question per wording: 40 checks that all say "ACCEPTED input that should have been
  // rejected" are one question with "40 issues say the same", not 40 questions.
  const open = issues.filter((i) => i.bucket === "unsure" && i.status === "open" && repeats(i));
  const byWords = new Map<string, ArgusIssue[]>();
  for (const i of open) {
    const k = normalise(i.sample);
    byWords.set(k, [...(byWords.get(k) ?? []), i]);
  }
  return [...byWords.values()].slice(0, n).map((list) => ({ ...list[0], alike: list.length }));
}

export function decide(id: string, change: { bucket?: Bucket; sameWords?: boolean; note?: string; status?: Status; fix?: string }): Decision {
  const d = readDecisions();
  const cur = d.issues[id] ?? {};
  const next: Decision = { ...cur };
  const issue = snap?.issues.find((i) => i.id === id);
  if (change.bucket) {
    next.bucket = change.bucket;
    next.answeredAt = new Date().toISOString();
    if (change.sameWords && issue) d.words[normalise(issue.sample)] = change.bucket;
    logEvent({ kind: "answer", issue: id, text: `You placed ${id} in “${BUCKET_LABEL[change.bucket]}”${change.sameWords ? " (and every issue with the same words)" : ""}.` });
  }
  if (change.note !== undefined) next.note = change.note.trim() || undefined;
  if (change.fix !== undefined) next.fix = change.fix.trim() || undefined;
  if (change.status && change.status !== cur.status) {
    next.status = change.status;
    next.statusAt = new Date().toISOString();
    if (change.status === "fix-ready") logEvent({ kind: "fix-ready", issue: id, text: `${id}: fix ready${change.fix ? ` — ${change.fix}` : ""}. Argus is watching the next runs.` });
  }
  d.issues[id] = next;
  writeDecisions(d);
  if (snap) snap.at = new Date(0).toISOString(); // next read re-decorates
  return next;
}

/* ----------------------------------------------------------- the handoff */

/** Files that mention the step, so Claude Code knows where to start. Best effort, 5 s. */
function whereInCode(issue: Issue): Promise<string[]> {
  const term = (issue.checks?.[0] ?? issue.step).replace(/^\(|\)$/g, "");
  if (!term || term.length < 4 || /\s/.test(term)) return Promise.resolve([]);
  const roots = [join(REPO, "prototype", "src"), join(REPO, "procol-ui-tests", "src")].filter(existsSync);
  // A check id lives in the case files, not the code.
  const cases = ["api-cases.json", "api-assertions.json", "api-cases-extra", "test-cases.json"].map((f) => join(OWN_DATA, f)).filter(existsSync);
  return new Promise((done) => {
    execFile("grep", ["-rlF", "--include=*.ts", "--include=*.json", "--", term, ...roots, ...cases], { timeout: 5000, maxBuffer: 1 << 20 }, (_e, out) => {
      done(
        String(out || "")
          .split("\n")
          .filter(Boolean)
          .slice(0, 6)
          .map((f) => relative(REPO, f)),
      );
    });
  });
}

const mdCell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

export async function writeBrief(id: string, opts: { auto?: boolean } = {}): Promise<{ path: string; text: string }> {
  const s = await snapshot(0);
  const i = s.issues.find((x) => x.id === id);
  if (!i) throw new Error(`no issue ${id}`);
  const cameBack = readDecisions().issues[id]?.status === "came-back";
  // a root-cause issue: what each case said, newest first (the cases share a cause, not words)
  const said = i.diagKey
    ? s.outcomes.filter((o) => !o.passed && fingerprint(o) === i.fp).sort((a, b) => (b.at || "").localeCompare(a.at || "")).slice(0, 12)
        .map((o) => `- **${mdCell((o.ask ?? "").slice(0, 110))}** (\`${o.runId}\`) — ${mdCell((o.reason ?? "").slice(0, 420))}`)
    : [];
  const files = await whereInCode(i);
  const evidence = i.runIds.map((r) => {
    const o = s.outcomes.find((x) => x.runId === r.runId && x.file);
    const rec = o?.file ? (o.file.startsWith(REPO) ? relative(REPO, o.file) : o.file) : "";
    // Screenshots sit in the checkout that kept the run: <checkout>/procol-ui-tests/evidence/<run>/.
    const root = o?.file ? resolve(o.file, "..", "..", "..", "..") : REPO;
    const shotDir = join(root, "procol-ui-tests", "evidence", r.runId);
    const shots = r.family === "browser" && existsSync(shotDir) ? ` · screenshots: \`${shotDir.startsWith(REPO) ? relative(REPO, shotDir) : shotDir}/\`` : "";
    return `| ${r.at.slice(0, 16).replace("T", " ")} | \`${r.runId}\` | ${r.from} | ${mdCell(r.client ?? "")} | ${rec ? `\`${rec}\`` : ""}${shots} |`;
  });
  const text = `# ${i.id} — ${i.title}

> Written by Argus on ${new Date().toISOString().slice(0, 10)} ${opts.auto ? `by itself: the triage read the agent's runs and found this platform gap in ${i.cases ?? i.runs} case(s)${cameBack ? " — it CAME BACK after a fix" : ""}.` : "because Aanya pressed **Send to Claude Code**."}
> Fix the root cause in spine.ai. Do not commit. Ask ${opts.auto ? "the tester" : "Aanya"} when something here is unclear.
${i.diagKey ? `
## Root cause (from the triage)

**${mdCell(i.need || i.title)}**

Kind: \`${i.kind ?? "?"}\` · key: \`${i.diagKey}\`. The triage is a model reading the agent's words: check it against the cases below before you build, and say so in the fix line if the real cause is another.
` : ""}
| | |
|---|---|
| Whose problem | ${i.bucketLabel} (${i.placedBy}) |
| Where | ${i.family === "browser" ? "Browser runs" : i.family === "po" ? "PO runs" : i.family === "sheet" ? "Regression / test-sheet runs" : "API runs"} · step \`${i.step}\` |
| How often | ${i.cases ? `${i.cases} cases in ` : ""}${i.runs} runs (${i.recent} in the last 14 days), ${i.minutesLost} min of run time lost |${i.caseIds?.length ? `\n| Cases | ${i.caseIds.join(", ")} |` : ""}
| First / last seen | ${i.firstSeen.slice(0, 10)} / ${i.lastSeen.slice(0, 10)} |
| Clients | ${mdCell(i.clients.join(", ") || "—")} |${i.checks ? `\n| Checks (${i.checks.length}) | ${mdCell(i.checks.slice(0, 40).join(", "))}${i.checks.length > 40 ? " …" : ""} |` : ""}

## What the runs said

\`\`\`
${i.sample}
\`\`\`
${said.length ? `\n### Case by case\n\n${said.join("\n")}\n` : ""}${i.note ? `\n## Aanya's note\n\n${i.note}\n` : ""}
## Evidence (latest first)

| When | Run | Checkout | Client | Record |
|---|---|---|---|---|
${evidence.join("\n")}

## Where to start looking

${files.length ? files.map((f) => `- \`${f}\``).join("\n") : "- (no file names the step — search for the words above)"}

## What "fixed" means

${i.diagKey ? "The cases above pass (or reach a real verdict) in a later run, and no case is diagnosed with this root cause again." : `The next runs that reach ${i.checks ? "these checks" : `\`${i.step}\``} get through, and this fingerprint is not seen again.`}
Argus watches for that by itself: after you mark the fix ready it counts the runs that pass
this step, moves the issue to **Verified** after 3, or to **Came back** if it is seen again.

## When you're done

1. Fix the cause for every case like this one, not just these runs; add or extend a test.
2. Add one line to \`docs/LESSONS.md\` saying what went wrong and the rule now.
3. Tell Argus:
   \`cd prototype && npx tsx scripts/argus.ts fix-ready ${i.id} "<what changed, one line>"\`
`;
  if (!existsSync(INBOX)) mkdirSync(INBOX, { recursive: true });
  const path = join(INBOX, `${i.id}.md`);
  writeFileSync(path, text);
  const rel = relative(REPO, path);
  const d = readDecisions();
  d.issues[id] = { ...d.issues[id], status: "sent", statusAt: new Date().toISOString(), brief: rel };
  writeDecisions(d);
  logEvent({ kind: "brief", issue: id, text: `${id} sent to Claude Code${opts.auto ? " by Argus itself (diagnosed platform gap)" : ""} — ${rel}` });
  if (snap) snap.at = new Date(0).toISOString();
  return { path: rel, text };
}

/* ------------------------------------------------- the healing loop (22 Dec) */

/**
 * Hand a diagnosed PLATFORM gap to Claude Code without a button: an open (or came-back) root-cause issue the triage
 * found in ARGUS_AUTO_SEND_MIN (2) or more cases gets its brief written and its status set to "With Claude Code".
 * At most 5 a call. The tester's own bucket or "Ignored" on an issue stops it. ARGUS_AUTO_SEND=off turns it off.
 */
export async function autoHandOff(fresh = false): Promise<string[]> {
  if (process.env.ARGUS_AUTO_SEND === "off") return [];
  const s = await snapshot(fresh ? 0 : 60_000);
  const min = Math.max(1, Number(process.env.ARGUS_AUTO_SEND_MIN ?? 2));
  const sent: string[] = [];
  for (const i of s.issues) {
    if (sent.length >= 5) break;
    if (!i.diagKey || i.bucket !== "platform" || !(i.status === "open" || i.status === "came-back")) continue;
    if (i.status === "open" && (i.cases ?? i.runs) < min && !["no-result", "time"].includes(i.kind ?? "")) continue;
    try { await writeBrief(i.id, { auto: true }); sent.push(i.id); } catch { /* the next scan tries again */ }
  }
  return sent;
}

let lastTriageAt = 0;
/** Diagnose waiting agent-run cases (when 8+ wait, or a few wait and no sheet run is going), then hand over. Never throws. */
export async function healTick(force = false): Promise<{ diagnosed: number; sent: string[] }> {
  try {
    const waiting = pendingTriage().length;
    const due = waiting > 0 && (force || (Date.now() - lastTriageAt > 5 * 60_000 && (waiting >= 8 || liveSheets().length === 0)));
    let diagnosed = 0;
    if (due) {
      lastTriageAt = Date.now();
      console.log(`[argus] triage: ${waiting} agent-run case(s) wait for a diagnosis — asking the model`);
      const r = await triage();
      diagnosed = r.diagnosed;
      console.log(`[argus] triage: diagnosed ${r.diagnosed} of ${r.pending}${r.diagnosed ? ` in ${r.issues.length} root cause(s)` : " — the model gave nothing usable (see data/argus/triage-last.txt); next try in 5 minutes"}`);
      if (r.diagnosed) logEvent({ kind: "triage", text: `Argus read ${r.diagnosed} agent-run case(s) that did not pass and placed them in ${r.issues.length} root cause(s): ${r.issues.slice(0, 6).join(", ")}${r.issues.length > 6 ? " …" : ""}.` });
    }
    const sent = await autoHandOff(diagnosed > 0 || force);
    return { diagnosed, sent };
  } catch (e) {
    console.warn(`[argus] heal tick failed: ${(e as Error).message}`);
    return { diagnosed: 0, sent: [] };
  }
}

/* ------------------------------------------------------------ background */

let timer: NodeJS.Timeout | undefined;

/** Scan once a minute and check the live run every 20 s, while the server is up. */
export function startArgus() {
  if (timer) return;
  scan().catch((e) => console.warn(`[argus] first scan failed: ${(e as Error).message}`));
  let tick = 0;
  timer = setInterval(() => {
    try {
      live();
    } catch {
      /* the slot is best effort */
    }
    if (++tick % 3 === 0) scan().then(() => healTick()).catch((e) => console.warn(`[argus] scan failed: ${(e as Error).message}`));
  }, 20_000);
  timer.unref();
}

/** Has the decisions file changed under us (the CLI wrote it)? Then re-decorate on the next read. */
let decisionsMtime = 0;
export function noticeOutsideWrites() {
  try {
    const m = statSync(DECISIONS).mtimeMs;
    if (m !== decisionsMtime) {
      decisionsMtime = m;
      if (snap) snap.at = new Date(0).toISOString();
    }
  } catch {
    /* no file yet */
  }
}
