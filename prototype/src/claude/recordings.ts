/**
 * RECORDED COMMON STEPS, REPLAYED WITHOUT THE AI (22 Dec 2026 — "it takes way too much time to make a single po …
 * i want it to the fastest process as this is a common step and will be done every time … fill it in max 1 minute").
 *
 * Record: the agent wraps each common-step block it does by hand in procol block_mark start / end. After the case,
 * the browser actions between the marks (the Playwright code each browser tool reports as "Ran Playwright code", with
 * the page it ran on) and the procol actions that change records (approve_own, run_script, procol_request,
 * vendor_request) are saved as the block's recording, per company: data/workflows/common-steps/recordings/.
 *
 * Replay: procol fast_replay runs the recording on the run's own Chrome (over CDP), step by step, with no model in
 * between. Records the recording made (a PO number, an IR's id in a URL) are swapped for the ones this replay made:
 * the block_mark start result holds the highest record id at that moment, so a number or id in a step that belongs
 * to a record above it was made by the block, and at replay the record of the same kind and order above the replay's
 * own mark is used. When a step fails, the replay stops and says where; the agent carries on by hand from there, and
 * the new recording is the replayed part plus the hand part.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "workflows", "common-steps", "recordings");

export type RecStep =
  | { kind: "browser"; tool: string; host: string; url: string; code: string; what?: string }
  | { kind: "tool"; tool: string; input: Record<string, unknown>; what?: string };
export interface Recording { company: number; block: string; recordedAt: string; source: string; markId: number; steps: RecStep[]; replays?: number; lastReplay?: { at: string; ok: boolean; done: number; ms: number } }

/** procol tools whose effect is part of a block (they change records); the rest only read */
const REPLAYABLE = /(approve_own|run_script|procol_request|vendor_request)$/;
/** browser tools that only look */
const LOOK_ONLY = /(snapshot|take_screenshot|console_messages|network_requests?|find|tabs|close|resize|install|set_storage_state|storage_state|pdf_save)$/;
/** code that must never be saved or run again (sign-in tokens, storage) */
const UNSAFE = /localStorage|sessionStorage|document\.cookie|addCookies|storageState|procol_access_token|require\(|process\.|child_process|import\(/;

const file = (company: number, block: string) => join(DIR, `${company}-${block.toUpperCase().replace(/[^\w-]/g, "_")}.json`);

export function recordingFor(company: number, block: string): Recording | null {
  try { const f = file(company, block); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; } catch { return null; }
}
export function saveRecording(r: Recording): void {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(file(r.company, r.block), JSON.stringify(r, null, 1));
}

const textOf = (c: unknown): string => typeof c === "string" ? c : Array.isArray(c) ? c.map((x: any) => (typeof x?.text === "string" ? x.text : "")).join("\n") : "";

/** The Playwright code a browser tool reported, and the page it was on. */
function codeAndUrl(result: string): { code: string; url: string } | null {
  const m = result.match(/### Ran Playwright code\s*```(?:js|javascript)?\n([\s\S]*?)```/);
  if (!m) return null;
  const url = result.match(/Page URL:\s*(\S+)/)?.[1] ?? "";
  return { code: m[1].trim(), url };
}

/**
 * The blocks a finished case recorded. `stream` = the case's stream-json lines. A block counts only when its
 * block_mark end said ok. A block that was replayed in full is not recorded again.
 */
export function extractRecordings(stream: string[], company: number, source: string): Recording[] {
  const uses = new Map<string, { name: string; input: any }>();
  const out: Recording[] = [];
  let open: { block: string; markId: number; steps: RecStep[]; replayedAll: boolean } | null = null;
  for (const raw of stream) {
    let e: any;
    try { e = JSON.parse(raw); } catch { continue; }
    const content = Array.isArray(e?.message?.content) ? e.message.content : [];
    for (const b of content) {
      if (b?.type === "tool_use") { uses.set(b.id, { name: String(b.name), input: b.input ?? {} }); continue; }
      if (b?.type !== "tool_result") continue;
      const use = uses.get(b.tool_use_id);
      if (!use) continue;
      const res = textOf(b.content);
      const failed = !!b.is_error || /^REFUSED:/.test(res);
      if (/block_mark$/.test(use.name)) {
        const block = String(use.input?.block ?? "").toUpperCase().trim();
        if (use.input?.phase === "start") {
          const markId = Number(res.match(/mark (\d+)/)?.[1] ?? 0);
          open = block && markId ? { block, markId, steps: [], replayedAll: false } : null;
        } else if (open && open.block === block) {
          if (use.input?.ok === true && !open.replayedAll && open.steps.length) out.push({ company, block, recordedAt: new Date().toISOString(), source, markId: open.markId, steps: open.steps });
          open = null;
        }
        continue;
      }
      if (!open || failed) continue;
      if (/fast_replay$/.test(use.name)) {
        // a replay inside the block: all of it → nothing new to record; part of it → those steps first, then the hand ones
        let r: any = null;
        try { r = JSON.parse(res); } catch { /* not JSON: ignore */ }
        if (r?.ok) open.replayedAll = true;
        else if (r && Number(r.done) > 0) {
          const old = recordingFor(company, open.block);
          if (old) { open.steps = old.steps.slice(0, Number(r.done)); open.markId = old.markId; }
        }
        continue;
      }
      if (/^mcp__browser__/.test(use.name)) {
        if (LOOK_ONLY.test(use.name)) continue;
        const cu = codeAndUrl(res);
        if (!cu || UNSAFE.test(cu.code)) continue;
        let host = "";
        try { host = new URL(cu.url).host; } catch { /* about:blank */ }
        open.steps.push({ kind: "browser", tool: use.name.replace(/^mcp__browser__/, ""), host, url: cu.url, code: cu.code, what: use.input?.element ? String(use.input.element) : undefined });
        continue;
      }
      if (/^mcp__procol__/.test(use.name) && REPLAYABLE.test(use.name)) {
        open.steps.push({ kind: "tool", tool: use.name.replace(/^mcp__procol__/, ""), input: use.input ?? {} });
      }
    }
  }
  return out;
}

export interface ReplayDeps {
  /** read-only SQL on the UAT database */
  q: (sql: string, params?: unknown[]) => Promise<any[]>;
  enc: (id: number) => string;
  dec: (uuid: string) => number | null;
  /** call one of the procol tools (approve_own …) the way the agent would; returns its text and whether it failed */
  callTool: (name: string, input: Record<string, unknown>) => Promise<{ text: string; isError?: boolean }>;
  /** the run's Chrome (DevTools endpoint) */
  endpoint: string;
  /** a file that, while it exists, pauses the replay (Take control) */
  holdFile?: string;
}
export interface ReplayResult { ok: boolean; block: string; done: number; total: number; ms: number; stoppedAt?: string; error?: string; made?: Record<string, string>; pages?: string[]; next: string }

/** Replays a block. Never throws: a failure is a result that says where to carry on by hand. */
export async function replayBlock(company: number, block: string, d: ReplayDeps): Promise<ReplayResult> {
  const t0 = Date.now();
  const rec = recordingFor(company, block);
  const B = block.toUpperCase();
  if (!rec?.steps?.length) return { ok: false, block: B, done: 0, total: 0, ms: 0, error: "no recording yet", next: `Do ${B} by hand (inside block_mark start / end) — it is recorded for next time.` };

  // the records the recording made, and how to find this replay's own ones
  const startMax = Number((await d.q(`select max(id) m from fx_responses`))[0]?.m ?? 0);
  const all = rec.steps.map((s) => (s.kind === "browser" ? `${s.code} ${s.url}` : JSON.stringify(s.input))).join(" ");
  const tokens = new Map<string, { ds: number; rank: number; as: "title" | "uuid" }>();
  const numbers = [...new Set(all.match(/\b\d{10}\b/g) ?? [])];
  const uuids = [...new Set((all.match(/(?<=[/'"=])[A-Za-z0-9]{6,12}={0,2}(?=[/'"?&\s]|$)/g) ?? []))].filter((u) => !/^\d+$/.test(u)).slice(0, 60);
  const made: Array<{ lit: string; id: number; ds: number; as: "title" | "uuid" }> = [];
  if (numbers.length) for (const r of await d.q(`select id, title, fx_datasource_id ds from fx_responses where title = any($1) and id > $2`, [numbers, rec.markId])) made.push({ lit: String(r.title), id: Number(r.id), ds: Number(r.ds), as: "title" });
  const ids = uuids.map((u) => [u, d.dec(u)] as const).filter(([, n]) => n && n > rec.markId) as Array<readonly [string, number]>;
  if (ids.length) {
    const rows = await d.q(`select id, fx_datasource_id ds from fx_responses where id = any($1)`, [ids.map(([, n]) => n)]);
    for (const r of rows) for (const [u, n] of ids) if (n === Number(r.id)) made.push({ lit: u, id: n, ds: Number(r.ds), as: "uuid" });
  }
  // rank = the order the recording made records of that kind (the first PO, the second IR …), by id
  const byDs = new Map<number, number[]>();
  for (const m of made) byDs.set(m.ds, [...new Set([...(byDs.get(m.ds) ?? []), m.id])].sort((a, b) => a - b));
  for (const m of made) tokens.set(m.lit, { ds: m.ds, rank: byDs.get(m.ds)!.indexOf(m.id), as: m.as });

  const resolved = new Map<string, string>();
  const resolve = async (s: string): Promise<{ s: string; missing?: string }> => {
    let out = s;
    for (const [lit, t] of tokens) {
      if (!out.includes(lit)) continue;
      if (!resolved.has(lit)) {
        const rows = await d.q(`select id, title from fx_responses where fx_datasource_id = $1 and id > $2 order by id`, [t.ds, startMax]);
        const r = rows[t.rank];
        if (!r) return { s, missing: lit };
        resolved.set(lit, t.as === "title" ? String(r.title) : d.enc(Number(r.id)));
      }
      out = out.split(lit).join(resolved.get(lit)!);
    }
    return { s: out };
  };

  const { chromium } = await import("playwright-core");
  let browser: any;
  try { browser = await chromium.connectOverCDP(d.endpoint, { timeout: 15_000 }); } catch (e) {
    return { ok: false, block: B, done: 0, total: rec.steps.length, ms: Date.now() - t0, error: `could not reach the run's browser (${(e as Error).message.slice(0, 120)})`, next: `Do ${B} by hand.` };
  }
  const AsyncFn = Object.getPrototypeOf(async () => {}).constructor as new (...a: string[]) => (...x: unknown[]) => Promise<unknown>;
  const pageFor = async (host: string) => {
    const ctx = browser.contexts()[0] ?? (await browser.newContext());
    const pages = ctx.pages().filter((p: any) => { try { return new URL(p.url()).host === host; } catch { return false; } });
    return pages[pages.length - 1] ?? ctx.pages().find((p: any) => /^about:blank/.test(p.url())) ?? (await ctx.newPage());
  };
  let done = 0;
  const finish = (r: Omit<ReplayResult, "block" | "done" | "total" | "ms" | "made">): ReplayResult => {
    const res = { ...r, block: B, done, total: rec.steps.length, ms: Date.now() - t0, made: Object.fromEntries(resolved) };
    rec.replays = (rec.replays ?? 0) + 1;
    rec.lastReplay = { at: new Date().toISOString(), ok: res.ok, done, ms: res.ms };
    try { saveRecording(rec); } catch { /* the result still goes back */ }
    return res;
  };
  try {
    for (const step of rec.steps) {
      while (d.holdFile && existsSync(d.holdFile)) await new Promise((s) => setTimeout(s, 1000));
      const label = step.what ?? (step.kind === "browser" ? step.code.split("\n")[0].slice(0, 120) : `${step.tool}`);
      if (step.kind === "browser") {
        const r = await resolve(`${step.code}`);
        if (r.missing) return finish({ ok: false, stoppedAt: label, error: `this step needs a record the replay has not made yet (it was ${r.missing})`, next: `Carry on ${B} by hand from step ${done + 1}: ${label}` });
        if (UNSAFE.test(r.s)) { done++; continue; }
        const page = await pageFor(step.host);
        page.setDefaultTimeout(15_000);
        try {
          await new AsyncFn("page", r.s)(page);
        } catch (e) {
          return finish({ ok: false, stoppedAt: label, error: (e as Error).message.split("\n")[0].slice(0, 300), next: `Take a browser_snapshot and carry on ${B} by hand from step ${done + 1}: ${label}` });
        }
        await page.waitForLoadState("domcontentloaded", { timeout: 10_000 }).catch(() => {});
        await page.waitForTimeout(350);
      } else {
        const r = await resolve(JSON.stringify(step.input));
        if (r.missing) return finish({ ok: false, stoppedAt: label, error: `this step needs a record the replay has not made yet (it was ${r.missing})`, next: `Carry on ${B} by hand from step ${done + 1}: ${label}` });
        const out = await d.callTool(step.tool, JSON.parse(r.s));
        if (out.isError) return finish({ ok: false, stoppedAt: label, error: out.text.slice(0, 300), next: `Carry on ${B} by hand from step ${done + 1}: ${label}` });
      }
      done++;
    }
    const pages = browser.contexts()[0]?.pages().map((p: any) => p.url()) ?? [];
    return finish({ ok: true, pages, next: `${B} is done. Check its end state on screen (one browser_snapshot), then go on with the case.` });
  } finally {
    // only the CDP link: the run's Chrome stays open
    try { await browser.close(); } catch { /* fine */ }
  }
}
