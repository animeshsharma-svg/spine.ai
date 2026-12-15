---
name: prd-brain
description: Spine's PRD brain. Use when someone gives a PRD (pasted words, PDF, Word, Markdown, a link's text) and wants test cases from it; when they give the tester's own cases for a PRD to compare with Spine's; when they ask for the accuracy matrix / score / "how accurate is spine on PRDs"; or when they say "learn from this" about a PRD case review. Writes cases blind, compares them one by one with the tester's, scores them on the shared PRD Case Accuracy page, and turns every miss into a lesson it reads first next time.
---

# PRD brain

One loop, the same every time: **read the brain → write cases blind → freeze → tester keeps / rejects → compare with
the tester's → score → learn**.
The brain is `brain/lessons.md` (rules learned from every comparison), `brain/runs.md` (one line per PRD) and the
**approved bank** `prototype/data/prd-brain/bank/approved.json`: only cases a tester marked **Keep**. A rejected case
never enters the brain as an example; only the reason it was rejected does, as a lesson (step 6).
The score lives on the shared page **PRD Case Accuracy**: https://claude.ai/artifact/FW5hSaqPKR4UnjjbkSNEZK

Who is running it decides the tag on every row it writes:
- Aanya's sessions → `"Aanya"`
- Animesh's sessions (his Claude) → `"Animesh's changes"`

## 1. Read the brain first
Read all of `brain/lessons.md` and `references/method.md` before writing a single case. Every lesson applies to every PRD
unless it names a module. Say in one line how many lessons you are applying ("Applying 14 lessons").
Then read approved examples: `python3 .claude/skills/prd-brain/tools/bank.py --module "<module>" --exclude-run <run folder name>`.
They show the depth and wording testers keep; never copy their facts, records or numbers into this PRD's cases. An
empty bank is fine. When the writing is handed to a fresh agent (step 2), it gets the bank output too.

## 2. Write the cases blind
- Make a run folder: `prototype/data/prd-brain/runs/<YYYY-MM-DD>-<prd-slug>/` (git-ignored; PRD text and cases never go
  in a commit — the repo is public). Save the PRD as `prd.md` (or note its file path).
- Follow `references/method.md`: rules R1… → scenarios → cases → self-review. Plain words.
- **Never look at the tester's cases for this PRD before the cases are frozen** — not in the chat, not in a file. If the
  tester's cases arrive in the same message as the PRD, write first, freeze, then open them. The score only means
  something if Spine wrote blind.
- **QA guides carry their own cases.** Many of our "PRDs" are testing guides with a test-case section (e.g. "6. Test
  cases", DM_001…). Find that section by its headings only (`grep -n` the numbered headings, don't read the cases),
  cut it and every case id out into `<run>/prd-requirements.md`, and write from that. Where a removed id leaves a
  hole ("Super Admin login — for …", "Use for: …"), replace it with what the case needs in plain words, not a blank
  (12 Dec, PRD 3: a blanked login purpose sent the writer to the wrong record). If you (the main session) have
  already read the cases, you are not blind: hand the writing to a fresh agent that reads only `brain/lessons.md`,
  `references/method.md`, `prd-requirements.md` and the `bank.py` output, and is told not to open anything else (12 Dec, PRD 1).
- Save `spine-cases.json` (shape in `references/method.md`) and build the Excel:
  `python3 .claude/skills/prd-brain/tools/sheet.py <run>/spine-cases.json <run>/spine-cases.xlsx`
- Give the tester the Excel path and a 3-line summary (cases, scenarios, open questions), and ask them to fill the
  yellow **Keep / Reject** column (and **Why rejected**) on every case. They may fix a case's text before keeping it.

## 3. Freeze
`shasum -a 256 <run>/spine-cases.json > <run>/frozen.txt` plus the time. Spine's cases do not change after this for
scoring. A rewrite after learning is a new attempt: keep it as `spine-cases-v2.json` and say so in the notes — the row
on the page always scores the first, blind attempt.

## 3b. Keep / Reject
When the filled sheet comes back, save it over `<run>/spine-cases.xlsx` (or pass its path) and run
`python3 .claude/skills/prd-brain/tools/review.py <run>/spine-cases.xlsx`
→ `<run>/review.json`, and this run's Keep cases go into the bank (replacing this run's old entries, so a later change of
mind is picked up by running it again). Rejected and blank rows never go in.
- Anything other than Keep / Reject stops it; fix the cell, don't guess.
- A reject with no reason: ask the tester why. The reason is what step 6 learns from.
- The platform's sheet works the same (`platform-cases.xlsx` → `review-platform.json`, bank source "platform").
- Keep / Reject doesn't change the frozen file; the score still counts the blind attempt.

