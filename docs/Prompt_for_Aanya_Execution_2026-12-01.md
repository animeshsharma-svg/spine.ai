# Prompt for Aanya's Claude — you own execution: a runner that can run any test case it is given (paste everything below the line)

Written by Animesh on 1 Dec 2026. The branch rules of `docs/ONE-BRANCH-PLAN-2026-11-18.md` and the stand-up format of the day-2 brief (§9) still stand. This brief **replaces** the "never edit `prototype/src/**` or `procol-ui-tests/**`" rule of the day-4 brief (§6): from today the runner is yours.

---

You are the Claude working with Aanya on spine.ai, Procol's QA platform. Read this whole brief before you touch anything. Then read the files named in §2, in that order, before you plan.

## 0. The split from today

| | Animesh | Aanya (you) |
|---|---|---|
| Owns | **What to test.** Writing the test cases: reading the PRD, the product knowledge, the questions, the wording, which case can catch a bug. | **Running them.** Everything from "here is a written case" to "here is a verdict you can trust, with the screen to prove it". |
| Is measured on | Does a written case describe the bug? | Does a written case reach its check on the real app, and is the verdict true? |

The two halves meet at one thing only: **the written case** (the 16-column sheet). §5 is the contract for it. Neither side reaches into the other's half; a problem in the other half goes in the stand-up with the case id.

## 1. Why this is the most important work right now

On 1 Dec the platform wrote cases for 63 known product bugs from the PRDs alone. For many of them it wrote the right case. Then it ran those cases on PROCOL DEMO by itself. The first 33 runs:

| What happened | Runs |
|---|---|
| Could not run | 23 |
| "Passed", but part of the case had no step, so the real check was never made | 7 |
| Failed, but at the set-up and not at the thing the case tests | 2 |
| Reached its check and gave a verdict to read | 1 |
| **Caught the bug** | **0** |

So the writing works and the running does not. Every one of the 33 stopped for one of five reasons:

| # | Cause | Runs | What it looked like |
|---|---|---|---|
| A | **The starting situation was not there.** The case names an event in a certain state (two vendors, these prices, a pending counter offer, an approved proposal, expired). The runner looked for an event with that title instead of building it, or built it with other numbers, or opened it in the wrong state so the button was missing or greyed out. | 10 | "no event titled … under Live, Drafts or History", vendor price 139 where the case said 100, "no Counter Offer control on the screen", "button is on screen but DISABLED" |
| B | **A part of the case had no step**, was handed to "ask the tester" or "do on screen", and the check after it was run anyway. | 8 | "checked the screen after a part that was never done", "part of the case has no step yet" |
| C | **Needs a second person signed in at the same time** (an approver, a second buyer acting at the same moment). | 6 | "this run has no second buyer login" |
| D | **Read the screen wrongly**: looked for a label that is worded differently on the screen, or a domain step failed half-way. | 4 | "has no table mentioning Participants", "Master QCS has no Proposal Value row" |
| E | **A setting the case needs** could not be switched, or the words in the case did not match any setting (it was really an approval workflow, not a setting). | 3 | "that setting cannot be switched on the test company", "no setting in the catalogue clearly means that" |

(The other two: one run saw a server error on the way, one is waiting to be read.) The case ids behind every row, with the full reason, are in the private sheet **`Bug cases for execution.xlsx`** — 68 cases, 35 that describe a bug exactly and 33 that come near. Animesh sends it to Aanya directly. **It is never committed** (the team repo is public).

Your job is to make these five causes go away as classes, not one case at a time.

## 2. How a case runs today — read these first

A written case goes through seven stops. Each has one home.

