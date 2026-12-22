# Sourcing roles (Jindal) — who may do what in sourcing, PRs, POs, intake and vendors

Hand-written. Two models, in order: **V2 "action keys" (live on Jindal UAT from 15 Dec 2026)** first, then the 10 Dec
CRUD-switch model kept as history. How to RUN a permission test: `.claude/skills/procol-setup/references/roles-permissions.md`.

## V2 — action keys (dev guide of 15 Dec; backend `feat/jindal-dev-role-based-permission` @ c378dac, 16 Dec)
- Applies when the company setting **role_based_permission_module** is On and **permission_v1** is Off (Jindal 54986).
  Companies without it work as before (must be proven: AMNS, Decathlon).
- A user may do a sourcing, PR, PO, intake or vendor action only if one of their roles grants that action's **key**,
  written `group.action` (e.g. `event.create`, `bid.unlock_sealed`). 99 keys in 16 groups:
  event (view, create, update, publish, reschedule, extend, force_close, withdraw, amend, add_stage, move_to_auction,
  manage_lots, manage_auction_settings, manage_masking, manage_participants, reject_participant, transfer_ownership,
  link_pr, export) · template (view, manage) · bid (view, export, submit_surrogate, edit_vendor_bid, reject,
  update_status, unlock_sealed, approve_unregistered) · negotiation (counter_offer, request_best_offer, revoke_request) ·
  evaluation (send_for_evaluation, submit, manage_evaluators, reopen) · award (view, create, submit, discard,
  request_in_principle, create_po, create_contract) · po (view, export, create, amend, push_to_erp, push_dms) · pr (view,
  create, update, assign, close, delete_reject, restore, hold, reorder, unlock_dormant) · intake (view, create, update,
  share, withdraw, delete, retry_pr) · vendor_onboarding (view, initiate, request_update, evaluate, surrogate_fill,
  request_amendment, resolve_amendment, send_for_approval, approve, reject, withdraw, resubmit, reonboard) ·
  vendor_assessment (view, create, evaluate, resolve) · capa (view, create, resolve) · vendor (view, update, link,
  blacklist, delete, create_code, revalidate) · approval_flow (view, manage, modify_request) · product (view, manage) ·
  workspace (access).
- **Roles** add up: a user's keys = roles given directly + roles of their active teams. Nothing takes a key away. A role
  change works on the next request.
- **Blocked**: the server answers "You are not authorized to perform this action" (455) or 101; unlocking sealed bids
  answers 10; a surrogate bid without the key answers 165 "Cannot place bid on trade by your own company". Nothing changes.
- **Who skips**: only the company super admin. Vendors are never checked. Procol staff: the guide says they are blocked
  like anyone without the key — but the code of 16 Dec still lets them through (open question).
- **Roles screen**: only the company super admin changes roles; nobody changes their own; it lists only keys of Jindal's
  modules; a key of a module Jindal does not have is refused (422); removing a key always works. P2P modules (e.g. P2P
  purchase order) keep Create / Read / Update / Delete switches on the Roles screen.
- **An event edit needs every key it touches**: ending submission early needs `event.force_close`, publishing
  `event.publish`, withdrawing `event.withdraw`, masking `event.manage_masking`, evaluators `evaluation.manage_evaluators`.
- **workspace.access** opens the home page, approvals and the award / PO forms. By seed only role_super_admin has it; the
  test set-up gives it to the roles that need those pages (a change to real roles — the tester decides).
- Products open with product.view / product.manage / event.create / event.update; templates with template.view or event.create.
- **Not decided by keys**: event visibility (owner-only, plant / team), the PR list (only PRs assigned to me), the users /
  teams / settings pages (old team rules), the Clara AI assistant.
- Button hiding is not on UAT yet: a button can show and its action be refused — the server decides.

### Jindal roles (seeded from the client sheet of 14 Dec; check the Roles screen before testing)
| Role | Can do |
|---|---|
| role_buyer | create, edit, transfer events; view bids, surrogate bid; award, create PO and contract; invite vendor, fill onboarding for a vendor; view and assign PRs |
| role_super_associate | as buyer, except filling onboarding for a vendor |
| role_associate | create, edit, transfer events; view bids; create PO and contract; invite vendor; view PRs |
| role_category_manager | edit and transfer events; templates; view bids, surrogate bid; create contract; view and assign PRs |
| role_section_incharge | edit and transfer events; view bids; view and assign PRs |
| role_tower_manager | view events and bids, surrogate bid; award, create contract; view and assign PRs |
| role_admin | view events and bids, surrogate bid; fill onboarding for a vendor; create vendor code; view PRs; manage approval flows |
| role_pr_creator | view events; view and create PRs |
| role_purchase_hod | view events, bids and PRs |
| role_view, role_finance_head, role_technical_reviewer | view events and PRs |
| role_auditor, role_approver | view events |
| role_vendor | nothing (vendors are not checked) |
| role_super_admin | every key except create PR and manage approval flows |

Seen 18 Dec: role_buyer holds 28 keys (no po.*, no bid.export, no evaluation.*) and still carries old 10 Dec grants
(auction / bid / evaluation / event vendors switches) next to them.

