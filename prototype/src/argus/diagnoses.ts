/**
 * ARGUS — the diagnoses store (22 Dec 2026).
 *
 * When the execution agent runs a case, what it leaves is prose: every case says it in its own words, so the
 * fingerprint (step + words) never matches twice and 15 cases with ONE root cause become 15 one-off issues.
 * The triage (triage.ts) reads those cases and gives each a diagnosis: whose problem it is and which ISSUE KEY
 * (the root cause, in a few stable words) it belongs to. This file keeps them:
 *
 *   data/argus/diagnoses.json   cases:  "<runId>:<caseId>" → { bucket, kind, key, title, need }
 *                               issues: key → its title / need / bucket (so later cases reuse the key)
 *
 * Read by sources.ts (each sheet outcome carries its diagnosis) and patterns.ts (same key = same issue).
 * Small on purpose: no imports from the rest of Argus, so anything may read it.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type DiagBucket = "platform" | "procol" | "setup" | "environment";
export const DIAG_BUCKETS: readonly DiagBucket[] = ["platform", "procol", "setup", "environment"];

export interface Diagnosis {
  bucket: DiagBucket;
  /** start-state | tool | step | screen | time | no-result | judging | product-crash | product-behaviour | policy | case | environment */
  kind: string;
  /** The root cause in 3–6 kebab-case words; the same root cause always has the same key. */
  key: string;
  title: string;
  /** Platform: what spine must be able to do. Procol: what is wrong. One sentence. */
  need: string;
  at: string;
}
export interface DiagStore {
  cases: Record<string, Diagnosis>;
  issues: Record<string, { title: string; need: string; bucket: DiagBucket; kind: string; firstSeen: string }>;
}

const here = dirname(fileURLToPath(import.meta.url));
/** ARGUS_DIAGNOSES_FILE points it elsewhere (unit tests). */
const file = (): string => process.env.ARGUS_DIAGNOSES_FILE || join(resolve(here, "..", "..", "data"), "argus", "diagnoses.json");

let cached: { mtimeMs: number; store: DiagStore } | null = null;
export function readDiagnoses(): DiagStore {
  const f = file();
  try {
    const m = statSync(f).mtimeMs;
    if (cached && cached.mtimeMs === m) return cached.store;
    const j = JSON.parse(readFileSync(f, "utf8"));
    cached = { mtimeMs: m, store: { cases: j.cases ?? {}, issues: j.issues ?? {} } };
    return cached.store;
  } catch {
    return { cases: {}, issues: {} };
  }
}
export function writeDiagnoses(s: DiagStore): void {
  const f = file();
  if (!existsSync(dirname(f))) mkdirSync(dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(s, null, 1));
  renameSync(tmp, f); // whole-or-nothing: the server and the CLI both read it
  cached = null;
}
export const diagnosisFor = (runId: string, caseId: string): Diagnosis | undefined => readDiagnoses().cases[`${runId}:${caseId}`];
/** A key the triage may reuse: lower-case words joined by "-", 2–8 of them. */
export const cleanKey = (k: unknown): string => String(k ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").split("-").filter(Boolean).slice(0, 8).join("-");