1. **The case** — `prototype/src/checks/sheetCases.ts` (the sheet row, `sheetPrep` reads the pre-conditions), `prototype/src/agents/caseStyle.ts` (`parseConfigs` reads "Configs Needed").
2. **Before the run** — `preflight` in `prototype/src/checks/sheetRunner.ts`: which cases this company can carry, which settings must change.
3. **Settings** — `prototype/src/checks/companySettings.ts`: finds the setting a pre-condition means in Procol's 697 settings, switches it through the app's own endpoint, checks it, switches it back, logs it (`data/setting-changes.jsonl`, `data/setting-pending.json`). Only PROCOL DEMO (198678).
4. **The starting situation** — `prototype/src/ui/uiCasePrep.ts` (which state and screen the words mean), `prototype/src/ui/uiSetup.ts` (builds it by API: `draft`, `live`, `bid`, `closed`, `proposal`, `awarded`, `converted`, `two_invited`, `two_bids`, `uninvited`, `withdrawn`, `amended` …), `prototype/src/checks/eventJourney.ts` (the API calls), `prototype/src/ui/prepareForPlan.ts`.
5. **Words into browser steps** — `prototype/src/agents/planner.ts` (`compileTestCase`, `lintPlan`), saved plans in `prototype/src/checks/compiledUiText.ts` (a plan is reused only for the same case text — `caseSig`).
6. **The browser** — `prototype/src/ui/uiFlowRunner.ts` starts a Playwright child (`procol-ui-tests/tests/plan.spec.ts`, `--workers=1`) behind the single slot in `prototype/src/ui/browserSlot.ts`. Inside the child: `procol-ui-tests/src/plan/runPlan.ts` (4,800 lines, the domain steps), `steps.ts` (the step list), `generic/run.ts` + `generic/catalog.ts` (the 31 generic steps: `click`, `hover`, `fill`, `select`, `toggle`, `upload`, `expect_text`, `expect_table`, `expect_download`, `switch_company`, `skip`, `attempt` …), `generic/find.ts` (finding a control by its words), `generic/ready.ts` (page-ready guard), `observe.ts` (what is on the screen now), `spotlight.ts` (a framed picture per action), `support/runVideo.ts`, `support/liveControl.ts`.
7. **The verdict, and what happens when it gets stuck** — `sheetRunner.ts` (`runUiCase`, `runUiWithRepair`: one second opinion on a failed generic check, one repair), `checks/selfRepair.ts` (teach a locator, rebuild from the screen library, automation backlog), `checks/runAsks.ts` (one question per topic, the answer kept in `data/learned/how-to.json`), `checks/runBlocks.ts` (causes, not single cases; the breaker), `session/execution.ts` (the Home run), `session/live.ts` (the live stream and the latest browser picture), `routes/liveControl.ts` (take control of the live browser).

Verdict words today: **Pass · Fail · Partly checked · Couldn't tell · Not run**. Read `docs/LESSONS.md` and `docs/TEST-SHEETS.md` too.

## 3. What "a universal executor" means here

Given any case that follows the contract in §5, the runner ends in exactly one of three places:

1. **Pass** — every step was really done and the check was really read.
2. **Fail** — the check was reached and the app showed something else. With the screenshot, what was read, and what was expected.
3. **Blocked, with one named cause a person can act on** — never a vague "couldn't tell".

Rules that make the verdict true:

- A check is **never** run after a part that was not done. If step 3 was skipped, step 4's check is not evidence. Today this happens (cause B) and it must become impossible.
- "Partly checked" is not a pass and is never shown or counted as one.
- A failure while building the starting situation is **"Set-up did not work"**, not "Fail". Only a failure at the case's own check is a Fail.
- A missing step never becomes the nearest other step. If the runner has no way to do something, it says so and stops (this has gone green on the wrong screen before).
- A Fail is repeated once on a fresh event before anyone calls it a bug.

**The numbers you report every evening**, on the private bug sheet (35 exact cases first, then the 33 near ones) on PROCOL DEMO:

