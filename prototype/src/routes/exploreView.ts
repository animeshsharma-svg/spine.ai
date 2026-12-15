import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { RouteHandler } from "./index.js";

/**
 * THE PLAYWRIGHT VIEW TOGGLE — Home's "Playwright view" button (home.js).
 *
 *   GET  /api/explore-view            → { on, source: "toggle" | "env" | "default" }
 *   POST /api/explore-view { on }     → turn it on or off for every browser run started after this
 *
 * Written to procol-ui-tests/.plans/explore-view.json, which each run reads once
 * when it starts (procol-ui-tests/src/explore/viewSwitch.ts) — no server restart.
 * The toggle wins over UI_EXPLORE_VIEW in prototype/.env; without it, the .env decides.
 * On: the explorer reads the screen as Playwright's test agents do (ariaView.ts).
 */
const here = dirname(fileURLToPath(import.meta.url));
const PLANS = join(here, "..", "..", "..", "procol-ui-tests", ".plans");
const FILE = join(PLANS, "explore-view.json");

const envOn = () => /^(playwright|pw|aria)$/i.test((process.env.UI_EXPLORE_VIEW ?? "").trim());

function state(): { on: boolean; source: "toggle" | "env" | "default" } {
  try {
    if (existsSync(FILE)) {
      const view = String(JSON.parse(readFileSync(FILE, "utf8"))?.view ?? "");
      if (view === "playwright" || view === "classic") return { on: view === "playwright", source: "toggle" };
    }
  } catch {
    /* unreadable: as if not set */
  }
  return envOn() ? { on: true, source: "env" } : { on: false, source: "default" };
}

export const handle: RouteHandler = async (ctx) => {
  if (ctx.path !== "/api/explore-view") return false;
  if (ctx.req.method === "GET") {
    ctx.json(state());
    return true;
  }
  if (ctx.req.method !== "POST") return ctx.json({ error: "GET or POST" }, 405), true;
  const body = await ctx.body();
  if (typeof body?.on !== "boolean") return ctx.json({ error: "send { on: true | false }" }, 400), true;
  mkdirSync(PLANS, { recursive: true });
  writeFileSync(FILE, JSON.stringify({ view: body.on ? "playwright" : "classic", at: new Date().toISOString() }, null, 2));
  console.log(`[explore-view] browser runs now read the screen ${body.on ? "the Playwright way (accessibility tree)" : "the classic way"}`);
  ctx.json(state());
  return true;
};
