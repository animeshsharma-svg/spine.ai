# Helper scripts — the tricks earlier runs worked out, ready to reuse

Every run between 16 and 21 Dec had to invent small scripts for things spine's tools could not do yet. They lived in each
run's own folder, so the next run could not find them. They are collected here, cleaned up (no fixed paths, no company
ids, no secrets) and explained in plain words. Folder: `agents/recipes/helpers/`.

## Before the first use

- **Run them from the repository root.** TypeScript ones with the prototype's tsx:
  `prototype/node_modules/.bin/tsx agents/recipes/helpers/<group>/<file>.ts …`; `.mjs` ones with `node`; `.sh` directly.
- **Work folder `W`** — where sign-ins leave their header files (`h-<who>.txt`), browser sessions (`state-<who>.json`)
  and the last answers. Set `W=prototype/data/evidence/<run>/work` for each run. That place is git-ignored; never point
  `W` anywhere that gets committed.
- **Private settings** — `agents/recipes/helpers/local.env` (git-ignored, never printed, never committed) holds the
  internal addresses (the test mailbox `MAILPIT_URL`, the sandbox `SBX_API`, preview builds) and the sandbox code
  `SBX_OTP`. Ask Animesh for the values. Without it, the mail and sandbox helpers say what is missing and stop.
- **The API framework** — the sign-in helpers use the `procol test` folder beside the checkout (or `PROCOL_TEST`).
- **Safety rules stay on:** no SMS is ever sent (verify-only sign-in), the database is read-only, test vendors must be
  `qa_…@example.com` with a name starting "QA ", event titles start "QA ", and only records this run made are changed.

## Signing people in — `session/`

| Helper | What it does, simply | Run it |
| --- | --- | --- |
| `signin-db.mjs` | Signs any existing buyer user in **without an SMS**. It reads their phone and the company's test code from the read-only database itself, so nothing is typed or shown. Works for companies spine's own sign-in list does not know yet. | `node agents/recipes/helpers/session/signin-db.mjs <who> <company id> <user id>` |
| `signin.mjs` | The same, when you already have the phone and code in an env file (`PHONE_PREFIX`, `PHONE`, `CODE`). | `node …/session/signin.mjs <who> <env file>` |
| `sandbox-signin.ts` | Signs a buyer or a vendor in on a **sandbox / preview build** (rfx-qa), no SMS. | `tsx …/session/sandbox-signin.ts <key> buyer\|vendor <user id>` |
| `storage-state.mjs` | Turns the header files into a **browser session**, so the browser opens Procol already signed in (buyer and vendor in one file). For a preview build set `STATE_API`, `BUYER_ORIGIN`, `VENDOR_ORIGIN`. | `node …/session/storage-state.mjs <buyerKey\|-> <vendorKey\|-> <out.json>` |

Each sign-in leaves `h-<who>.txt` (for requests) and `state-<who>.json` (for `browser_set_storage_state`) in `W`.

## Sending requests — `api/`

| Helper | What it does, simply | Run it |
| --- | --- | --- |
| `call.sh` | Sends **one request as a signed-in person** and prints `HTTP \| code \| message`; the full answer is saved. Retries a GET whose answer came back cut short. `BASE=$SBX_API` for a sandbox. | `agents/recipes/helpers/api/call.sh <who> GET "v1/trade/<uuid>"` |
| `replay.sh` | **"Copy what the screen does"**: do the action once on the screen, save the request it sent, then replay it with one thing changed (a quantity, a status, a field). Use it when no ready tool does the action. A refusal only counts after re-reading the record. | `…/api/replay.sh <who> POST <path> <recorded.json> '.qty = 0' zero-qty` |
| `q.mjs` | Reads the database **read-only** (a rolled-back read-only transaction; anything but SELECT is refused). | `node …/api/q.mjs "select … where id = \$1" '[123]'` |

## Emails — `mail/`

| Helper | What it does, simply | Run it |
| --- | --- | --- |
| `mailpit.sh` | Reads the **test mailbox**: which mails went out, to whom, how many per person; opens one mail; saves an attachment (Procol sends some exports only by mail — export, then fetch the file here). | `…/mail/mailpit.sh search "<words>" [since]` · `count` · `get <id>` · `part <id> <n> <file>` |

## Who may act — `access/`

| Helper | What it does, simply | Run it |
| --- | --- | --- |
| `can-act.sh` | For an onboarding or a quote, asks Procol **"can this person take action?"** as each signed-in person, in one line. For a button that must be hidden, also look at the screen as that person. | `…/access/can-act.sh <trade uuid> <response uuid> admin teamA teamB` |

## Vendor onboarding — `vendor/`

