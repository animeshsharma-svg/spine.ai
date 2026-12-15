import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * IS THE PLAYWRIGHT VIEW ON FOR THIS RUN? (ariaView.ts)
 *
 *   1. the dashboard's toggle — Home's "Playwright view" button writes
 *      .plans/explore-view.json { view: "playwright" | "classic", at }
 *      (prototype/src/routes/exploreView.ts); it wins when it is there
 *   2. otherwise UI_EXPLORE_VIEW=playwright in the server's environment
 *   3. otherwise off
 *
 * Read once, when the run starts: a run never changes view half-way through.
 */
const FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".plans", "explore-view.json");

function decide(): boolean {
  try {
    if (existsSync(FILE)) {
      const view = String(JSON.parse(readFileSync(FILE, "utf8"))?.view ?? "");
      if (view === "playwright") return true;
      if (view === "classic") return false;
    }
  } catch {
    /* an unreadable file is no setting: fall through to the environment */
  }
  return /^(playwright|pw|aria)$/i.test((process.env.UI_EXPLORE_VIEW ?? "").trim());
}

export const PLAYWRIGHT_VIEW = decide();
