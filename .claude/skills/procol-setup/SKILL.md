---
name: procol-setup
description: Everything a tester does so a Procol test case can run — the company, environment and login; products, locations, units; users, roles, teams and a second person; company and template settings (including hidden ones); templates and PO forms; approval workflows that end on a QA person; QA vendors and vendor codes; the starting event / PR / PO / contract state; support-console steps — as recipes, with the rules that never bend. Use before running any sheet or case by hand or through spine ("set up for this case", "why is this blocked", "what does this case need", "add a company", "make a QA approver", "switch this setting", "build this start state"), and when writing or reading the needs resolver (prototype/src/checks/needs.ts).
---

# Procol set-up — what a case needs before step 1, and how to give it

Every feature tested by hand in Oct–Dec 2026 ended with cases that could not run because the **set-up** a tester does
before step 1 was missing (the eight runs in `references/companies.md` §"Why this skill"). This skill writes each set-up
down once, as a recipe, so a Claude session running a sheet by hand and spine's runner do the same thing the same way.

Two readers:
- **A Claude session** (Claude Code, the in-app browser, Claude in Chrome) running cases by hand: follow the loop
  below and the recipe for each need.
- **spine's needs resolver** (`prototype/src/checks/needs.ts`, Day 2 — not built yet): reads
  `prototype/knowledge/setup/recipes.json` (the same recipes as data) and the company snapshot, and sorts every need
  into already there / can build / needs a yes / impossible here / manual. **When a recipe changes, the JSON and the
  reference change in the same commit.**

## The nine kinds of need

| # | Kind | Reference |
|---|---|---|
| 1 | the right company and environment, signed in as the right user | `companies.md`, `sign-in.md` |
| 2 | a product, location, unit, variant or product code in the right state | `products.md` |
| 3 | a user with the right role / team / designation / permission; sometimes a second one at the same time — on a company with role-based permissions (action keys, e.g. Jindal) use the `perm_*` tools | `users-roles.md`, `other-people.md`, `roles-permissions.md` |
| 4 | a company setting, sometimes a hidden one only Procol staff can switch | `settings.md` |
| 5 | the right template, or a template setting (tie bid, lock quote, multi-currency, PO forms…) | `templates.md` |
| 6 | an approval workflow that exists, applies, and ends on a QA person | `workflows.md` |
| 7 | a vendor (any the company already has; QA only if ready) that can be invited, sign in, bid, and has a vendor code where POs need one | `vendors.md` |
| 8 | a starting situation (an event in a state, a PR line, a PO, a contract, an amendment…) | `start-states.md` |
| 9 | a step on the support console (Update PO Status, Manage Templates, hidden settings, company switch) | `console.md` |

## The loop (before any case runs — on upload of a PRD or sheet, and again per case)

