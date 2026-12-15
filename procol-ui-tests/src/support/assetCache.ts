/**
 * PROCOL'S SCRIPT FILES, KEPT ON DISK BETWEEN RUNS (13 Dec 2026).
 *
 * The UAT console (cpanel.ag-ri.in) served its files at ~58 KB/s that evening while the same Mac fetched a public
 * CDN at 2.2 MB/s. Its main bundle alone is 4 MB, so every run — a fresh browser with an empty cache — spent 70–90 s
 * downloading it, page.goto hit its 60 s limit before the page was ready, and sign-in never started ("logging in
 * (visible)" with no progress, Argus ARG stuck runs, regression-mxm3lpdk / mxm4p525).
 *
 * Only build files with a content hash in the name (Vite: /assets/index-MzWtoA7m.js) are kept: the name changes
 * whenever the file does, so a kept copy can never be stale. Everything else (pages, API calls) goes to Procol as
 * before. UI_ASSET_CACHE=0 turns it off.
 */
import type { BrowserContext } from "@playwright/test";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ASSET_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".cache", "procol-assets");
/** Vite: /assets/<name>-<hash>.<ext> (the console) · Create React App: /static/js|css|media/<name>.<hash>[.chunk].<ext>
 *  (the vendor portal, quotes.ag-ri.in) — the hash at least 6 characters, so the name changes whenever the file does */
export const HASHED_ASSET = /(\/assets\/[^/?#]+-[A-Za-z0-9_-]{6,}|\/static\/(js|css|media)\/[^/?#]+\.[a-f0-9]{6,}(\.chunk)?)\.(js|mjs|css|woff2?|ttf|svg|png|jpe?g|webp)(\?[^#]*)?$/i;

const TYPES: Record<string, string> = {
  js: "application/javascript", mjs: "application/javascript", css: "text/css", woff: "font/woff", woff2: "font/woff2",
  ttf: "font/ttf", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
};
export const assetFile = (url: string): string => {
  const u = new URL(url);
  return join(ASSET_DIR, `${u.host}__${basename(u.pathname)}`);
};
const typeOf = (file: string) => TYPES[file.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";

const done = new WeakSet<BrowserContext>();

export async function cacheProcolAssets(ctx: BrowserContext): Promise<void> {
  if (done.has(ctx) || process.env.UI_ASSET_CACHE === "0") return;
  done.add(ctx);
  mkdirSync(ASSET_DIR, { recursive: true });
  await ctx.route(HASHED_ASSET, async (route) => {
    const url = route.request().url();
    const file = assetFile(url);
    if (existsSync(file)) {
      return route.fulfill({ status: 200, path: file, headers: { "content-type": typeOf(file), "cache-control": "public, max-age=31536000, immutable", "access-control-allow-origin": "*" } }).catch(() => {});
    }
    try {
      // the slow first fetch: given room, and kept only when it came back whole
      const resp = await route.fetch({ timeout: 240_000 });
      const body = await resp.body();
      if (resp.ok() && body.length) {
        writeFileSync(`${file}.part`, body);
        renameSync(`${file}.part`, file);
      }
      return route.fulfill({ response: resp, body }).catch(() => {});
    } catch {
      return route.continue().catch(() => {});
    }
  });
}
