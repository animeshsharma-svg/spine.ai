---
name: procol-execute
description: Run a Procol test-case sheet end to end and never stay stuck — intake, environment check, set-up of every need, chains of start states built through the API, each case run (screen or the screen's own requests), fair verdicts with controls, live Google Sheet results, house-layout bugs, retests, clean-up and the report. Use whenever Animesh says "run / execute / retest these cases", gives a sheet or PRD with a company, asks "why is this blocked", or asks to make spine's runner do execution.
---

# Procol execution

The whole method is in **`/Users/animesh/Desktop/procol-rca-wt/docs/Execution_Playbook_2026-12-12.md`** — read it fully
before the first action of a run. It works together with two skills:
- `procol-setup` — the nine kinds of need and their recipes (what a case needs before step 1);
- `procol-qa` — understand, write, run, judge, report, close the automation gap.
- recipes for screens and requests that fight you, in `/Users/animesh/Desktop/procol-rca-wt/agents/recipes/`:
  `template-crud.md` (templates, dropdown lists, multi-select), `event-screens-bid-counter-offer.md` (create screen,
  vendor quote grid, counter offer drawer, settings that look like bugs), `security-checks.md`,
  `helper-scripts.md` — ready helpers earlier runs wrote (`agents/recipes/helpers/`): sign anyone in with no SMS,
  send / record-then-swap a request, read the test mailbox, "can this person act?", vendor sign-up + full onboarding
  form fill, bulk-upload sheet, PR Add PO & Close, publish (open tender unticked), field pictures, sheet results in
  blocks, pictures into sheet cells, ask spine to route a sheet. Reach for these BEFORE writing a new script; a new
  helper that will be needed again goes there too (no fixed paths, ids or secrets; private values in local.env).
  Agents with no shell (spine's Home case agent) get the same helpers as procol tools: helper_signin, can_act,
  mail_search / mail_open, vendor_signup, vendor_form / vendor_form_read, start_onboarding, vendor_bulk_sheet, screen_snippet.

Never-bend rules (full list in the playbook §3): only our own records above a recorded baseline; approve ONLY by the
task's `item_uuid`; vendors: any vendor the company already has (a QA vendor only if one is ready; a missing QA vendor is never a reason to stop); never type OTPs/codes or print tokens; database SELECT only; backend and dashboard
repos read-only; settings compared, switched, tested, restored and the restore proved; never edit a running bash script;
one question per topic, only for the cases the playbook names; write results live into the tester's sheet in screen
words; a Fail needs a fresh record and a control; commit and push nothing unless asked.

Loop per sheet: A intake → B environment (API, front end speed, DB, is the fix deployed) → C understand → D needs and
set-up → E plan chains → F build (API first) → G run each case → H judge, record, file bugs with a control →
I retest → J clean up → K learn (memory) → L report (mistakes first).

## The team (when the run is more than a few cases)
You are the LEAD. The team, the tools and the loop are in
**`/Users/animesh/Desktop/procol-rca-wt/docs/Execution_Agents_2026-12-12.md`** (§5 is the lead prompt):
`procol-executor` runs batches (1, at most 2 on independent chains) with the `procol` and `browser` MCP tools;
`procol-watcher` audits each batch read-only and returns a fix list; you apply the fixes (scripts, `procol-mcp/server.ts`,
recipes, prompts), log them in `agents/IMPROVEMENTS.md`, and re-run. Passed screen cases → `playwright-test-generator`
into `agents/pw-regression/tests/<feature>/`; `playwright-test-healer` repairs locators only, never expectations.
The case and the PRD are the oracle; code is read only to know how to drive the screens.

## Permission module runs (role-based "action keys" — Jindal and any company with `role_based_permission_module` on)
Read `procol-setup/references/roles-permissions.md` first (the model, Jindal's users and QA set-up, the method for the
dev test plan's five sections, judging, traps). Use the procol MCP permission tools — they are the calls Claude made by
hand on 10 Dec, with the guards built in: `perm_start` (baseline + roles snapshot) → `perm_whois` / `perm_signin` (any
user, no SMS) → build our own "QA …" records → `perm_change` on the QA role / QA user / QA team only (each with its undo)
→ `perm_probe` (ready probe per key, says "blocked by the key" vs "blocked by another rule") / `perm_call` (any request as
any user, before/after SQL) / `perm_screen` (the browser as that user on the company's screen) → `perm_restore` at the
end. A change to a REAL role or person (e.g. granting `workspace.access` to role_buyer) needs Animesh's yes written into
`agents/approved-for-roles.json`. Kick-off prompt: `procol-rca-wt/docs/Prompt_Permission_V2_Run_2026-12-18.md`.