### Test users (guide)
Arjit Biswas buyer · Anurag Patel associate (Terms of Use not accepted) · Abhishek Mishra admin · Aditya Vardhan approver ·
Akshaya Singh auditor · Anil Redhu finance_head · Amrish Ray category_manager · Anju Uppal pr_creator · Ansuman Kumar
purchase_hod · Anuj Mankasia section_incharge. Each: one allowed and one blocked action, on the screen and the API.

### The dev test plan (five parts) and release gate
1 each key on its own (e.g. event.view alone cannot edit; event.update alone cannot publish / extend / force-close;
award.create alone cannot discard; bid.submit_surrogate alone cannot reject a bid or change its status; pr.view alone
cannot assign; unlocking sealed bids needs two different users both holding bid.unlock_sealed) · 2 roles and users (two
roles add up, role through a team, empty role, removed then given back, super admin, Procol staff, vendor, non-super-admin
changes a role → 403, own roles → refused, foreign module key → 422) · 3 same action through other paths (screen, API,
mobile API, Excel upload, another event's id — 64 APIs with no automated test yet) · 4 rules keys do not replace
(visibility / plant / company, ownership transfer by a non-owner, someone else's draft award, event not allowing buyer
surrogate bids, PR not assigned) · 5 companies without the setting unchanged. Open items: who besides super admin gets
workspace.access / product.* / pr.consolidate; P2P bulk report and upload jobs not checked; mobile PO opens with only a
company check; button hiding not deployed.

## Not bugs on Jindal (other Jindal settings, whatever the role)
- Few events in the list / another plant's events missing / event page only for the owner (`restrict_event_visibility_to_owner`).
- PR list empty: only PRs assigned to the user (`restrict_pr_list_to_assignee`); without pr.view the PR page is hidden.
- Home page, award form or approvals missing: the role lacks workspace.access.
- A Procol user blocked (V2: expected per the guide); a vendor bids without a role; Clara not blocked; a shown button fails.
- PR bulk upload, offline closure, partial closure, PR reject and hold are switched off for Jindal — PRs come from SAP.
- Contracts follow the event's source: the award's "Create PO form" works only for events made from a PR.
- Submitting an award with no approval flow selects it at once and generates a sourcing PO.

---

## History — the 10 Dec 2026 model (Create / Read / Update / Delete switches per module), run of 306 cases
Written by hand from the Jindal UAT run of 10 Dec 2026 (306 cases, backend branch `jindal-dev`, PR #18808). Not generated.

### When roles decide
- Only for a company with the setting **"Role based permission module" On** and **"Permission v1" Off** (today: Jindal, 54986).
- A **Role** is a named set of switches on Settings → Roles → a role → Permissions. A user can hold several roles; their switches add up.
- A switch is a module plus an action: Create, Read (View), Update (Edit) or Delete.
- **Member / Manager / Admin no longer matter for sourcing** on such a company: an Admin-type user with no role cannot create an event;
  a Member with the Buyer role can. Seen live: the same user with the Buyer role gave identical answers as Member type and as Admin type.

### What each module covers (only these come from roles)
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

### Hybrid mode
Everything else — Products, Users, Teams, the P2P "Purchase Order" page (flexi, with "+ New"), dashboards — still follows the
**team** rules (team type and Member / Manager / Admin in that team). A user in no active team gets nothing there.

### Who skips the checks
Vendors (they bid and onboard with no role), super admins, Procol staff users. Users of type "Admin" are NOT a bypass.

### A blocked action
- Server answer: "You are not authorized to perform this action" (455) or "You are not allowed to perform this action" (101);
  surrogate bid without Bid Create: 165 "Cannot place bid on trade by your own company".
- **The screen does not always hide the button**: Create Event (Events page) and Create New Version show for users without
  the switch; Invite Vendor / Bulk Upload show without Vendor onboarding Create (PRM-B01, PRM-B02). A hidden button is not
  proof either way — always send the call.
- A role change works on the very next call — no sign out needed.

### Not bugs on Jindal (other Jindal settings, whatever the role)
- Event pages open only for the owner (setting "restrict event visibility to owner"; also approver, chat-assigned, shared,
  super admin, Procol staff). A user with Event Read sees the list and can open the round by API, but the event page answers 101.
- The event list shows only my own / approved / chat-assigned / shared events; events of another plant don't show.
- A user sees an event only if one of their teams covers the event's plant or category.
- The PR list shows only PRs whose line items are assigned to me.
- PR bulk upload, offline PR closure, partial closure, PR reject and PR hold are switched off for Jindal — PRs come from SAP.
- Contracts are on and follow the event's source: the award's "Create PO form" works only for events made from a PR.
- Submitting an award with no approval flow selects it at once and generates a sourcing PO (even without a PO switch).

### Known issues (record, don't file as new)
- Unlock sealed bids: finance users are in the picker but need Bid Update.
- Edit event asking for Event Create — NOT seen on 10 Dec (edit worked with Read + Update).
- Ask for changes still needs the Vendor Management team.
- A Procol user can't discard someone else's draft.
- Surrogate revision on offline events.
- Create PO from award needs Proposal Create, not PO Create (seen: award submit made a PO without any PO switch).
- The mobile PO opens with no role check (mobile-only calls refuse a web session and sign it out — test on the app).
- Team lead dropped on save; new team members forced to Member (seen: added as Manager, saved as Member).

### How spine signs in as a role user (no code typed, no SMS)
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
