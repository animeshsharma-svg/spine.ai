# Domain lessons — hard-won rules about Procol events (spine.ai)

Each section is one rule learned by running spine.ai against Procol UAT, with where it is true. Codes, tokens and
OTP values are never written here.

### Lesson: the backend rewrites the phone number before an OTP login
For a phone login the backend always rewrites the phone parameter to `phone_prefix + "/" + phone` before looking the
user up (procol-backend params_auth.rb check_phone_and_prefix), and the users table stores phones as "+91/<number>".
So send the local number and the prefix separately; a user whose stored phone is malformed can never sign in by phone.
Where: procol test/src/auth/uatOtp.ts, procol test/src/auth/login.ts.

### Lesson: buyer (web console) users get login codes by phone only
On UAT a console (buyer) user is sent the one-time code by phone only. Asking for it by email is refused with code 5
"Not authorized" (check_otp_on_email_allowed). Vendors sign in by email. The UAT backend also accepts, besides the code
it sent: the user's company's own `uat_login_otp` (per company — PROCOL DEMO and Demo Account 2 differ), for a vendor
the codes of the buyers it deals with, and a master code when no user matches (app/models/otp.rb get_otp_for_uat).
The framework tries the tenant company's code first. Never print a code.

### Lesson: code 705 means the user has not accepted the Terms of Use
Code 705 "Please accept the Terms of Use and Privacy Policy to login" comes back when the OTP was right but the user
never accepted the current Terms of Use (users_controller verify_otp). spine.ai accepts the terms automatically ONLY
for its own test users `qa_…@example.com` (procol test/src/auth/login.ts QA_TEST_EMAIL); for a real person it stops and
says so.

### Lesson: the technical round may not end after the price round (712)
In an event with a technical round (RFP) and a price round (RFQ), the RFP bid end time must not be later than the RFQ
bid end time, else 712 "RFP duration exceeds RFQ end time. Please adjust." (HTTP 422). Checked when a stage is
added/edited (trade_controller_helper.rb:643-674 validate_rfp_rfq_bid_end_time) and when the event is published
(event_groups/update_service.rb:311). Skipped for draft rounds and when `from_mcp` is present.

### Lesson: evaluation scores come from the event's own score scale
An evaluator's score must be a key of the event's `evaluation_score_label_mapping` (the RFP's, else the company's) —
it is not a fixed 1–10. Demo Account 2 scores 0–5 (labels TNA … P1). Any other number is refused with 422 code 2
"Insufficient parameters" (evaluations/validate_service.rb valid_form?); a score of 0 needs a remark. Submitting
evaluations returns the proposal status "draft" when an approval flow applies, "selected" otherwise.
Where: src/checks/eventJourney.ts scoreScale, src/checks/biddingMatrix.ts.

### Lesson: only QA test vendors are ever invited
Tests invite ONLY QA test vendors (spine.ai table qa_vendors; procol test/src/flows/vendors.ts prefers them and throws
NoQaVendorError instead of falling back). Never a real supplier: earlier silent fallbacks invited real vendors to test
events (fixed 8e9ec0d, 8a1624f, 4171aa3). Real vendors only with SPINE_ALLOW_REAL_VENDORS=1. GMMCO has no QA vendors
by design (real customer tenant), so vendor steps there do not run. New users/emails are `qa_<stamp>@example.com`.

