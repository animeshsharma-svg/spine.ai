# Routing prompt corpus

This directory holds a **labelled evaluation corpus** for `interpret()` in
`prototype/src/agents/uiIntent.ts` — the function that turns a free-text QA
instruction ("test a two-stage RFP then RFQ event with 4 line items") into a
`UiIntent` (which journey to run from `UI_FLOWS` in
`prototype/src/ui/uiFlowRunner.ts`, plus `lineItems` / `template` /
`scheduleMinutes` / a `caveat`).

## This is an EVALUATION set, not fine-tuning data

That distinction matters, so it is stated plainly:

- **Fine-tuning data** would be fed into a training run to change a model's
  weights — the model would be updated to better predict these exact
  input/output pairs, and its behaviour on prompts *outside* the set would
  shift as a side effect of that training.
- **This corpus does neither.** Nothing here is ever used as a training
  signal. `routing.jsonl` is a fixed set of prompts with a hand-labelled
  *correct answer* (`expect`) attached. `scripts/eval-routing.ts` runs the
  *existing, unmodified* `interpret()` — whatever model or fallback logic it
  currently uses — against every prompt and checks whether its output matches
  the label. The model's weights (Groq's hosted Llama 3.3 70B, reached via
  `chat()`) are never touched; nothing here can touch them, since they belong
  to Groq, not to us.

In short: this measures **how accurate today's router is**, the same way a
test suite measures whether code behaves as specified. It does not make the
router smarter by itself — that only happens if someone reads the eval
output and changes the prompt, the model, or the keyword fallback in
`uiIntent.ts` in response to what it finds.

## Files

- `routing.jsonl` — the labelled corpus, one JSON object per line.
- `last-eval.json` — written by `npm run eval:routing`; the full per-case
  result of the most recent run. Not hand-edited; regenerated each run.

## Corpus format

One JSON object per line (JSONL, so a diff shows one changed case per line):

```json
{"id":"r001","prompt":"Create an RFQ-only event with 4 line items","expect":{"flowKey":"events.rfq_only","lineItems":4,"template":null,"scheduleMinutes":null},"why":"Direct RFQ-only phrasing with a digit line-item count.","tags":["events","params"]}
```

Fields:

- **`id`** — stable, unique (`r001`, `r002`, …). Never renumber existing
  cases when adding new ones; append instead, so old results stay comparable
  run over run.
- **`prompt`** — the free-text instruction, written the way a QA engineer
  actually types it (not the catalog label verbatim).
