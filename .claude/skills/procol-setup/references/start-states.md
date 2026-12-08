# Starting situations and records

A case's pre-conditions are a **recipe to build, never a title to look up**. Every state is **read back before step 1**
(prices, vendors, status, and the control the case needs present and usable); when it differs the verdict is
**"Set-up did not work: wanted Vendor 1 at 100, the event shows 139"** and the case's own steps do not run.

**What the builder makes today** (`prototype/src/ui/uiSetup.ts` `UiState`): draft, upcoming, live, bid, two_invited,
two_bids, closed, closed_two_bids (+ auction strategy: dynamic time extension / traffic light), proposal, awarded,
converted, uninvited, withdrawn, amended / amendment, dutch, knockout, forward, masked, pr_rfq, ipa_pending /
ipa_step1 / ipa_approved / ipa_rejected / ipa_rejected_step1 (Amity). Shape: lines, quantity, prices per bidder,
linePrices per bidder per line, product by name, GST, location, template, idle invitees, title, fromPr.

**Missing and asked for again and again** (each a "cannot build: …" today): evaluation window running
(`evaluation_two_bids`); a third / fourth bidder; a vendor quoting less than the line; a different quantity per line;
a service RFQ from service PR lines; closed with two bids on a specific product by name; a PO in each status
(draft / submitted / released / generated / declined); a contract; a PR line in each state (open / in progress /
partly used / closed / deleted / rate-only / inactive product); a pending or accepted counter offer; a declined
invitation; a second round with saved quotes; a request (best price / cost breakdown) window; a withdrawn proposal; an
overdue approval; Recreate Order (a QA quick event with the Award Quantity widget).