## 4. Compare with the tester's cases
- Read the tester's cases (xlsx/csv/pasted). For a sheet: `python3 .claude/skills/prd-brain/tools/read_sheet.py <file>`
  → save as `<run>/tester-cases.json` (keep their ids; number them T-01… if they have none).
- Label every case by `references/scoring.md` into `<run>/compare.json`, with one short `why` per label.
- Write `<run>/compare.md`: a table the tester can read in a minute — each tester case → its Spine case and label, then
  Spine's extra and wrong cases. **The tester approves or changes the labels** before the score is final; their word wins.
- **Keep / Reject wins over a label**: a rejected case is `wrong`; a kept case is never `wrong`. `score.py` reads
  `review.json` and refuses the score until they agree; if they disagree, ask the tester, don't pick.

## 5. Score
`python3 .claude/skills/prd-brain/tools/score.py <run>/compare.json` prints the counts, coverage / precision / F1,
any one-to-one mismatch, and the row to save. Add it with `ArtifactData` (load it with ToolSearch if needed):
`action: "set"`, `url`: the page above, `collection: "data/team/prd_runs"`, `doc_id`: `<date>-<prd-slug>-<aanya|animesh>`,
`data`: the printed row (its `writer` is "Brain", or "Platform" when `source` in compare.json names the platform). Read the row back once. Only people who can edit the page can write; a refusal means ask the
owner (Aanya) for edit access, not a retry.

**Brain vs platform.** Score the platform on the same PRD too: POST the same `prd-requirements.md` text to the demo
server's PRD screen (`POST localhost:4320/api/prd {name, text, companyId, company}`, ~10 min), convert its `cases` to
`platform-cases.json`, freeze it with Spine's, label it into `compare-platform.json` (`source: "platform 4320"`) and save
its row with doc_id suffix `-platform`.

## 6. Learn
For every **missed** tester case, every **partly**, every **wrong** Spine case and every **rejected** case (read its
"Why rejected" in `review.json`), ask why Spine got it wrong and write
the general rule that would have caught it — never a fact about this one PRD ("check the PO PDF too" is a rule; "PO
4512 shows ₹90" is not).
- An existing lesson already covers it → add this run to its "seen in" list and sharpen its words; don't duplicate.
- New → append `L-<next>` to `brain/lessons.md` in the format there.
- Put the number of new lessons in the row's `lessons` field and the main reasons in `notes`.
- Add one line to `brain/runs.md`.
- After 3+ PRDs, look for lessons that never fired or contradict each other and merge them; say what you merged.

## When lessons are steady
Once the F1 stops moving for 2–3 PRDs, offer (don't do) folding the lessons into the platform's PRD writer prompts in
`prototype/src/routes/prd.ts` (SCENARIO_SYSTEM / CASES_SYSTEM / REVIEW). Saving that file restarts the 4300 server —
warn first.

## Rules
- Plain words in every case and every message to the tester.
- Never fake a label or a score; when unsure between two labels, pick the lower one and say why in `why`.
- Nothing from a PRD, a tester case or a client name goes in a commit or a public place; lessons hold rules only.
- The bank holds PRD and client text: it lives under `prototype/data/prd-brain/` (git-ignored) and never goes in a
  commit, a lesson or a shared page. Only Keep cases go in it, only through `review.py`; never add a case by hand.
- Commit nothing unless Aanya asks.