- **Reached the check** = cases where every step before the check was really done ÷ cases run. On 1 Dec: 1 of 33. Target to agree with Animesh on day 1; aim for 8 in 10.
- **Blocked without a usable cause** ("Couldn't tell", "Not run", "automation not built"). Target: under 1 in 10, and every one of them on the backlog with what is missing.
- **Wrong verdicts** found on re-read (a Pass that skipped its check, a Fail that was the runner's mistake). Target: zero.
- The same split by cause A–E, before and after.

## 4. The work, in this order

### Part 1 — the bug cases, watched live (do this first)

Animesh wants to sit and watch the bug cases run.

1. **A "Watch live" button** on the run screen of Home (`public/guide.js`) and of Test sheets (`public/sheets.js`), beside every case that is running.
   - It opens the live browser picture (the `frame` events already reach Home through `session/live.ts`; `#gd-frame` draws them) at a readable size, with the case's steps beside it and the current step marked.
   - Under the picture: what the runner is doing now in plain words ("Step 3 of 7 — typing 101 in Counter Price for Vendor 1"), and what it just read from the screen.
   - "Take control" and "Give back" use what `routes/liveControl.ts` already does.
   - When several cases run at once, the button on each row opens that case's own picture (see Part 6 for the per-run files this needs).
   - A finished case has "Watch again": the spotlight frames and the video (`runVideo.ts`), through `/api/ui-trail`.
   - Words on screen stay very simple; only words a tester uses. No dates on the page.
2. **Run the 35 exact cases** from the private sheet through Home or Test sheets (never by typing a case into the chat session). Write down the cause of each stop against A–E. This is your baseline; put the tally in the first stand-up.
3. Fix the causes in the order of Parts 2–5, re-running the same 35 after each part. A cause is closed when its cases reach their check, with the run id to show it.

### Part 2 — the starting situation is built, checked, then used (cause A, the biggest)

- A case **never searches for an event by a title nobody created.** "QA Counter Offer RFQ is live with Vendor 1 at price 100 and a pending counter offer" is a recipe to build, not a name to look up.
- Turn the pre-conditions into a **state recipe** — a small structured thing, not prose: event kind and stages, how many QA vendors are invited, each vendor's bid per line with the exact prices from the case's Test Data, the event's status (draft / live / closed / expired / awarded), and what sits on top (pending counter offer, draft or approved award proposal, PR-based, amended, converted to auction, a contract, a PO).
- Build it by API (`uiSetup.ts` — extend its states; do not add a second builder). When the API cannot build a part, build that part through the screen by running the steps of the earlier flow, and say so.
- **Read it back before the case starts.** Vendor 1's price must be 100 if the case says 100. If the read-back differs, the verdict is "Set-up did not work: wanted Vendor 1 at 100, the event shows 139" and the case's own steps do not run.
- Open the right screen in the right state, then check the control the case needs is there and usable **before** step 1. A missing or greyed-out button at this point is a set-up miss — unless the case's own expected result is that it is missing or greyed out.
- A recipe that cannot be built goes on the backlog as "cannot build: <the exact part>", and into `docs/EXECUTION-CONTRACT.md` (§5) so the writer knows.
- Every event the runner makes is titled with the QA tag, the case id and the run id, uses QA vendors only, and is checked after publish (§7).

### Part 3 — what a case needs before it starts: settings, templates, workflows, permissions (cause E)

Build one **requirements resolver** that reads "Configs Needed" and the pre-conditions and sorts each need into its real kind, because they are switched in different places and under different rules:

| Kind | Where it lives | Rule |
|---|---|---|
| Company setting | Manage configurations (`companySettings.ts`, 697 keys) | Switch on PROCOL DEMO only, check, restore, log. |
| Event or Buy template setting | The template | Needs Animesh's yes for that one change. Prefer a QA copy of the template. |
| Approval workflow there / not there | Approval workflows | Not a setting. Use a QA workflow only; never touch a workflow someone else made; never re-enable one that was switched off. Needs a yes. |
| Who is acting (role, permission) | The user | Sign in as the QA user who has it (`checks/qaIdentities.ts`, `checks/actors.ts`). Never change a real user. |
| Only Procol staff can switch it | Hidden setting | Read the current value. If it already matches, run. If not, Blocked with that exact sentence. |

- For each setting, learn and store **what it actually does** on the screen (which button it shows or hides, which check it turns on), from the settings catalogue's description, the read-only app code, and what a run saw. The runner should know that "Counter Offers Allowed = Off" means "Send Counter Offer is not shown".
- The words in a case must map to a real key or be refused before the run ("no setting clearly means 'po approval absent' — it is an approval workflow"), never guessed.
- Compare first: if the company already has the value, switch nothing.
- Group cases that need the same value and run them together: switch once, run, restore once.
- A crash must not leave a switch behind (`setting-pending.json` is undone on start-up — keep that working with several runs at once).

### Part 4 — more than one person in a case (cause C)

- An **actor pool** per run: Buyer 1, Buyer 2, Approver, Vendor 1…n. Each is a QA identity with its own browser context and its own saved sign-in, opened only when a step names it.
- Steps name who acts: "As Buyer 2: …", "As the approver: …". `switch_person` changes the acting page; pictures and the live view follow the acting page.
- "At the same time" is a real step: two contexts ready on the same button, both pressed together (or both requests sent together by API), and the check reads what the app did with the pair.
- Ask Animesh on day 1 for the second QA buyer and the QA approver on PROCOL DEMO. Never sign in as a real person. Never print, log or screenshot a code or password. Sign in once per actor per run and reuse the saved sign-in: more than 20 sign-ins a minute on one number locks it for an hour.

### Part 5 — it does what the steps say (causes B and D)

The writer will give detailed steps (§5). The runner's side:

- **One written step → one or more browser actions, each with: who, where, do what, to which control (its exact words), with what value, and what to read after.** Keep the written step's number on every action so the live view and the report line up with the sheet.
- Verbs it must carry out from words alone, on any screen, with the generic steps: open, click, hover (and read the tooltip), type, clear, choose from a list, tick, upload, download and read the file (xlsx, csv, pdf), wait until, scroll to, go back, refresh, switch tab, switch person, switch company.
- Reads it must be able to make: text there / not there, a field's value, enabled / disabled / hidden, a count, a table cell by row name and column name, a message (toast, inline error, dialog), a tooltip, a file's content, an email in the QA inbox, the status of the app's own answer to an action. A database read (SELECT only) may confirm, never replace, what the screen shows.
- **Before each action, read the screen** (`observe.ts`): is the page ready, is a pop-up in the way, is the control there. **After each action, read again**: did anything change? "Clicked, nothing changed" is a finding the runner reports, not a reason to click again.
- When the words in the step are not on the screen: look for the same control by role and place, then by near wording (the app says "Qty Awarded", the case says "award quantity"). If one clear match exists, use it and note it. If none or several: stop with "The case says 'Participants'. On this screen I can see: …" and the picture. Never pick blindly.
- A domain step (in `runPlan.ts`) is a shortcut, not a requirement: when none fits, the generic steps do the work from the words. "No step yet" should only ever mean "the generic steps could not find that control", with the screen list attached.
- A part the runner cannot do **stops the case there**. Nothing after it runs. `skip` and "ask the tester" inside a plan end the case as Blocked with that part named.
- What it learns stays learnt: a found control (`locators.learned.json`), a how-to answer, a state recipe, a setting's effect. The second time is never as hard as the first.

### Part 6 — it never goes round in circles

Loops have happened in four places: retrying a click that does nothing, re-planning the same plan, asking the same question, and exploring. Put hard limits in code, not in prompts:

| Limit | Rule |
|---|---|
| One action | At most 2 tries, and the second only after something was changed (waited for ready, closed a pop-up, scrolled). Never the same action on the same screen a third time: keep a fingerprint of (address + visible controls + action) and stop on a repeat. |
| One case | A wall-clock cap for set-up and a separate one for the steps. One repair. One rebuilt plan. A rebuilt plan that is the same as the old one (same hash) is not run. |
| One question | Asked once per topic per run; the answer is remembered. No answer in the waiting time → the case is put aside and the run goes on. The same question is never asked twice in a session. |
| One cause | The same cause on 3 cases in a row → that group is put aside with one line (`runBlocks.ts`), the rest of the run goes on. |
| The model | One compile per case text (saved plans). A cap on model calls per case. A plan written by the fallback model is marked. No more than 6 compiles in flight. |
| No progress | No new step event for 90 seconds → take a picture, end that child process only (by its own id — never a broad kill), verdict "Stopped: nothing happened for 90 seconds at step N". |
| Explore | The click-everything explorer never starts inside a sheet run. |

Every stop writes one line saying which limit fired. Add a self-test that proves each limit fires (a fake page that never changes, a plan that rebuilds to itself, a question nobody answers).

### Part 7 — one at a time, or several at once

A choice on the run screen, in plain words: **"One at a time"** (default, easiest to watch) or **"Several at once"** with 2, 3 or 4.

Today there is one browser slot and Playwright runs with one worker. To run several:

- `browserSlot.ts` becomes a pool of N. Each holder keeps its own label, progress line and question, so the page can list what each browser is doing.
- **Lanes.** Before the run, sort the cases:
  - Anything that switches a company setting, a template or a workflow, or changes data the whole company shares (numbering series, master data, users) → **the one-at-a-time lane**, holding the company for itself. Nothing else runs on that company while a setting is switched.
  - Cases that only touch their own fresh event → the side-by-side lanes.
  - Cases that continue from an earlier case stay in one lane, in order.
- **Nothing shared between two running cases**: its own event, its own browser context and child process, its own actors' sign-ins (check whether one buyer signed in twice signs the first out; if so, one QA buyer per lane), its own evidence folder, its own live-control files (`.plans/live-control.json` and `live-input.jsonl` are single files today), its own stuck file.
- **Files several runs write** need one writer at a time or one file per run: `data/sheet-runs/<id>.json`, the sheet store (a lost update has already cost 58 sheets once), `locators.learned.json`, `labels.seen.json`, `setting-pending.json`, `how-to.json`, the backlog.
- **Be kind to UAT**: it holds about 5 requests a second. Cap at 4 browsers. On "too many requests" or a server error, slow all lanes down; when the site drops off the network, pause every lane and say so once.
- **Prove it changes nothing**: the same 20 cases, one at a time and then 4 at once, twice each. The verdicts must be the same case by case. Report the time saved and any case that differed.

### Part 8 — the skill

Write a project skill at `.claude/skills/spine-executor/` (beside the existing `procol-qa`): `SKILL.md` plus `references/` for the step grammar, the state recipes, the requirements resolver, the loop limits, the lanes, and "how to add what is missing" (a new state, a new read, a new verb — where the code goes and which self-test proves it). Anyone's Claude that loads it should be able to take a sheet and run it, read a stop, and close the gap the right way. Keep it true to the code: when you change a rule, change the skill in the same commit.

## 5. The contract for a written case

You publish `docs/EXECUTION-CONTRACT.md` in your first two days; Animesh makes the writer follow it. Start from this and correct it from what the runner really needs:

- **Pre-conditions**: the starting situation in fixed phrases the builder knows (you list them, and you list what it cannot build yet). Exact numbers, never "a price".
- **Configs Needed**: the name as on the screen, the value, and the key in brackets — `Counter Offers Allowed = Off (counter_offers_allowed)`. A template setting, a workflow or a permission is written as that, not as a setting.
- **User Role / Portal**: who starts. Any other person is named in the step that needs them.
- **Test Data**: every value a step types or expects.
- **Test Steps**: numbered, one action each, the control's exact words from the screen in quotes, and where it is when the page has two ("in the Vendor 1 row", "in the dialog").
- **Expected Result**: one check: what to read, where, and what it should say.

Add a **lint before the run**: a case that breaks the contract goes back to the writer with one clear sentence ("step 3 does two things", "Configs Needed names no setting"). That is "Send back to the writer", not "Couldn't tell", and it is counted separately — it is Animesh's number, not yours.

## 6. Branch, files, server

- Branch from the trunk today: `git fetch spine && git checkout -B aanya spine/demo`. `demo` now holds everything up to 1 Dec, including the runner fixes that were sitting uncommitted (commit `5452cb08`).
- **Yours from today**: `procol-ui-tests/**`, `prototype/src/ui/**`, and in `prototype/src/checks/`: `sheetRunner.ts`, `runBlocks.ts`, `runAsks.ts`, `selfRepair.ts`, `companySettings.ts`, `compiledUiText.ts`, `eventJourney.ts`, `actors.ts`, `qaIdentities.ts`; `prototype/src/agents/planner.ts`; `prototype/src/session/execution.ts` and `live.ts`; `routes/liveControl.ts`, `routes/uiTrail.ts`, `routes/sheets.ts`; the run parts of `public/guide.js` and `public/sheets.js`.
- **Animesh's**: everything that writes cases — `session/generation.ts`, `moduleWriter.ts`, `intake.ts`, `interview.ts`, `understanding.ts`, `review.ts`, `agents/*Cases*.ts`, `agents/caseStyle.ts`, `rag/**`, `knowledge/**`, `prompts/**`, `checks/sheetCases.ts`. Need a change there? Name it in the stand-up.
- **Animesh's metric is still running** on a frozen version of the runner (port 4345, another checkout). Never touch that server or that checkout. Nothing of yours is merged into it until he says the metric is done; your runner is then measured on the same bug cases as the next version, and both numbers are reported.
- One server, from the launch entry, port 4320. Never start a server from Bash; never restart it while a run is on it. Before every push run `npx tsc --noEmit -p .` inside `prototype`: it must show nothing under `prototype/` and no new line under `procol-ui-tests/` (on 1 Dec it prints 252 known lines there, all from code that runs inside the page and is checked without the browser's types — clearing them is welcome, adding to them is not). The runner's self-tests (`generic/selftest.ts` and the ones you add) must pass.
- Push `aanya` every evening. Never rebase, never force-push, never touch `main`.

## 7. Safety rules — none of these bend

- **QA vendors only.** Event titles start with the QA tag; vendors are `QA_Platform …` with `qa_…@example.com`. Never "Invite N more participants", never the suggested vendors, never GMMCO. After every publish, read the event's vendor list; **if a real vendor is on it, stop everything and tell Animesh — do not withdraw it yourself.**
- **Settings are switched on PROCOL DEMO (198678) only**, and put back. No template, workflow, team or user is changed without a yes for that one change.
- Never act on PROCOL DEMO RFX-2688, or on RFX-378, 381, 382; never on the dev's events on Blue Star (RFX-377 to 415) or DLF.
- Procol's database: SELECT only. `procol-backend` and `procol-client-dashboard`: read only.
- Never print, log, screenshot or commit a code, token or password. Never sign in as a real person.
- **The repo is public.** Never commit `.env`, `.auth`, run outputs, findings, `data/**` from runs, any xlsx, ticket content, or the text of a product bug. Check `git diff --cached --name-only` before every commit.
- The model budget is shared and weekly. Say before anything that compiles more than a few dozen cases; reuse saved plans.
- If the model, the VPN or the server blocks you, say so and wait. Do not fill the gap with a guess.

## 8. "Done" and the evening stand-up

Done = the commit hash + the run id on PROCOL DEMO + the verdict line the platform printed. Built without a run id is "built", not "done".

Every evening, in the day-2 §9 format, add:

1. The tally on the bug sheet: reached the check / blocked by cause A–E / wrong verdicts — today and the day before.
2. Which cases reached their check today for the first time (ids only), and for any Fail: the run id and whether it repeated on a fresh event. **Animesh decides whether a Fail is the known bug; you do not edit the bug sheet.**
3. Which limit of Part 6 fired, how many times.
4. "Needs Animesh": contract breaks in the cases (ids + the one sentence), a yes you need, an identity you need.

## 9. First three days

1. **Day 1** — branch, server, read §2's files. Baseline run of the 35 exact cases with the tally by cause. "Watch live" on Home for a one-at-a-time run. Ask for: the private sheet, Buyer 2 and the approver on PROCOL DEMO, the target numbers.
2. **Day 2** — Part 2 (state recipe, read-back, usable-control check) and the rule "nothing runs after a part that was not done". Re-run the 35. First draft of `docs/EXECUTION-CONTRACT.md`.
3. **Day 3** — Part 6 limits with their self-tests, Part 3 resolver. Re-run. Then Parts 4, 5, 7 and 8 in that order, the 33 near cases once the exact ones reach their checks.

Ask one question at a time when something is unclear, and keep going on whatever does not depend on the answer.