| Helper | What it does, simply | Run it |
| --- | --- | --- |
| `vendor.ts` | **Signs a QA vendor up and in**: first sign-in, accepts the company's invitation, signs in again, leaves its header file and browser session. | `TENANT=<company id> tsx …/vendor/vendor.ts <key> qa_x@example.com "QA X"` |
| `start-onboarding.sh` | **Starts onboarding** for chosen vendors from a template (what the screen's Start Onboarding does). | `…/vendor/start-onboarding.sh <who> <vendor uuid> "QA … title"` |
| `vfill.ts` | **Fills and submits the vendor's whole onboarding form by request** — text, numbers, dates, dropdowns (including ones that depend on another), attachments. `opts` lists dropdown choices first. | `tsx …/vendor/vfill.ts <who> <trade> <vendor company> <response> fill` |
| `vfill-loop.sh` | Fill → submit → add the field the form still asks for → repeat, until the form goes through (rules make extra fields required). | `…/vendor/vfill-loop.sh <who> <trade> <vendor company> <response>` |
| `fillform.js` | Fills the form **on the screen**, field by field, and submits — for cases about what the screen does. Playwright snippet: replace `__CFG__`, run with `browser_run_code_unsafe`. | see the header of the file |
| `typefield.js` | Types a value **by hand** into a field — the control when checking a prefill or a rule. Playwright snippet. | replace `__STEP__` |
| `readform.js` | Reads the form **as the screen shows it**: every label, its value, read-only or not. Playwright snippet. | run as is |
| `draftvals.sh` | Reads the vendor's saved form **field by field** from the API (`field \| value \| draft value`). | `…/vendor/draftvals.sh <quote_details.json> [names.tsv]` |
| `bulk-sheet.py` | Fills the company's **vendor bulk-upload sheet** with test rows; upload it on the screen and judge each row's status. | `python3 …/vendor/bulk-sheet.py <format.xlsx> <rows.json> <out.xlsx>` |

## Screen snippets — `screens/` (Playwright, run with `browser_run_code_unsafe`)

| Snippet | What it does, simply |
| --- | --- |
| `pr-add-po-close.js` | On Purchase Requisitions > Open: ticks the chosen line items (across pages), Actions > **Add PO & Close**, fills PO number / date / file, submits, and returns what the screen said and sent. |
| `publish-event.js` | Publishes an event from the create screen and **unticks "Publish as open tender"** (it is ticked by default — a trap). |
| `field-shots.js` | Takes a **close-up picture of each named field** (and the full page) for proof. |

## Sheets and pictures — `sheets/`

| Helper | What it does, simply | Run it |
| --- | --- | --- |
| `results.py` | Keeps each case's result on disk as it finishes, then gives the Google Sheet **one block at a time** (writing row by row shifted rows when one was empty — 21 Dec). | `W=… python3 …/sheets/results.py set <ID> Pass "<actual>"` · `block <first> <last>` · `tally` |
| `picture-server.py` | Lets the Google Sheet page load screenshots from this Mac so they can be **placed inside cells**. Read-only; stop it after. | `python3 …/sheets/picture-server.py <folder> <port>` |

## Asking spine first — `spine/`

| Helper | What it does, simply | Run it |
| --- | --- | --- |
| `route-all.sh` | Before a run, asks spine **how it would run every case** of a sheet and what it cannot do yet. Spine must be running. | `…/spine/route-all.sh <sheet id> <ids.txt>` |

## Requests worth knowing (send them with `call.sh`)

| What | Request |
| --- | --- |
| Add a person to a team | `POST teams/add_member_dashboard` `{team_uuid, users:[{uuid, role}]}` |
| Change a member's role / bring a member back | `POST teams/edit` `{id:<member uuid>, role, status:"active"}` |
| Remove a member | `POST teams/remove_member` `{member_uuid}` |
| Change what a team covers (locations, categories) | `PATCH teams/<team uuid>` `{name, team_type, …}` · read it back `GET teams/<team uuid>` |
| Invite a vendor with categories, city and tax type | `POST invitations/send_invite` `{category_ids, city_id, tax_type_country_mapping_id}` |
| Extend an onboarding event's time | `PATCH trade/<uuid>` `{increase_auction_time, remarks}` |
| A template's fields and where each prefill comes from | `GET templates/<uuid>` (look at `auto_fetch_hash`) |
| A vendor's onboarding form as saved | `GET v1/trade/<event>/quote_details/<response>` (then `draftvals.sh`) |
| End submission / evaluation early (own live rounds) | `PATCH trade/<stage uuid>` `{force_end:true, remarks}` — refused on companies that do not allow it |

## Agents with no shell (spine's Home case agent): the same helpers as procol tools

| Tool | Helper behind it |
| --- | --- |
| `helper_signin` | `session/signin-db.mjs` (approved companies only) |
| `can_act` | `access/can-act.sh` |
| `mail_search`, `mail_open` | `mail/mailpit.sh` |
| `vendor_signup` | `vendor/vendor.ts` (approved companies, QA vendors only) |
| `vendor_form` | `vendor/vfill.ts`, `vendor/vfill-loop.sh` (only a vendor signed up in the same run) |
| `vendor_form_read` | `api/call.sh` + `vendor/draftvals.sh` |
| `start_onboarding` | `vendor/start-onboarding.sh` (approved companies, "QA " titles) |
| `vendor_bulk_sheet` | `vendor/bulk-sheet.py` |
| `screen_snippet` | the Playwright snippets in `screens/` and `vendor/`, settings filled in, for the browser's run-code tool |

They live in `agents/procol-mcp/helpers.ts`; the tool server starts fresh for every case, so a change there reaches the
next case without restarting spine.

## Still needs a person

- **Hidden settings** — switching one needs a staff-console session (console.ag-ri.in).
- **Template Studio copies** — staff console too.
- **Approvals that reach a customer's real people** — never used for tests; ask the tester for a QA approver.
