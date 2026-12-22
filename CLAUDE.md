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

## Start states: build a fresh one, never stop on a leftover (healing loop, 22 Dec)
- **A record the case names is missing, used up, in the wrong state or has the wrong city / categories** (an earlier run
  started its onboarding, rejected it, changed it): that is NOT a reason to stop. Build a fresh one and say in the result
  which fresh record stood in for the named one.
- **A vendor prospect (onboarding not started):** `qa_prospect` — a new `qa_…@example.com` vendor named "QA …", with the
  city (the vendor's country comes from its city) and the "Deals in" category ids the case needs.
- **An onboarding already started / a vendor who filled the form:** `qa_prospect` → `start_onboarding` (as a signed-in
  buyer; if a team member's start answers 500, that is the product's known bug — start it as the super admin and say so) →
  `vendor_signup` → `vendor_form` (mode `loop` fills and submits). Then do the case's own steps.
- **A team:** `qa_team` reads, creates and saves teams whose name starts "QA " (procol_request refuses team changes).
  Use it to SEND a team save the product must refuse and read its message, and to make a fresh team a case needs.
  Put a changed team back when the check is done.
- **"Log in as <a team member>":** `helper_signin`, then give the session file it returns to the browser's
  set-storage-state tool and reopen the page. Screen steps of that person are never run as the main buyer.
- **A bulk-upload file:** download the company's format on the screen, then `vendor_bulk_sheet` with that file's name.

## Always
- Only events this run built (titles start "QA "); the company's existing vendors and users; vendors do NOT have to be QA vendors — any vendor the company already has is fine, and a missing QA vendor is never a reason to stop; never type an OTP, code or
  password; settings: switch, test, restore; approvals only by the record's own item_uuid.

## Helper tools (procol tools — for agents with no shell, like spine's Home case agent)
Use these BEFORE giving up on a step spine's other tools cannot do. Each takes the run name; files land in the run folder.
- `helper_signin` — sign a second person in (team member, approver, admin) of an approved company, no SMS.
- `can_act` — "can this person take action?" on an onboarding / a quote, per signed-in person (read-only).
- `mail_search` / `mail_open` — the test mailbox: who got which mail, how many; open one; save an export sent by mail.
- `qa_prospect` — START STATE: a fresh QA vendor prospect (city + categories). `qa_team` — read / create / save a "QA …" team.
- `vendor_signup` — sign a QA vendor (qa_…@example.com, "QA …") up and in; its session file opens the vendor app.
- `vendor_form` (opts | fill | submit | loop) / `vendor_form_read` — the vendor's onboarding form by request / field by field.
- `start_onboarding` — start vendor onboarding from a template (title "QA …"). `vendor_bulk_sheet` — bulk-upload file.
- `screen_snippet` — ready code for screens that fight clicks (PR Add PO & Close, publish with open tender unticked,
  field pictures, vendor form fill / type / read): run what it returns with the browser's run-code tool.
Agents with a shell can also run the scripts directly: `agents/recipes/helper-scripts.md` in the spine checkout.
