# Playwright test agents — what we copy, what we have, what we skip (14 Dec 2026)

Read from the code in `agents/node_modules/playwright/lib/mcp/test/` (generatorTools, plannerTools, testTools,
testContext, seed, browserBackend) and the three agent prompts in `procol/.claude/agents/playwright-test-*.md`.

## How they work

- **Seed test.** Every session starts by running one seed test (`tests/seed.spec.ts`, found by "seed" in the file
  name; a blank one is written if none exists) with `pauseAtEnd: true`. The test runner stops at the end of the seed
  and hands the live page to the MCP tools. So the start state is "whatever the seed does" — usually only sign-in and
  a first screen.
- **Generator = a journal of real actions.** Each browser tool call made through the paused test carries an `intent`
  ("Click Publish"). The tool's response includes the Playwright code it actually ran (`response.code`, built from the
  snapshot ref → `getByRole(...)`). `GeneratorJournal.logStep(intent, code)` keeps those pairs.
  `generator_read_log` returns: the plan, the seed file, every step as `### intent` + its code, and a best-practices
  list ("do not improvise; reliable locators from this log; waiting assertions; never waitForLoadState").
  The model then writes the whole spec from that log and saves it with `generator_write_test` (only inside the
  config's `testDir`). **The code is not invented: it is the code the browser actually ran.**
- **Planner** explores the app from the seed and saves a markdown plan (`planner_save_plan`: suites → scenarios →
  numbered steps + expected outcomes). It is a case writer; we already have cases.
- **Healer** runs `test_run`, then `test_debug` on each failure: the same runner with `pauseOnError: true`, so the
  page stays open at the failing line. It snapshots the page, picks a new locator (`browser_generate_locator`), edits
  the spec, reruns. Our copy of the healer prompt already forbids touching assertions (the case is the oracle) and
  reports a real difference as a possible bug.
- **Independence**: one seed per project, `workers: 1` in debug; tests are expected to build their own state.

## What we copy

1. **"Code is what the browser ran, never invented."** Our trace-to-spec converter writes a spec only from recorded
   actions: spine's compiled plan (the same steps spine just executed, replayed through `runPlan`) or the agent's
   step trace when each step carries the locator it used. No step without a recorded locator becomes code.
2. **The journal shape** — intent + code per step. The executor's step trace gains two fields: `locator` (as
   `browser_generate_locator` returns it, e.g. `getByRole('button', { name: 'Publish' })`) and `action`
   (click / fill / select / check / expect_text / expect_visible) with `value`. Then the converter needs no model.
3. **Pause at failure for healing** — `test_debug` + the healer prompt, as they are; we run the healer only on
   failing specs, and only for locators/waits.
4. **Waiting assertions, never `waitForLoadState`** — written into every generated spec.

## What we already have that they do not

- **Start states** built by API/screen (`spine_build_state`, the chains) — their seed only signs in. Our specs call
  the CLI in `beforeAll` to build a fresh QA_Platform state per spec, so specs stay independent.
- **Judging against the case/PRD** (not the app), controls before a Fail, house-format bugs.
- **Settings** switched through the approved config tools with restore; sign-in by session reuse for buyer, vendor,
  staff; QA-vendors-only guards.
- **Spine's runner + 12,779 compiled plans** — a much bigger "generator" than theirs, already deterministic.

## What we skip

- The planner (cases come from testers / PRDs, not from exploring).
- The generator for routine cases (one model session per spec is too slow and costly) — only for a new screen the
  converter cannot cover, ≤ 10 a day.
- Headed runs by default (headless for volume; traces + video kept on failure).

## The converter (`agents/bench/trace-to-spec.ts`)

- Source 1 — **spine passed it**: the case's saved plan is written into the spec and replayed with
  `runPlan(page, plan)` from `procol-ui-tests/src/plan/runPlan.ts` (spine's own step library); the spec asserts every
  plan step came back `done` and the plan's checks passed. Start state from the route (`startState`) through the CLI.
- Source 2 — **the agent passed it on the screen**: steps with `locator` + `action` become `await page.<locator>.click()`
  / `.fill(value)` / `expect(page.<locator>).toBeVisible()` / `toHaveText`; the Expected Result becomes the final
  `expect`. Steps without a locator are left as `// TODO (no locator recorded): <step>` and the spec is marked
  "partial" — never counted as an automation until healed or regenerated.
- Specs go to `agents/pw-regression/tests/<module-slug>/<CASE-ID>.spec.ts`, title `<CASE-ID>: <title>`,
  `trace: 'on'`, `video: 'retain-on-failure'`; a DEMO storage state per company (procol `browser_signin` writes it).