1. **Where** — the company and environment (Home's company search; add by id; read its snapshot). If the company is not
   approved for the kind of change a case needs, say so now, not at case 40. → `companies.md`
2. **Who** — the login (`buyerUserId`), then every other person the cases name (approver, second buyer, member,
   vendor A/B, share target) → the identity vault (`prototype/data/qa-identities.json`). Missing people → ONE
   question with the exact list ("I need a QA approver on DLF; may I create qa_dlf_approver@example.com and put it in
   the Testing team as member?"). → `users-roles.md`, `sign-in.md`
3. **Needs per case** — read Pre-conditions, Configs Needed, Test Data, User Role, Portal and the steps; list needs of
   the nine kinds with the REAL key / template / workflow / record each one means (`recipes.json` `words`). A need the
   words do not map to a real thing goes **back to the writer** ("no setting clearly means 'po approval absent' — it
   is an approval workflow"), counted separately.
4. **Already there?** — compare with the snapshot and one live read. Switch nothing that already matches.
5. **Can build** → run the recipe, log it, read it back, remember what to put back. Group cases with the same needs:
   switch once, run them together, restore once (one-at-a-time lane for anything company-wide).
6. **Needs a yes** → one question per topic per run, in plain words, naming the recipe and the restore ("Switch
   `is_tie_bid_allowed` = No on Buy Template 2804 for TIE-003…007, then back to Yes?"). No answer in the waiting time →
   those cases wait, the run goes on.
7. **Impossible here** → Blocked with ONE sentence: what is needed, who can give it, on which company it would work
   ("needs a PO that is not active; M3M has no goods receipt; works on GMMCO or a company with GRN").
8. **Manual by nature** → "For a person to check", listed up front, never discovered after the run. → `other-people.md`
9. **After the run** — everything switched is restored and proved; every record made is listed; everything learnt (a
   product's real code, a workflow's applicability, a setting's effect, a label) is stored (`prototype/data/learned/*`,
   `recipes.json` grows — only with words that really appeared in a case or PRD).

## Verdict words

Pass · Fail · **Set-up did not work** (the start state could not be built or read back as the case says — never a
Fail) · **Blocked** (always with the one sentence) · **Send back to the writer** (the case's words name nothing real —
counted on the writer's side) · **For a person to check**. "Couldn't tell" is retired for set-up reasons.

## Rules that never bend

- **QA records only**: titles with the QA tag, `qa_…@example.com` users and vendors named `QA_Platform …` / `QA SER …`.
  Nothing sent to a real person. Never sign in as a real person. Never type a shared or colleague's login code. Never
  print, log, screenshot or commit a code, token, phone or password.
- **Settings**: compare first; approved companies without a yes (`prototype/config/qa-workspaces.json`, PROCOL DEMO
  198678 by default); every other company with the tester's yes for THIS run; **always restored** (also after a crash:
  `setting-pending.json` is undone at start-up); hidden ones only through a Procol staff session the tester opened.
- **Templates, workflows, teams, users**: our own QA copies only. A change to a client's own needs a yes for that one
  change. Never re-enable anything someone switched off.
- **Database**: SELECT only. `procol-backend`, `procol-client-dashboard`: read only. Each company's "not ours" records
  (`companies.md`) are never acted on.
- **Vendors**: use any vendor the company already has. A QA vendor is fine when one is ready, but never required —
  a missing QA vendor is never a reason to stop or mark a case Blocked (tester, 16 Dec 2026). Prefer a vendor that can
  sign in and has a vendor code where POs need one. Read the event's audience after publish and note which vendors were used.
- **The repo is public**: no `.env`, `.auth`, run data, findings, xlsx, ticket text or bug text in a commit
  (`git diff --cached --name-only` before every commit).
- **Model budget** is weekly and shared: the resolver works from the snapshot and `recipes.json`, not one model call
  per need. Default model GPT-6 Sol; GPT-6 Astra only with Aanya's yes for that decision.
- **One browser slot per lane**; never a broad kill; never restart a server with a run on it.
- **When the VPN, the DB, the model or the app blocks you**: say so and wait. Never fill the gap with a guess.

## Where everything is

| What | Where |
|---|---|
| The recipes (data) | `prototype/knowledge/setup/recipes.json` (canonical; `references/recipes.json` points to it) |
| Approved companies | `prototype/config/qa-workspaces.json` (`buyerUserId`, `settings`, `qaVendorsOnly`) |
| Identity vault | `prototype/data/qa-identities.json` (git-ignored; companyId, key, plays, userId, email, name) |
| Saved places + snapshot | `prototype/data/env-profiles.json`; `prototype/src/session/environment.ts` (`UAT_COMPANIES`, `runEnvironmentStep`) |
| Settings code | `prototype/src/checks/companySettings.ts` (`settingsCatalog`, `nearestSettingKey`, `withSettings`, `restorePendingSettings`, `knownTestCompany`) |
| Users / second person | `prototype/src/checks/qaIdentities.ts`, `prototype/scripts/qa-users.ts`, `prototype/scripts/ipa-setup.ts`, `prototype/src/checks/actors.ts` |
| QA vendors | `prototype/src/checks/matrixVendors.ts`, `prototype/src/checks/eventVendors.ts` |
| Start states | `prototype/src/ui/uiSetup.ts` (`UiState`, `buildUiState`), `prototype/src/checks/eventJourney.ts`, `prototype/src/ui/stateRecipe.ts` + `setupReadBack.ts` (read-back) |
| Which app a call belongs to | `prototype/src/checks/appAccess.ts` |
| Login codes | `procol test/src/auth/uatOtp.ts`; sign-in page `procol-ui-tests/src/pages/LoginPage.ts` |
| Asking and blocks | `prototype/src/checks/runAsks.ts`, `runBlocks.ts` |
| The method around it | `.claude/skills/procol-qa/` (understand, write, execute, gap backlog) |

Scripts named "on demo since 8 Dec" were gathered by Animesh into `prototype/scripts/` (incl. `poa/`) and
`procol-ui-tests/scripts/` (incl. `poa/`); "on `learn`" ones are read with `git show spine/learn:<path>`; two
(`_cfg.ts`, `_sbx-login.ts`) are on no branch yet. They are folded into `prototype/scripts/setup/` (each keeping its
name in its header) as the resolver's build steps need them (Days 3–5).

## References

`companies.md` · `sign-in.md` · `products.md` · `users-roles.md` · `roles-permissions.md` · `settings.md` · `templates.md` · `workflows.md` ·
`vendors.md` · `start-states.md` · `console.md` · `other-people.md` · `recipes.json`

Every recipe uses one shape:

```
### <the need, in the words a case uses>
When a case needs it    the words that mean it
Read first              how to tell whether it is already there (API / DB read / the screen)
Where it lives          company setting / template setting / workflow / user / record — the real key or screen name
How to do it            the screen path in Procol's words, and the API call the screen makes, with the body shape
Needs a yes?            none / the tester's yes for this run / a Procol staff login / never
Put back                how it is restored after the case, and what proves it
Traps                   what went wrong before (dated, with the event or company)
Code                    the spine file / script that does it today (or "none yet")
```