### Lesson: line-item units must be units the client really has
A line item's unit is looked up among the client's units (Unit.for_company); an unknown one is refused with 495
"The unit <x> is not present". GMMCO accepts only its own units (material codification on) — Procol-wide units such as
"unit", "litre", "metre" are refused, and 83 of its active products are linked to such units. Demo Account 2 has no
"KG" unit, yet its pricing templates default to KG, so an API call that keeps the template's default unit is refused
(495) while the screen works (it uses the product's unit). Where: src/model/snapshots/*.json findings.

### Lesson: never ask the wrong app — a buyer token on a vendor API signs the buyer out
Every request carries an app key (buyer web console = client_admin_dashboard, vendor website = agribid_website). The
backend checks the session, then the app's allow-list (api_auth.rb:11-12). A request the app may not make is answered
401 "This app is not authorized to use this API", and every 401 marks the session in_active (json_helpers.rb:31-35) —
the buyer is signed out of the platform run AND the real web console. One buyer call to POST /v1/bids (vendor-only)
made the next 45 cases answer "Authentication failed". All requests go through guarded senders (engine.ts apiAttempt,
apiPlanRunner.ts send) that consult src/checks/appAccess.ts (data/app-access.json).

### Lesson: per-client settings change event behaviour
The same test behaves differently per client because company settings switch features on and off (BOQ allowed, draft
projects, bid masking, buyer can edit bid, material codification, allowed vendor statuses, default units,
trade_config.default_* fields). spine.ai reads them per client (config/featureGates.json, src/checks/featureGates.ts,
src/model/snapshots) and greys out a case whose feature is off instead of failing it.

### Lesson: an untyped HTTP 500 is always a defect; "couldn't tell" is never a pass
A documented refusal carries a code and message from config/locales/en-IN.yml. An HTTP 500 without a typed error is
always a defect (render_error_json falls back to 500 only when no status is known, json_helpers.rb:19). A result the
automation could not judge — "couldn't tell" (inconclusive) — is never counted as pass, and never as a product failure.

### Lesson: a recorded failure is a bug only if it reproduces on its own fresh test event
About a quarter of recorded crashes (2026-10-01) were false alarms from a SHARED test event: one wrongly-typed update
leaves the event refusing every later update, and a failed withdraw makes the next correct withdraw answer 500. So
every failure is re-run on its own fresh test event before it is reported; the case runner rebuilds the shared copy
after a crash or withdraw (server.ts guardSandbox, eventJourney rebuildForCases) and runs destructive cases last.

### Lesson: every wait is bounded
A run once sat idle forever because one pre-case wait never settled. Every wait now has a time limit and a stated
fallback (bounded()); the Procol DB pool has connection and query timeouts.

### Lesson: how an event is built through the API
Event = event group (draft) → stages added with POST /trade/template_input: technical round = rfx_mode "rfp" with a
technical (type "rfi") template, price round = "rfq" with a pricing (type "trade") template, auctions. Then PATCH
/event_groups/:uuid with status "active" and draft_trade_request_uuids publishes it. Templates come from GET
/templates?type_identifier=<rfi|trade>&hide_onboarding_v2_templates=true → {default:[], saved:[]}; the old framework
silently took the first default template — the platform must choose one on purpose.

### Lesson: Procol itself is never changed by testing
Procol's database is read with SELECT only; no configuration changes, no deletes of real records, no emails or invites
to real addresses. Anything created on UAT is a test record named QA_Platform_… or API_Test_….

### Lesson: a template change is saved only by Update (template settings are the exception)
On an RFQ/Auction template nothing is saved until Update — not a new column, not Terms & Conditions ("Done" only closes
the pop-up), not Ranking Criteria. Share is the exception on a saved template: its Done saves at once ("Updated Shared
Users!") and History records it then; only Viewer is accepted (seen 4 Dec afternoon). Leaving the page loses it all. Template settings are the opposite: in
Configurations → Template configurations each switch saves on the click ("Configuration successfully updated").
Where: seen 4 Dec 2026 on rfx-qa-main (DLF Hospitality); knowledge/product/25-templates.md.

### Lesson: what the template builder refuses
"Invalid regex pattern" under a Participant Text column's Format (regex) box makes Update fail with "Please enter correct
details in Quote Sheet"; a wrong formula fails with "Invalid Formula for <column>"; deleting the default "Quantity
Available" fails with "Invalid Formula for Total Amount" (Total Amount uses it). CBD Field can be On for only one Global
Sheet Amount column. Creator Attachments and Participant Attachment can be added once per sheet. The default Price column
has no Prefix / Suffix (a Price column added with Add Column has them). An RFP section must keep one question ("Section
must have at least one question."). A refused Update writes nothing to History.
Where: seen 4 Dec 2026 on rfx-qa-main.

### Lesson: renaming a template column changes its key
Renaming a saved column also changes its Key Attribute (qa_price_custom → qa_price_2_custom), and Duplicate makes
"<name> Copy" with a new key. A case that refers to a column by key must read the key again after a rename.
Where: seen 4 Dec 2026 on rfx-qa-main.

### Lesson: template History is written in the background
A template's History entry usually shows within seconds of Update, but twice it took over a minute. Open History again
(up to about two minutes) before judging that a change was not recorded. RFP and intake templates show History only after
Edit; a brand-new template has none until its first save; a deleted template's history cannot be opened.
Where: seen 4 Dec 2026 on rfx-qa-main.

### Lesson: a company login cannot copy a template, and calling the copy API signs it out
Copying a template is a support-console action (Controls → "Copy a template"). From a company login the copy request
(POST /templates/<id>/duplicate) is refused 401 "This app is not authorized to use this API" and the session is ended —
the same wrong-app sign-out as any console-only API. Do not call it from a buyer session; use the support console.
Where: seen 4 Dec 2026 on rfx-qa-main (twice).

### Lesson: test template changes only on a QA template you made
Make a QA template (Templates → Create Template → RFQ/Auction or RFP, named "QA … <date>") and change only that. Option
lists made in a Dropdown column become company lists and editing their options changes every template using them, so
never edit an existing company list. Template settings switched for a test must be put back.
Where: 4 Dec 2026 run rules.

### Lesson: a hidden button is not a block — always send the API call
On a roles-on company the screen and the server disagree in both directions: Create Event, Create New Version, Invite Vendor
show for users the server refuses, and some refusals have nothing on screen. For every blocked case send the same call with
that user's session and read the record before and after; for every allowed case read it back.
Where: Jindal UAT, 10 Dec 2026 (PRM-B01, PRM-B02).

### Lesson: Member / Manager / Admin don't decide sourcing when roles are on
With "Role based permission module" On and "Permission v1" Off, sourcing and PR follow the user's roles only — the same user
with the Buyer role answered identically as Member and as Admin type; an Admin with no role is refused everything in sourcing.
Products, users and teams still follow the team (Member / Manager / Admin in a team). Super admins, Procol staff and vendors skip.
Where: Jindal UAT, 10 Dec 2026.

### Lesson: on a role-based-permission company, decide the expected answer from the guide, then check what the user holds
The role a user holds today can differ from what the guide or the client's matrix says it should (10 Dec: 8 matrix
differences; 18 Dec: role_buyer still carries old switches). Write expected allowed / blocked from the guide, read the
user's keys (perm_whois) before the call, and report a difference between the two as a question — never let the role's
current keys become the expected result.
Where: Jindal UAT, 10 and 18 Dec 2026.

### Lesson: a refusal is only a key refusal when the user lacks the key
Jindal answers 101 / 455 for owner-only events, another plant, someone else's draft and unassigned PRs even when the user
holds the key — and some endpoints check the input before the key. Before counting a refusal as "blocked by the role",
check the user lacks the key; before counting an input error as "allowed", check the key was reached (a valid body on our
own record). The perm_probe tool prints which one it was.
Where: Jindal UAT, 10 Dec 2026 (EVT, AWD cases) and the V2 code of 16 Dec.