- **`expect`** — the correct routing decision:
  - **`flowKey`** — the exact key from `UI_FLOWS`, when exactly one journey
    is the right answer. Mutually exclusive with `flowKeyAnyOf`.
  - **`flowKeyAnyOf`** — an array of keys, used only when the prompt is
    genuinely ambiguous (more than one journey is a defensible read). The
    router's choice is scored correct if it lands anywhere in this list.
  - **`lineItems`** — expected integer, or `null` when the prompt does not
    imply a count, **or** when the chosen journey does not take a line-item
    count at all (`UI_FLOWS[i].usesLineItems` is falsy) — `interpret()`
    always nulls this field itself in that case, regardless of what a model
    guesses, so the label must too.
  - **`template`** — expected template-name substring, or `null`.
  - **`scheduleMinutes`** — expected integer minutes (convert hours yourself:
    "2 hours" → `120`), or `null`.
  - **`expectCaveat`** — `true` only on prompts that ask for something no
    journey actually covers (BOQ, the vendor's own portal, a mobile app).
    Omit entirely (do not set `false`) on every other case — the scorer
    treats a missing key as "a caveat here would be a false positive."
- **`why`** — one line explaining the label, for the next human who reads
  a miss and has to decide whether the corpus or the router is wrong.
- **`tags`** — free-form array for filtering/reporting (`"events"`,
  `"params"`, `"ambiguous"`, `"caveat"`, `"boq"`, `"words"`, `"hours"`, …).

## How to add a case

1. Pick the next `id` (highest existing `rNNN` + 1).
2. Write the prompt the way a real QA engineer would type it — pull phrasing
   from `prototype/knowledge/events/frontend-test-cases.json` and
   `backend-test-cases.json` where you can; they are 296 real, structured
   Procol test cases and a much better source of realistic language than
   anything invented from scratch.
3. Work out the expected answer **by reading `uiIntent.ts` and
   `uiFlowRunner.ts`**, not by running the router and copying its output —
   that would just encode whatever the router currently does, correct or
   not, and the corpus would stop being able to catch regressions.
4. Only reference `flowKey` values that exist in `UI_FLOWS` today. If you are
   tempted to invent one, that prompt belongs in the `expectCaveat: true`
   / out-of-scope set instead.
5. Append the line to `routing.jsonl` (don't reorder existing lines) and run
   `npm run eval:routing` to see where it lands.

## Running the evaluation

From `prototype/`:

```bash
npm run eval:routing
```

Reads `GROQ_API_KEY` from `.env` (same as the other scripts under
`scripts/`), calls the real `interpret()` for every case with a small delay
between calls to stay under the free Groq tier's rate limit, retries on a
429, prints a summary table, and exits non-zero if overall accuracy drops
below `EVAL_MIN_ACCURACY` (default `0.85`).

---

# Matching corpus (`matching.jsonl`)

A second, separate evaluation set — for `matchTestCase()` in
`src/checks/caseMatcher.ts`, the step that decides whether a test case typed
into the assistant (`/api/assistant`) is one the catalog already has.

One JSON object per line:

```json
{"id":"m002","typed":"event ko bina title ke publish karo, error aana chahiye","expect":{"relation":"same","match":["UI-CRE-017","API-NPUBLISH-001"]},"target":"UI-CRE-017","style":"hinglish","split":"dev","why":"…"}
```

- `expect.relation` — `same` (the ids in `match` cover it; any one marked SAME
  is a hit), `new` (nothing in the catalog covers it; verified by keyword
  search), or `partial` (an existing case plus one extra expectation nothing
  checks; the ids should come back as PARTIAL, not SAME).
- `style` — paraphrase · typo · hinglish · partial-description · question · new · partial.
- `split` — thresholds in `caseMatcher.ts` (`THRESHOLDS`) were tuned on `dev`
  only (`--tune`); `test` is reported separately.
- Labels were corrected once after review where the matcher found a genuine
  duplicate the label had missed; each such row says so in `why`.

Run: `npx tsx scripts/eval-matcher.ts` (rules only, cached features),
`--llm` (rules + fast-tier confirmation), `--tune` (grid search on dev),
`--rescore prompts/last-matcher-eval-llm.json` (re-score saved answers, no calls).
Results land in `last-matcher-eval.json` / `last-matcher-eval-llm.json`.

## The platform's own testing skill (26 Nov 2026)

`qa-method.md` is how a senior tester works on Procol, written as the platform's own instructions. Its parts go
into the prompts of the Home guide's steps (`src/session/skill.ts` loads them; an edit shows on the next step,
no restart):

| Part | Goes into | What it decides |
|---|---|---|
| `ask` | the interview (`src/session/interview.ts`) | what the platform asks before testing, and how it asks |
| `read` | the reading of the document (`src/session/understanding.ts`) | what a flow is, the order, where a flow starts, modules |
| `write` | the test cases (`src/session/generation.ts`) | one check per case, the words, both sides of a rule, what is for a person |
| `judge` | nothing yet (for people) | what Passed / Failed / Could not check mean |

`knowledge/*.md` is what the team has learnt about each part of Procol: what the feature is, its flows in order,
the rules worth a case, what tends to go wrong, what to ask first. The front matter says when a note is used:
`match:` (words in the ask or the document), `always: true` (the journey note), `setting:` (the company setting
that switches the feature on — the interview looks it up for the company in hand and the saved places).
To teach the platform a new feature, add one file there. Try it from the terminal:

```bash
python3 scripts/guide-try.py "In-Principle Approval on an RFQ"
```

## What one action also changes elsewhere (26 Nov 2026)

`side-effects.md` holds one row per pattern: **when** someone does this, **check** that other place, where this
**should** be true. The rows were written after reading the bugs the team found; most of those were not on the
screen where the tester clicked. `src/session/skill.ts` loads them (`sideEffectsFor`, `touchedBy`) and they are used
three times:

| Where | What it does |
|---|---|
| the reading (`understanding.ts`) | the reader is told which other places the feature's actions change, so a flow reaches them |
| the plan (`guide.ts` → Home) | one line: "This can also change: Price Cap, Responses…" |
| the test cases (`generation.ts`) | one case per row that fits, under "What else this can change" (not at Quick depth) |

A row is only used when one of its own words (the first two in `words:`) is in the requirement, and rows are
ranked by how much the requirement talks about them.

The platform also **learns rows itself**: after a run, each new bug is read once ("which action, and which other
place?") and a side effect is kept in `data/learned/side-effects.json` (this machine only, never in git). To read
the bugs of the saved runs in one go, and to see every row known now:

```bash
npx tsx scripts/learn-side-effects.ts --max 40
```

```bash
npx tsx scripts/learn-side-effects.ts --show
```

A learned row worth keeping for the team is copied into `side-effects.md` by hand.

## Ask as you go (26 Nov 2026)

A test case that gets stuck in a run is not written off. It is set aside with **one question**, the run goes on
with the next case, and the case runs again with the tester's answer (`src/checks/runAsks.ts`, the loop in
`src/checks/sheetRunner.ts`). What is asked, and what the answer changes:

| The case is stuck because… | The question | The answer changes |
|---|---|---|
| a setting must be switched on a company where that needs a yes | May I switch it for this run? | settings are switched for the run and put back |
| only a Procol employee can switch the setting | Leave it out, or is it on now? | the case is tried again |
| the platform cannot set up what the case starts from | Is there an event I can use? | the case opens that event instead of building one |
| the platform does not know how to do a part | How do I do this? | the tester's words go to the planner with the case |

"How do I do this" answers are kept in `data/learned/how-to.json` (this machine only) and given to the planner
the next time a case needs the same thing. A case is asked about at most twice, and a run asks at most six
"how" questions; after that the first result stands. A question still open when the run ends stays on Home:
answering it runs the waiting cases at once. Try it from the terminal:

```bash
npx tsx scripts/ask-try.ts <session id> SSR-009 --say 'SSR-009=Click Manage Line Items, clear the Quantity cell, click Save'
```

## The team's way of writing cases, and product knowledge (30 Nov 2026)

**Case writer** (`src/session/moduleWriter.ts`, used by Home's "Test cases" step; `SPINE_WRITER=kinds` brings back the
older writer). It writes like the team's own sheets (In-Principle Approval, Serial bidding, Tie ranking, Template
validations, PO Amendment):

