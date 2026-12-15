# Sourcing roles (Jindal) — who may do what in sourcing and PRs

Written by hand from the Jindal UAT run of 10 Dec 2026 (306 cases, backend branch `jindal-dev`, PR #18808). Not generated.

## When roles decide
- Only for a company with the setting **"Role based permission module" On** and **"Permission v1" Off** (today: Jindal, 54986).
- A **Role** is a named set of switches on Settings → Roles → a role → Permissions. A user can hold several roles; their switches add up.
- A switch is a module plus an action: Create, Read (View), Update (Edit) or Delete.
- **Member / Manager / Admin no longer matter for sourcing** on such a company: an Admin-type user with no role cannot create an event;
  a Member with the Buyer role can. Seen live: the same user with the Buyer role gave identical answers as Member type and as Admin type.

## What each module covers (only these come from roles)
| Module (name on the Roles screen) | Create | Read | Update | Delete |
|---|---|---|---|---|
| Event (`trade`) | create, clone, event from PR | open / view | edit, lots, new version, reopen line items | – |
| Event vendors (`event_audience`) | add vendor to a live event | – | – | remove vendor, reject participant |
| Bid, buyer side (`bid`) | surrogate bid, bid Excel | – | revise surrogate, reject bid, change status, unlock sealed bids | – |
| Evaluation (`evaluation`) | score / submit, send to evaluation | – | ask for / resolve re-evaluation | – |
| Award (`proposal`) | start award, add response, submit, awarding sheet (own draft), close bid | – | – | discard own draft |
| Auction (`auction`) | move RFQ to auction | – | – | – |
| Ownership transfer (`event_ownership_transfer`) | change event owner (own events; new owner in the same team) | – | – | – |
| PO (`po`) | create / retry PO | PO list | edit PO, amendment | – |
| Approval flows (`approval_flows`) | create | list | edit | delete flow (step removal is NOT checked — bug PRM-B05) |
| Vendor onboarding (`sourcing_vendor_onboarding`) | invite, start onboarding | view form | edit, submit, reject, withdraw, resolve | – |
| PR (`pr`) | create | list, open | assign / unassign / transfer, delete line items | – |

The Roles screen shows a Delete switch on Event, PO and PR too — it grants nothing (PRM-B04). Module names on the screen are
internal names like `trade` and `event_audience` (PRM-B03).

## Hybrid mode
Everything else — Products, Users, Teams, the P2P "Purchase Order" page (flexi, with "+ New"), dashboards — still follows the
**team** rules (team type and Member / Manager / Admin in that team). A user in no active team gets nothing there.

## Who skips the checks
Vendors (they bid and onboard with no role), super admins, Procol staff users. Users of type "Admin" are NOT a bypass.

## A blocked action
- Server answer: "You are not authorized to perform this action" (455) or "You are not allowed to perform this action" (101);
  surrogate bid without Bid Create: 165 "Cannot place bid on trade by your own company".
- **The screen does not always hide the button**: Create Event (Events page) and Create New Version show for users without
  the switch; Invite Vendor / Bulk Upload show without Vendor onboarding Create (PRM-B01, PRM-B02). A hidden button is not
  proof either way — always send the call.
- A role change works on the very next call — no sign out needed.

## Not bugs on Jindal (other Jindal settings, whatever the role)
- Event pages open only for the owner (setting "restrict event visibility to owner"; also approver, chat-assigned, shared,
  super admin, Procol staff). A user with Event Read sees the list and can open the round by API, but the event page answers 101.
- The event list shows only my own / approved / chat-assigned / shared events; events of another plant don't show.
- A user sees an event only if one of their teams covers the event's plant or category.
- The PR list shows only PRs whose line items are assigned to me.
- PR bulk upload, offline PR closure, partial closure, PR reject and PR hold are switched off for Jindal — PRs come from SAP.
- Contracts are on and follow the event's source: the award's "Create PO form" works only for events made from a PR.
- Submitting an award with no approval flow selects it at once and generates a sourcing PO (even without a PO switch).

## Known issues (record, don't file as new)
- Unlock sealed bids: finance users are in the picker but need Bid Update.
- Edit event asking for Event Create — NOT seen on 10 Dec (edit worked with Read + Update).
- Ask for changes still needs the Vendor Management team.
- A Procol user can't discard someone else's draft.
- Surrogate revision on offline events.
- Create PO from award needs Proposal Create, not PO Create (seen: award submit made a PO without any PO switch).
- The mobile PO opens with no role check (mobile-only calls refuse a web session and sign it out — test on the app).
- Team lead dropped on save; new team members forced to Member (seen: added as Manager, saved as Member).

## How spine signs in as a role user (no code typed, no SMS)
1. API: `POST /v1/verify_otp` with the company's UAT login code and the user's phone — on UAT the code is accepted without a
   `generate_otp` call, so the user's real phone gets no SMS. The code is read from the database (`master_configurations`
   `uat_login_otp`) or given by the tester — never printed. Session saved in `procol-ui-tests/.auth/jindal-<user>.json`.
2. Screen: the browser pane cannot reach a local hand-off server, so the page signs itself in (reads the app key from its own
   bundle, looks the user's phone up as the super admin, then sets the four `procol_*` localStorage keys and
   `procol_current_selected_api`). The Jindal preview build defaults to `jindal-dev.ag-ri.in`; the run used `amns-test-v1`.
3. Code 705 (Terms of Use): accept only for `qa_…@example.com`; for anyone else ask the tester (Anurag Patel was run as the QA user
   with the Associate switches instead).
4. One-at-a-time switch checks: a QA user holding only the role `qa_spine_permission_test` (role names must be snake_case); its
   switches are set exactly by the super admin before each case (`status: "active"` / `"in_active"`). It must be in a team
   that covers the event's plant/category to see QA events.
