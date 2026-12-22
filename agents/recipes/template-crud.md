# Recipe: template CRUD + dropdown lists (sourcing templates, RFQ / Auction / BOQ)

Generic, learned on the multi-select dropdown run (16 Dec 2026). No client details here.

## Requests (base `<api>/` — paths RELATIVE, a leading "/" drops `/api` → "Route … doesn't exists")
| Action | Request | Notes |
|---|---|---|
| List | `GET templates?type_identifier=trade` | answer `{default:[], saved:[{uuid,name,template_for,order_type,…}]}` |
| Read | `GET templates/<uuid>` | full `widgets.inline_components` / `global_price_components`; big answers can come back cut short — retry when the JSON does not parse |
| Create | `POST templates` | body `{name, template_for, order_type, configurations, widgets:{inline_components, global_price_components}, terms_and_conditions:[]}` |
| Update | `PATCH templates/<uuid>` | the screen sends `{template_for, order_type, configurations, widgets}` (whole widgets) |
| Delete | `DELETE templates/<uuid>` | soft; a read afterwards answers 422 code 4 "Request not found"; it never comes back |
| Lists | `GET widget_data_mapping/data_sources` (name + link), `GET widget_data_mapping?type=<key>` (options uuid/value/display_value) | |

## Record-then-copy (never build a body from guesswork)
1. Make the first template on the SCREEN (Templates → Create Template → RFQ/Auction; the save button is "Publish"; a new
   template needs Ranking Criteria → Template Type = Buy, else "Please select the ranking widget").
2. Save the screen's POST body (network log) as the model. New bodies = copy the model, filter / rename columns.
3. Every custom column needs a unique `key_attribute` (`<snake>_custom`), a unique `nanoid`, and keeps
   `configuration.is_replicable` (without it: 422 "Invalid Custom Widget"). A dropdown needs `dropdown_data` (a list link)
   or `dropdown_options`.
4. A NEW list from the builder ("Create new options list"): column carries `configuration.data_source:{name}` +
   `dropdown_options:[{uuid,value}]`; the server creates the list (name stored in sentence case: "QA X" → "Qa x") and
   rewrites the column to `dropdown_data`. Re-sending the same data_source name reuses the list (no duplicate).

## Multi-select (`input_type: "multi_select"`)
- Turn on = `input_type` multi_select (screen: "Allow multiple selections"). The screen hides + clears Float Value and
  Autofill; a new multi-select that still carries float_value / autofill is refused (code 2, internal names in message).
- Type lock: once ANY event (drafts too) uses the template, switching dropdown ↔ multi_select is refused
  (422 code 2 "<Column> is used by events, so multiple selections cannot be turned on or off"). Other edits still save.
- The float_value / autofill refusal never shows by plain clicks, because the screen clears both itself when "Allow
  multiple selections" goes On (it saves, and the read-back has neither). To see the server's words, use the screen's own
  Update with the two settings kept in that request (17 Dec retest).
- Values: sent/answered as `[{uuid, value, display_value}]`; unknown ids and ids of other lists are dropped silently.
  Excel cells use "; " between labels.
- Dependent shape: the list picker never makes a dependent link. Make one by update: child `dropdown_data` =
  its own link + `&parent_filters[<parent list key>]={{<parent key_attribute>}}`. The builder then greys the parent's
  switch with the tip "Other dropdowns depend on this column, so it can't allow multiple selections".

## Traps
- An update that sends `configurations` / `terms_and_conditions` REPLACES them — copy them from the read.
- A deleted template cannot be updated or brought back — delete only your own "QA " copies.
- Cloudflare answers 403 "Attention Required" to any link whose query contains the word "example" (bodies are fine).
- Global-sheet Dropdown starts as Participant on the builder; the card's Creator/Participant chip is a toggle button.
- List options: switching one OFF is one-way by request. `PUT widget_data_mapping/update` finds only ACTIVE rows, so it
  cannot switch it back on; `POST` makes a NEW row with a new uuid (old picks keep the old one). Switch an option off
  only on our own "QA " list and only after the tester says yes (17 Dec).
- Option labels can carry a trailing space ("X "). Match options with "contains" (Playwright `hasText`), never with an
  exact `^…$` pattern (17 Dec).
- Events, bids and counter offers on these templates: `agents/recipes/event-screens-bid-counter-offer.md`.
