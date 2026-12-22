# Recipe: event screens — create, vendor quote, counter offer (RFQ / Auction / BOQ)

Generic, learned on the multi-select dropdown run and its retest (16–17 Dec 2026). No client details here.
Use it when a screen step fights you. The case's Expected Result still decides the verdict, never this file.

## Pages (ids are the app's encoded uuids)
| Page | Path |
|---|---|
| Buyer: Responses | `/project/<event>/<round>?tab=compare` |
| Buyer: Master QCS | `/project/<event>/master_qcs` |
| Buyer: awarding | `/awarding/<event>` |
| Vendor: the event | `/tender/<event>/<round>` (vendor portal origin) |

A second vendor at the same time: a new tab in its own isolated context with that vendor's own storage state.
Never share one browser between the lead and an executor.

## Create screen (buyer, quick flow)
- The screen keeps an unsaved draft in localStorage `procol_event_draft_for_quick_flow` and has a "leave page?" guard.
  To start clean: remove that key and accept the dialog. The first navigation may abort with the guard; the fresh
  screen after it still works, so fill that one.
- A single (one-pick) Dropdown cell opens only on a click on its arrow (`.ant-select` chevron); a double-click does nothing.
- Publish window: "Publish as open tender" is TICKED by default. Untick it unless the case asks for an open tender.
- A required cell left empty: the final Publish is refused with "Sheet partially filled…". That is the rule working, not a bug.
- BOQ line items go in only through Upload Sheet. On an auction the vendor's button is "Submit Bid", not "Submit Quote".

## Vendor quote screen
- The sheet is a grid (`div[role=grid]`): row n is `[role=row][aria-rowindex=n+1]` (header = 1), column by
  `[role=gridcell][aria-colindex=…]`. Columns to the right need the grid scrolled (`scrollLeft`) first.
- Notification pop-ups sit over the grid and eat clicks: give `[class*=notificationItem]` `pointer-events:none`.
- Price cell: double-click, select all, type, Enter. Multi-select cell: click, then double-click (retry up to 3 times)
  until the option list shows; click options; click outside the grid (the "Submission Sheet" title) to close it.
- "Reset" in the draft bar is a LINK, not a button (`getByText(/^Reset$/)`). Without it a draft can only be submitted.
- The bid sheet download is the window's `button` "Download", not the text next to it.
- Seen 16–17 Dec: the vendor's own multi-select cells have no hover list (the buyer's columns do). Not filed.

### What the quote screen sends (for checks behind the screen)
1. `POST v1/bids` → new bid uuid.
2. `POST v1/bids/<bid uuid>/create_bid_products` `{company_uuid, trade_request_uuid, sheets:{inline_components:{data:{<vendor company uuid>:[changed rows only]}}}}`
3. `PATCH v1/bids/<bid uuid>` = submit (carries the event-level / Global Sheet values).
- Draft reset = `PATCH bids/delete_draft_bid/<id>`.
- A multi-select value is `[{uuid, value, display_value}]`.

### Record-then-swap (server rules such as "required", unknown ids, ids from another list)
Capture the three request bodies once from the real screen, then replay them with ONE field swapped (`jq`). A 200 on a
rebuilt body proves nothing; a 200 on a recorded body with one field swapped does. 17 Dec: the server accepted a quote
with a required vendor multi-select left empty (only the screen checks it). That was filed as a Question, not a bug.

## Counter offer (buyer, Responses)
- Before step 1, read which columns may change: the event's `editable_counter_offer_widgets` (some companies allow only
  `participant_quantity` + `price`). A case that changes any other column is Blocked by set-up, not a Fail.
- Fill Award Quantity first. Without it "Send Counter Offer" does nothing and shows no message.
- The drawer is `.pro-drawer-open .pro-drawer-content`, cells `td[data-celltype]`. **Escape closes the whole drawer**:
  close a list inside it by clicking elsewhere in the drawer, never with Escape.
- The cookie bar covers "Send Counter Offer". Hide it with a style rule (do not accept cookies for the user).
- On a wide sheet only one "Counter Offer" button shows at a time. Scroll the side scrollers right and take the button
  nearest that vendor's header.
- Request: `POST additional_request/raise_additional_request {item_uuid, item_type:"counter_offer_for_bid", sheets, remarks}`.
  `item_uuid` = that vendor's `participants_data[].sheet_uuid` from `GET v1/trade/<round>/schema?response_type=template&additional_fields=order_details`.
- A sent offer stays pending on the vendor. Say so in the report and never accept it on the vendor's behalf unless the case asks.

## Settings that look like bugs when they are Off (check with config_read before judging)
| Missing on screen | Setting |
|---|---|
| Buyer cannot fill Global Sheet Creator fields | `allow_creator_input_in_global_components` |
| No Add Bid / Edit Bid for a vendor (surrogate) | `is_buyer_not_allowed_to_add_surrogate_bid` (+ the company's add-bid option) |
| No bid sheet upload on the vendor side | "Is Bid Sheet Upload Enabled" |
| Counter offer cannot change a column | `editable_counter_offer_widgets` on the event |
Switch only with config_switch, restore at once, and prove the restore. Never switch them without the tester's yes.
