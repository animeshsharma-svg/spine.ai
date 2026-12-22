# Procol execution notes (read by spine's case agent at the start of every case)

## When a case needs bidding to be over ("End Submission Time")

- **PROCOL DEMO does not offer "End Submission Time"** in an RFQ's Settings menu. That is the company's set-up, not a
  bug, and never a reason to stop or to mark the case "Could not check".
- **Need a round whose bidding is over** (evaluation, Start Awarding, awarding proposal, Reject Bid after bidding, ranks
  after bidding): build it with `spine_build_state` and state **`closed`**, or **`closed_two_bids`** when two vendors
  must have quoted. It comes back already past bidding. Do this first, not after trying the menu.
- **Ending a live round this run built:** `procol_request` `PATCH /trade/<stage uuid>` with
  `{"force_end": true, "remarks": "QA — end submission early"}` — the same as Settings → End Submission Time. Call it
  again to end the evaluation time. If the app refuses it, the company does not allow ending early: build a fresh round
  with `spine_build_state` state `closed` / `closed_two_bids` instead. Only when the case must watch a live round end,
  wait for its clock — read it with `GET /trade/<stage uuid>?response_type=template&additional_fields=order_details`
  (`ending_at`, `extra_closing_time`, epoch seconds) — and never wait longer than the case's time box.
- **A written step "End Submission Time":** do it the way above, then mark the step done and say how ("built closed",
  "force_end", "waited for the clock") with what the screen showed after. Flag a bug only when the PRD says this company
  must show the menu item.
- "Extend Submission Time" and "Edit Evaluation Time" live in the event's Settings menu → the Increase Event Time window.

## Always
- Only events this run built (titles start "QA "); the company's existing vendors and users; vendors do NOT have to be QA vendors — any vendor the company already has is fine, and a missing QA vendor is never a reason to stop; never type an OTP, code or
  password; settings: switch, test, restore; approvals only by the record's own item_uuid.

## Helper scripts
- Before writing a new script, look in `agents/recipes/helper-scripts.md` (in the spine checkout): sign-in with no SMS,
  requests, record-then-swap, test mailbox, can-act, vendor onboarding, screen snippets, sheet results. Agents with a shell
  run them directly; the Home case agent has no shell and uses spine's tools instead.
