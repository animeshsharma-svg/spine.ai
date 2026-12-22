---
name: argus
description: Work Argus's inbox — the platform issues Argus found in spine.ai's runs and handed to Claude Code (by the tester's "Send to Claude Code" from the Argus eye, or by itself after its triage). Use when someone says "/argus", "check Argus", "fix what Argus sent", "heal spine", "why so many could not check", or names an ARG-XXXXX issue. Reads docs/argus/inbox/, fixes the root cause in spine.ai, records the lesson, and marks the issue fix-ready so Argus can verify it on the next runs.
---

# Argus — the healing loop

Argus watches every run spine.ai makes (browser, API, PO, sheets run from Home), finds what keeps going wrong, and
hands spine's own gaps to Claude Code. The loop:

1. **Run** — Home / regression runs each case through the execution agent.
2. **Triage** (`prototype/src/argus/triage.ts`) — every agent-run case that did not pass gets a diagnosis: whose
   problem (platform / Procol bug / test setup / environment) and a root-cause KEY. Same key = one issue, however each
   case worded it. Runs by itself in the spine server (when 8+ cases wait, or a run ended), or by hand:
   `cd prototype && npx tsx scripts/argus.ts triage` · the tally: `npx tsx scripts/argus.ts causes`.
3. **Hand-over** — a PLATFORM gap seen in 2+ cases gets a brief in `docs/argus/inbox/ARG-XXXXX.md` by itself
   (`ARGUS_AUTO_SEND=off` keeps only the tester's button). Procol bugs go to the bug sheet, never here.
4. **Fix** — this skill (you), or unattended: `node agents/heal/heal.mjs` (one brief, on branch `heal` in its own
   worktree, gate must pass) then `node agents/heal/heal.mjs apply`.
5. **Verify** — after `fix-ready`, Argus counts later runs: the issue's cases passing 3 times → **Verified**; the root
   cause diagnosed again → **Came back** (and it returns to the inbox). `npx tsx scripts/argus.ts heal-status`.

## Steps (working a brief by hand)

1. `cd prototype && npx tsx scripts/argus.ts inbox` — what's waiting (`Came back` first: a fix that didn't hold).
2. Read the brief: the root cause (a model's triage — check it against the cases it quotes), case by case words,
   run records. `npx tsx scripts/argus.ts show ARG-XXXXX` gives every run.
3. Find the ROOT cause. Fix it for every case like these — never special-case the run, the client, the vendor or the
   event. Where fixes live:
   - the agent's tools: `agents/procol-mcp/*.ts`, `agents/spine-mcp/*.ts` (a missing start state, write path or
     reader → a guarded tool; these are live from the next case, no restart);
   - the notes every case agent reads: `CLAUDE.md` (main checkout and this one) + rule 8 in
     `prototype/src/claude/claudeCase.ts`;
   - the runner and readers: `prototype/src/checks`, `src/agents`, `src/session` (need a spine restart);
   - recipes and helper scripts: `agents/recipes/`.
4. Prove it: add or extend a unit test (`prototype/scripts/*-unit-tests.ts`, listed in `agents/heal/tests.json`),
   run `node agents/heal/check.mjs`, and try a new tool once against UAT with QA records only.
5. One line in `docs/LESSONS.md`: what went wrong, the rule now.
6. `npx tsx scripts/argus.ts fix-ready ARG-XXXXX "<what changed, one line>"`.

## Rules

- The tester is in the loop. Brief unclear, or the fix needs a product decision → ask; don't guess. Their own answer
  on an issue (bucket, Ignored) always wins over the triage.
- A Procol bug is not a platform fix: if the evidence shows Procol is wrong, say so and leave the issue for the
  tester to move to "Procol bug" — don't bend the platform around it. The same for a case that assumes something
  the product does not have.
- Never weaken a guard to make a case pass: approved companies only, QA records only ("QA …" names,
  `qa_…@example.com`), our own records, settings switched and restored.
- Don't commit or push unless asked. Batch `src/` edits and warn before a restart: a server restart stops runs in
  progress. `docs/argus/inbox/` and `prototype/data/argus/` quote run words — they are git-ignored; keep it so.
- Never start a server with `SPINE_QA_VENDORS_ONLY=1`. Logins, phones, codes and private addresses never go in a
  brief, a test, a file or a log.
