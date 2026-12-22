// Shared bits for the helper scripts (agents/recipes/helper-scripts.md):
//   PT  — the "procol test" API framework folder (config, sign-in, DB pool): beside this checkout, or set PROCOL_TEST
//   W   — the run's work folder (header files, storage states, last answers): set W, default a git-ignored evidence folder
//   API — Procol's API base: set PROCOL_API, default UAT
// Private settings (internal addresses, the sandbox code) live in agents/recipes/helpers/local.env — git-ignored, never printed.
import { existsSync, readFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const HELPERS = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HELPERS, "../../..");

export function readEnvFile(f) {
  if (!existsSync(f)) return {};
  return Object.fromEntries(readFileSync(f, "utf8").split(/\n/).filter((l) => /^\w+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]));
}
for (const [k, v] of Object.entries(readEnvFile(join(HELPERS, "local.env")))) if (process.env[k] === undefined) process.env[k] = v;

export const PT = process.env.PROCOL_TEST
  ?? [join(ROOT, "procol test"), join(ROOT, "..", "procol", "procol test")].find((d) => existsSync(join(d, "src", "config.ts")) && existsSync(join(d, ".env")))
  ?? join(ROOT, "procol test");
export const W = resolve(process.env.W ?? join(ROOT, "prototype", "data", "evidence", "helpers", "work"));
mkdirSync(W, { recursive: true });
export const API = process.env.PROCOL_API ?? "https://sec-api.ag-ri.in/api";

/** header file h-<who>.txt (written by the sign-in helpers) → headers object */
export function headers(who) {
  return Object.fromEntries(readFileSync(join(W, `h-${who}.txt`), "utf8").trim().split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
}
/** one request as <who>; never throws; returns { status, data, errorCode, errorMessage } */
export async function call(who, method, path, body, base = API) {
  const url = /^https?:\/\//.test(path) ? path : `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
  const r = await fetch(url, { method, headers: headers(who), body: body === undefined ? undefined : JSON.stringify(body) }).catch((e) => ({ status: 0, text: async () => String(e.message) }));
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch { data = t.slice(0, 500); }
  return { status: r.status, data, errorCode: data?.error?.code, errorMessage: data?.error?.message };
}
