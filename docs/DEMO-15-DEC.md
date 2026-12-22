# spine.ai demo — 15 Dec

Three parts, about 15 minutes. Server `localhost:4320`, company **PROCOL DEMO**, environment **UAT**.

## Before you start (10 min before)

1. 4320 is running (Terminal shows `spine.ai — Procol QA platform UI → http://localhost:4320`). Mac plugged in, not asleep.
2. VPN on (sign-in codes and checks come from Procol's database).
3. Open `localhost:4320`, press **Cmd+Shift+R** once.
4. **Start the PRD write now** if you will show a fresh one (part 1b) — it takes ~3 minutes.

---

## 1 · PRD → test cases (4 min)

Sidebar → **PRD**.

**1a. A PRD already done** — open **KFIN Document Match QA** (98 cases, 80 rules).
- Tiles: rules found, **Rules covered** with the coverage map — every rule and the cases that prove it.
- Cases read as what the tester does and sees (≤12 words), typed Positive / Negative / Edge, each with steps, test data, expected.
- **Open questions**: what the PRD doesn't say is listed, not guessed.
- Test cases tab: **Run all / Run positive / Run selected**.

**1b. Live** — drop a PRD file (PDF, Word, Markdown, text). Checked tonight: a 7-rule PRD gave 12 cases + 2 open questions in **170 s**.
Tip: drop it at the start of the demo, come back to it after part 2.

What to say: *"Give it the PRD — it reads the rules, writes the cases a senior QA would, shows which rule each case proves, and asks about what the PRD leaves open instead of inventing it."*

## 2 · Regression suite (5 min)

Sidebar → **Regression suite**.

- Header: *10,497 cases · 4,251 browser · 6,246 API* — from the test sheets, the case library and the API library.
- Browser labels (after the 15 Dec relabel + restart): 670 Runs now · 1,144 Runs, part checked · 514 Needs a step · 662 Compiles at run time · 105 Automate later · 860 Manual · 296 Not in the product yet. If asked: "part checked" now only means the plan does real work and misses a check or two; a plan that would just open the screen and ask a person says Needs a step.
- Open a module (**Purchase requests**): cases by feature, stage (Draft → Publish → Bid → Evaluate → Award → PO), priority, and whether it runs now.
- Under Run: **Both / API only / Browser only**.

**Live API run** — search `XDPRE`, tick these, **API only** → **Run** (each takes ~1 min; all 12 answered as expected tonight):

`API-XDPRE-002, 003, 004, 005, 006, 028, 032, 054, 055, 059, 080, 081`

Tick 3–4 of them live (002, 004, 005, 006 are quick refusals), not all 12.
They show **Partly checked**: every request answered as the case expects, and the report says exactly what part was not covered — the platform never over-claims a Pass.

Full run of 35 PR API cases tonight: report `localhost:4320/api/sheets/report?run=sheet-mxnj8tuk`.
Don't show the 9 Fails as Procol bugs yet — not hand-checked. (API-XDPRE-052 is an HTTP 500, likely real.)

**Describe a journey (the box at the top of the page)** — type, or press *Try the example*:
> Make an event from a PR with 2 line items, Vendor 1 bids 100 and Vendor 2 bids 90, award L1 and make the PO

It lays the journey out by stage (Draft → Publish → Bid → Award → PO), lists what it assumed, and says what a pass looks like → **Tick its steps in the suite** → the journey is ticked and lit on the Your-run track → **Run the journey?** (about 34 min: bidding and evaluation each stay open 10 min). Words that aren't a journey (e.g. "withdraw an event and check the reason is asked") find the matching cases instead → **Tick these**.

**Build your own flow** — **+ Build your own flow** → Set it up myself → PR, 2 lines, Vendor 1 bids 100, Vendor 2 bids 90, award L1, PO → **Show me the steps** → *"It passes when …"* (L1 = Vendor 2 at 90) → **Add to the suite**.
Do **not** start that browser run live: on PROCOL DEMO a scheduled job outside spine.ai withdraws live events within minutes, and the bid fee locks bids on open tenders. Say so if asked — it's why that flow is not shown end to end yet.

What to say: *"Every case we hold, grouped the way the product is. Pick by module, priority or stage, run through the API, the browser or both. And a new user can describe their own flow and add it as a case."*

## 3 · The prompt (5 min)

**Home** → type a test case in plain words → **Browser** → Run. Steps on the left, the live browser on the right.

Prompt to use (checked tonight — see result below):

> From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came over, choose the template Buy Template, set the title, invite QA_Platform Vendor 1 and QA_Platform Vendor 2, and save it as a draft

- It compiles to ~19 plain steps in seconds, signs in on screen, then works through the PR → RFQ screens.
- It ends on **Save draft** — nothing is published, so nothing real is sent.
- Took **under 2 minutes** tonight (19/19 steps, no questions, passed — run `plan-mxnk1uo7`). Talk over it; open the report when done.
- Backup if UAT is slow: **Sessions** → that run → steps + screenshots.

Avoid prompts that need a step the platform has no built step for (e.g. "open the first PR and check each quantity"): those fall to the on-screen explorer, which is slower and may stop to ask you.

What to say: *"Say what to test in plain words — it turns that into steps, runs them in a real browser on screen, and says what it saw at each step."*

## If something goes wrong

| You see | Say / do |
|---|---|
| A run sits on a spinner | UAT is slow at times; the run waits and says so. Open a finished run from **Sessions**. |
| "A run is already going" | One run at a time. **Sessions** → click the running row → live screen. |
| Couldn't tell / Partly checked | The platform being honest: it says what it could not prove, never claims pass or fail it didn't see. |
| A question card mid-run | The run is asking instead of guessing — answer it or press Stop. |

## Checked on 14 Dec night

- PRD write (live, sample 7-rule PRD): 170 s, 12 cases, 2 open questions. Sample deleted after.
- 35 PR API cases: 12 Partly checked, 9 Fail (not vetted), 12 Not run (PR-list / partial-close routes not in the allowed list yet), 2 Couldn't tell.
- Prompt above: first tries stopped on two steps the model added on its own (a 2-row count on a PR with service lines; "add line items" on a PR-made event) and on a vendor-name match. All three fixed in the runner; final run `plan-mxnk1uo7` passed 19/19 in 1.9 min with no questions, draft saved with QA vendors only.