1. **Outline**: numbered modules in the order a person meets the feature ("0. Set-up" … regression), the scenarios of
   each, one worked example (the real company and its test vendors), and what the document leaves open. About 40 /
   120 / 220 cases at Quick / Standard / Deep; a thin plan is topped up module by module.
2. **Ask as it goes**: each open point is asked just before its module, one at a time, in plain words (a guard rewrites
   any question with technical words). A point a tester answered before is looked up instead of asked.
3. **Write**: each module in batches, from the document's own sentences about it (the document is searched part by
   part), the product knowledge about it, and three of the team's closest cases as examples of depth and voice (their
   company names and record numbers are taken out first).

The Excel sheet has the team's 14 columns: Test Case ID, Module, Scenario, Test Case Title, User Role, Portal,
Pre-conditions, Configs Needed, Test Data, Test Steps, Expected Result, Priority, Test Type, Status (plus Actual Result
and Remarks once run).

**Product knowledge** (`src/rag/productRag.ts`): BM25 search over an index built by
`python3 -P scripts/build_product_rag.py` (local only, `data/rag/`). Shelves: `house` (the team's case sheets),
`product` (the Notion knowledge base and product notes), `chat` (what the tester said in the working chats), `answer`
(what testers answered spine, `data/learned/product-answers.json`) and `bug-hunt` (the platform bug-hunt chat).
The reader, the first questions and the case writer all look things up here before asking or writing.

```bash
python3 -P scripts/build_product_rag.py
```

**Metric mode**: `SPINE_METRIC_MODE=1` leaves out the bug-hunt shelf, the side-effects rows (written from the same bugs)
and the answers given after the metric's PRDs were frozen, so the bug-finding metric stays honest.

## 30 Nov 2026 (2) — product knowledge the team confirms, and a search that is scored

**Product questions** (`knowledge/product-questions.md`, page `#/questions`, `src/rag/productFacts.ts`,
`src/routes/productQuestions.ts`, `public/questions.js`). 462 questions in 32 modules (Signing in … How the team
tests), each answered with one tap: Yes / No / Depends on the company / Not sure, one of a few choices, a checklist,
or one word. A tap is saved at once in `data/learned/product-facts.json` (this machine only) and is a PRODUCT FACT
from then on. Where spine already believes something (read from the code or seen live) the line carries
`=> what spine thinks`; the page shows it as a dashed chip and one button confirms every guess of a module.
A question's key is its module code + its words, so lines can be added or moved; changed words = a new question.
Beliefs that could only come from a bug the team found are not seeded — the team answers those.

**What every prompt now gets** (`productBrief` in `src/rag/productRag.ts`), strongest first:
1. CONFIRMED BY THE TEAM — the facts of the modules the requirement touches. Never asked again, never contradicted;
   the document saying the opposite is the one thing to ask about.
2. HOW THESE PARTS OF PROCOL WORK — `prompts/product-primer.md`, one section per module (same codes as the
   question bank), only what was read from the product's code or seen on its screens. Edit the words freely.
3. WHAT SPINE BELIEVES BUT NOBODY CONFIRMED — said as such; a case standing on one alone says so in its pre-conditions.
4. LOOKED UP — the search below, each line with where it comes from.
Used by the reading (`understanding.ts`), the interview (`interview.ts`), the outline and every module batch
(`moduleWriter.ts`).

**Asked in the chat as testing moves on.** After the interview's own questions a session asks up to three unanswered
bank questions closest to the requirement (`askProduct`, `SPINE_PRODUCT_ASK`); no model is needed for them. The answer
is a rule of this session and a fact for every later one. A question the model writes that the bank already answers
is dropped; a point the module writer wants to ask is looked up in the confirmed facts first.

**The search** (`productSearch`): words (a title word counts three times), Procol's word-pairs ("supplier" finds
"vendor", "negotiation" finds "counter offer"), words standing together, how much of the question a piece covers,
confirmed facts first, near-copies dropped; and by meaning, with vectors from the gateway's embedder
(`data/rag/product-vectors.bin`, a few cents to build; a look-up falls back to words when the gateway does not answer).
New on the shelves: the feature notes of `prompts/knowledge`, 419 cited product facts and 588 of the app's own
messages (`scripts/export-structured-knowledge.ts`), and the notes kept between working chats.
Build: `npm run rag:product`. Score: `npm run rag:eval` — 70 questions in a tester's words, each with the words an
answering piece must hold. 30 Nov 2026, first hit / first three / first five: words only 61 / 71 / 76 %;
with pairs, lifts and facts 80 / 94 / 94 %; plus the gateway's vectors 81 / 93 / 96 % (a small gain on this set;
its real use is a question said in quite other words still finding a confirmed fact first). The local model's
vectors (86 / 90 / 93 %) are not used unless `SPINE_RAG_MEANING=1`.