### An event in the state the case names, with the case's numbers
When a case needs it    "the RFQ is live, Vendor 1 has a submitted bid, Line 1 current price is INR 100 and quantity is 6", "closed with two bids", "awarded", "in awarding"
Read first              after the build: `readBackEvent` (SELECT `bid_trade_products` per vendor per line of the pricing round, each line's requested quantity) compared with the recipe (`readBackDiff`)
Where it lives          the run's own event (QA tag in the title, QA vendors only)
How to do it            the writer's `sheetPrep` names the state; the runner's `prepOf` adds the case's own numbers (`stateRecipe.recipeFrom`: "a bid of INR 100 for 6 pieces on Line 1", "Line 1 current price is …", "quoted quantity 8 at INR 100", "quote 3 each at INR 90", "line 1 bid of 100.00", "at 90 per kg", "carried-over line 1 quote", "bid total INR 1,200"); a price on a live event means that bid is in; two bidders → a two-bid state; `buildUiState` builds by API; an `open_event` by a title the pre-conditions quote becomes `open_prepared` on the built event
Needs a yes?            none (our own event)
Put back                nothing; list the event in the run's records
Traps                   1 Dec: every API-built event had Vendor 1 at 139 (the builder's default) while the case said 100; cases searched Live / Drafts / History for "QA Counter Offer RFQ", a name nobody created; parts the builder cannot make (pending / accepted counter offer, declined invitation, round 2, request window, rejected bids, earlier purchase, >2 bidders, a later bidder alone) stop the case before the compile (lesson 56, 3 Dec); the app shifts a round whose start is in the past — always wait on the read-back clock (`ending_at`)
Code                    `src/ui/uiSetup.ts` (`buildUiState`), `src/checks/eventJourney.ts` (`runEventJourney`), `src/ui/stateRecipe.ts`, `src/ui/setupReadBack.ts`, `sheetRunner.ts` (`prepOf`, read-back) — uncommitted on `aanya` as of 8 Dec

### The control the case needs is there and usable before step 1
When a case needs it    any case whose first action is a named button ("Counter Offer", "Start Awarding", "Edit Price Cap")
Read first              the opened screen: is the control present, enabled, not hidden
Where it lives          the screen the case opens on
How to do it            check before step 1; a missing or greyed control at that point is "Set-up did not work" — unless the case's own expected result is that it is missing or greyed
Needs a yes?            —
Put back                —
Traps                   1 Dec: "button Counter Offer is on screen but DISABLED" and "no Counter Offer control" were reported as automation gaps instead of set-up misses
Code                    none yet

### An event built from PR lines
When a case needs it    "an RFQ made from the PR", "PR-based event", PR → RFQ → PO cases
Read first              the PR's open lines (SELECT); whether the company takes PRs from an ERP only
Where it lives          the PR + the event
How to do it            `POST /event_groups {purchase_request_uuid, line_items:[{product_uuid, product_quality_uuid, quantity, pr_line_item_uuid}]}` then `POST /trade/template_input` with the widgets of a real round of that template + the PR columns
Needs a yes?            none on our own PRs; never a client's real ERP PR (Laxmi)
Put back                withdraw the event if it should not stay
Traps                   a PR line can be sourced in 2+ events where `pr_reordering_enabled`; new POs leave PR lines "in progress", amendment awards close them; every failed "Create Project" from the PR cart leaves an empty draft — withdraw it; DLF / Laxmi PRs come only from the ERP; on M3M QA PRs cannot be published on the Project Purchase Template (Item Code)
Code                    `uiSetup.ts` (`pr_rfq`, `StateShape.fromPr`), `eventJourney.ts` (`fromPr`); `_prbuild.ts`, `tie-setup --pr` (on demo since 8 Dec), `procol-ui-tests/scripts/aw-e2e-build.ts`

### A PO in a given status
When a case needs it    "a generated PO", "a declined PO", "amend a released PO", "PO not active"
Read first              the order (`orders`: `purchase_order_status` not_requested 0 / requested 1 / generated 2 / declined 3)
Where it lives          the order, made at award approval (one per vendor), then the ERP push
How to do it            award → approve → the order; where the ERP declines every PO (M3M), set it with the console's **Update PO Status** (→ `console.md`) before amending
Needs a yes?            a console session for Update PO Status
Put back                —
Traps                   DLF's ERP push needs vendor code + pr_number + plant doc series + an ERP-known PR; M3M declines everything ("Order Failed"); GRN / received quantities have no screen on most companies → "PO not active" is impossible there
Code                    `create_po`, `expect_po_items` steps; read-backs `procol-ui-tests/src/db/verifyRows.ts` (`ordersOfEventGroup`); PO statuses: none yet

### An amendment or a new version
When a case needs it    "version .1", "amend the event", "amendment with / without PR lines"
Read first              `can_create_new_version`: versioning on, published, latest, not withdrawn, **no award proposal**, no lot split
Where it lives          `item_versions`
How to do it            new version = `POST /item_versions` — BEFORE the award
Needs a yes?            none on our own event
Put back                —
Traps                   a version comes BEFORE the award proposal or it is refused; Gulbrandsen's Create New Version is broken (VER-B01)
Code                    `uiSetup.ts` (`amended`, `amendment`, `amendEvent`; `item_versions`)

### A converted auction (Dutch / Knockout)
When a case needs it    "convert to auction", "RFQ quotes carried over as opening bids", Dutch / Knockout cases
Read first              the RFQ line's `trade_product_uuid`; RFQ conversion allowed on the company
Where it lives          the event's new auction round
How to do it            `POST /trade/move_to_auction` with the RFQ line's `trade_product_uuid` + `use_rfq_quotes_as_bids` (else quotes are not carried); the publish window's "Publish as open tender" is ticked by default — ALWAYS untick
Needs a yes?            none on our own event
Put back                —
Traps                   Knockout / Dutch exist only via conversion; open tender = real vendors can see it
Code                    `uiSetup.ts` (`converted`, `dutch`, `knockout`); `journeyModel.ts` (`move_to_auction`)

### A withdrawn event
When a case needs it    "withdrawn event", "after withdrawing"
Read first              the event's status
Where it lives          `event_groups.status`
How to do it            `PATCH /event_groups/:uuid {status:"withdrawn", withdraw_remark:{remarks, attachments:[]}}`
Needs a yes?            none on our own event
Put back                —
Traps                   a draft RFQ stage cannot be cancelled (whole-event withdraw → 101)
Code                    `uiSetup.ts` (`withdrawn`)

### A round with more time
When a case needs it    a case that needs the round still open after a slow set-up; "End Submission Time" / "End Evaluation Time" cases
Read first              the round's `ending_at`
Where it lives          the round
How to do it            extend: `PATCH /trade/<uuid> {increase_auction_time}` rather than rebuild; "End Submission / Evaluation Time" exist only with `trade_force_close` (DLF)
Needs a yes?            none on our own event
Put back                —
Traps                   30-minute default windows; serial windows live in `trade_schedules`
Code                    `_extend.ts` (on demo since 8 Dec)

### A fresh copy, never a shared record
When a case needs it    every Fail before it is called a bug; every case that edits shared data
Read first              whether the record was made for this case
Where it lives          —
How to do it            repeat a Fail on a fresh event; a case that edits shared data edits its own copy
Needs a yes?            —
Put back                —
Traps                   a wrongly typed field on a shared event poisons every later case on it (`guardSandbox` rebuilds); the Bearing product drift (3 Dec); ~25 % of recorded 500s were shared-event contamination
Code                    `src/server.ts` (`guardSandbox`); `session/execution.ts` (`repeatOf`)

### Records that are not ours (baselines)
When a case needs it    every run — before acting on any existing record
Read first              the company's row in `companies.md` (not-ours column)
Where it lives          —
How to do it            never act on: M3M event_groups ≤ 102296, orders ≤ 24513; DEMO RFX-2688 (and RFX-378 / 381 / 382); DLF RFQ-1629…1658; Blue Star RFX-377…415; Amity RFX-939…966 + 1330 / 1331; GMMCO 0170000490 PRs
Needs a yes?            never
Put back                —
Traps                   the same login made the dev's events on DLF — a list by user is not a list of ours
Code                    none yet (baselines are not enforced in code)
