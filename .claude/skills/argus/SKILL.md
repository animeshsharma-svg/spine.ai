---
name: argus
description: Work Argus's inbox — the platform issues Aanya sent to Claude Code from the Argus eye (top-right of spine.ai). Use when she says "/argus", "check Argus", "fix what Argus sent", or names an ARG-XXXXX issue. Reads docs/argus/inbox/, fixes the root cause in spine.ai, records the lesson, and marks the issue fix-ready so Argus can verify it on the next runs.
---

# Argus — fix what the watcher found

Argus watches every run spine.ai makes (browser, API, PO), groups failures that repeat, and
asks Aanya whose problem each one is. Only issues she places as **Platform problem** and sends
with **Send to Claude Code** arrive here, as one brief per issue in `docs/argus/inbox/ARG-XXXXX.md`.

## Steps

1. `cd prototype && npx tsx scripts/argus.ts inbox` — what's waiting (`Came back` ones first:
   a fix that didn't hold).
2. Read the brief. It has the run words, evidence (run records, screenshots under
   `procol-ui-tests/evidence/<runId>/`), the files that name the step, and Aanya's note.
   `npx tsx scripts/argus.ts show ARG-XXXXX` gives every run.
3. Find the ROOT cause. Fix it for every case like this one — never special-case the run,
   the client or the event in the brief. Follow `docs/LESSONS.md`.
4. Prove it: add or extend a unit test (`scripts/*-unit-tests.ts` or `npm run ci:unit`), and
   dry-compile a similar prompt when the fix touches planning.
5. One line in `docs/LESSONS.md`: what went wrong, the rule now.
6. `npx tsx scripts/argus.ts fix-ready ARG-XXXXX "<what changed, one line>"`.
   Argus then watches: 3 runs passing that step → **Verified**; seen again → **Came back**.

## Rules

- Aanya is in the loop. Brief unclear, or the fix needs a product decision → ask her; don't guess.
- A Procol bug is not a platform fix: if the evidence shows Procol is wrong, say so and leave
  the issue for her to move to "Procol bug" — don't bend the platform around it.
- Don't commit unless she asks. Batch `src/` edits and warn before a restart: a server restart
  stops runs in progress.
- Never start a server with `SPINE_QA_VENDORS_ONLY=1`. Logins, phones and codes never go in a brief,
  a test or a log.
