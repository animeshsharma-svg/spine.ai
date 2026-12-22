# Role-based permissions ("action keys") — how to set up and run a permission test

Written 18 Dec 2026 from the Jindal runs: 10 Dec (306 cases, old CRUD-switch model, done by hand by Claude) and the V2
change of 15–16 Dec (dev guide "Jindal sourcing permissions: testing guide", backend branch
`feat/jindal-dev-role-based-permission` @ c378dac). Every call Claude made by hand on 10 Dec is now a guarded tool in the
procol MCP (`perm_*`, file `agents/procol-mcp/permissions.ts`). Read this whole page before the first permission case.

## 1. When this applies
A company with setting `role_based_permission_module` = true and `permission_v1` not true. `perm_start` reads both.
Today: Jindal UAT 54986 (screen https://client-jindal-dev.preview.procol.tech, server https://amns-test-v1.ag-ri.in/api,
database = the UAT database, VPN needed). Companies without the setting must behave exactly as before (plan §5).

## 2. The model (V2, from 15 Dec) — what the server does
- **Action key** = one business action, `group.action`. 99 keys in 16 groups (event 19, template 2, bid 8, negotiation 3,
  evaluation 4, award 7, po 6, pr 10, intake 7, vendor_onboarding 13, vendor_assessment 4, capa 3, vendor 7,
  approval_flow 3, product 2, workspace 1). Full list + the code that checks each: `agents/permissions/keymap.json`.
- **Role** = a set of keys (Roles screen). A user's keys = roles given directly + roles of their ACTIVE teams in that
  company. Keys only add up; nothing takes a key away. A change works on the very next request (no sign-out).
- **Blocked call** = 101 (Roles admin: 403 "Only a company super admin can manage sourcing permissions roles"), **455**
  "You are not authorized to perform this action" (most older endpoints — seen 18 Dec on the PO list, the round, approval
  flows), **10** (unlock sealed bids), **165** "Cannot place bid on trade by your own company" (surrogate bid). Nothing changes.
- **Who skips keys**: the company super admin (`users.role` = super_admin, active mapping, not Procol staff). Vendors are
  never checked. **Procol staff: the guide says blocked; the code at c378dac (`SourcingPermissions::Authorizer`) still
  lets them through** — run it with a staff user and report what you see (Question / Fail against the guide).
- **Roles screen**: only the company super admin changes roles; nobody changes their own roles; granting a key of a module
  the company does not have → 422 code 15; removing any key always works. Only keys of the company's modules are listed.
- **An event edit needs every key it touches** (`EventUpdateClassifier`): End Submission Time (`force_end`) →
  `event.force_close`; publish → `event.publish`; withdraw → `event.withdraw`; masking → `event.manage_masking`;
  evaluators → `evaluation.manage_evaluators`; send for evaluation → `evaluation.send_for_evaluation`; auction settings →
  `event.manage_auction_settings`; time changes → `event.extend` / `negotiation.request_best_offer`; plain edits → `event.update`.
- **Keys that open more than their name**: products are visible with `product.view` OR `product.manage` OR `event.create`
  OR `event.update`; templates with `template.view` OR `event.create`; `workspace.access` opens home / insights,
  approvals, the award and PO forms (by seed only `role_super_admin` has it — the plan's set-up grants it to roles that need
  those pages, which is a change to real roles: Animesh's yes first).
- **Not decided by keys**: event visibility (owner-only setting `restrict_event_visibility_to_owner`, plant / team scope),
  the PR list (`restrict_pr_list_to_assignee`: only PRs assigned to me), users / teams / settings pages (old team
  rules), the Clara AI assistant. A 101/455 there with the key held is NOT a key refusal — `perm_probe` tells you.
- Button hiding is not deployed on UAT yet (branch `feat/jindal-dev-sourcing-v2-cta`): a button that shows but whose
  action is refused is expected there — the API decides. Still send the call for every blocked case.

## 3. Jindal facts (18 Dec)
- Test users (guide): Arjit Biswas 28160 buyer · Anurag Patel 27966 associate (has NOT accepted the Terms of Use → 705;
  use the QA user holding `role_associate` instead, as on 10 Dec) · Abhishek Mishra 21435 admin · Aditya Vardhan 23548
  approver · Akshaya Singh 22971 auditor · Anil Redhu 21446 finance_head · Amrish Ray 28221 category_manager · Anju Uppal
  22382 pr_creator · Ansuman Kumar 23075 purchase_hod · Anuj Mankasia 21438 section_incharge. Super admin "Jindal Buyer"
  20657 (a shared login — someone else uses it at the same time; never sign it out, never change its settings).
- QA: user 28595 "QA Spine Permission" (qa_…@example.com) holds only `qa_spine_permission_test` (role 57, no keys);
  team "QA PRM Spine Team" 141040 (Re Bar 84362 + BLOOM 84626 @ hub 11144) lets it see QA events; it is also in
  "Purchase Team". QA vendors: qa_spine_prm_v1/v2/v3@example.com (sign in as `vendor:<email>`).
- 10 Dec QA events (closed now, good clone sources): RFX-2852 auction (103892), RFX-2853 RFQ (103893), RFX-2859
  (103904, owner = QA user), RFX-2882 (104012, owner Arjit). Drafts RFX-2854/2856/2857/2864 left from 10 Dec.
- Roles seeded 8 Dec (`role_*`, 16). The dev team keeps its own test roles on the same company (buyer, super_buyer,
  xl_test_*, test_123, chat_test_buyer …) — never touch them; `perm_roles diff_run` shows their changes too.
- `role_buyer` still carries old 10 Dec CRUD grants (auction / bid / evaluation / event_audience) next to its keys —
  shown as `grant:<module>:<op>` by `perm_roles`. Ask whether they should go (Question).

## 4. The tools (procol MCP) — what each replaces from the 10 Dec hand run
| Tool | Does | 10 Dec by hand |
|---|---|---|
| `perm_start {run, company}` | baseline ids + snapshot of every role (keys + holders) + the settings | roles-export.ts, baseline notes |
| `perm_signin {company, user}` | sign in as ANY user (id / "superadmin" / "vendor:<qa email>") with the UAT code, no SMS, nothing typed | jl.ts login / vendorLogin |
| `perm_whois {company, user}` | direct roles, team roles, keys, bypasses (super admin / staff / vendor) | dashboard_configuration + SQL |
| `perm_roles {company, role?, diff_run?}` | roles with keys and holders; diff with the snapshot | roles-export.ts, permlist.ts |
| `perm_change {run, company, op, role, key?, user?, team?, reason}` | create QA role · grant / revoke · give / take role (user or team) · QA user in / out of QA team — each with its undo | ticks.ts, assign_role / remove_assignment, team add/remove |
| `perm_restore {run, company}` | undo everything (last first), diff with the snapshot | cleanup.ts + manual checks |
| `perm_call {company, as, method, path, body?, run?, key?, probe?, before_sql?, after_sql?}` | one request AS that user + verdict + "holds the key?" + "did data change?" | qa.ts `as()` + `verdict()` + psql |
| `perm_probe {run, company, as, key, ids}` | the ready probe(s) of a key (`agents/permissions/probes.json`) | probes.ts, mcheck2.ts |
| `perm_screen {company, as}` | the browser signed in as that user on the company's screen (preview build + server) | inpage-login.js `window.__jl` |

Guards (in the tool, not the prompt): role changes only on `qa_…` roles, QA users, QA teams — a real role / real
person needs Animesh's yes written into `agents/approved-for-roles.json` (`{companies:[{companyId, allow:[{role, op,
key?, what?}]}]}`); writes only on records above the run's baseline (a clone may READ an earlier "QA …" event);
`probe:true` may reach protected paths (approval flows, templates, settings) only with a body that cannot save or a safe
probe from probes.json; Terms of Use (705) accepted only for QA users; the UAT code, DB link and super admin phone live
only in `~/.procol/perm-companies.json` (mode 600) and are never returned. Vendors sign in on the vendor app: their
session works only on vendor requests (a console request answers 401 "This app is not authorized").

## 5. The method (one run)
1. **`perm_start`** → note the settings and the role count. Is the change deployed? A V2 sign: `perm_whois` on a seeded
   user shows `group.action` keys. If the keys are missing the build is old → stop and tell the lead.
2. **Who is who**: `perm_whois` every test user; write the expected allowed / blocked per user from the guide table, not
   from what they hold — a difference between the guide and the role's keys is a finding (Question), e.g. the 10 Dec
   matrix differences Q14–Q21.
3. **Build our own records first** (titles start "QA "): clone an earlier QA event (`perm_call` as a buyer, POST
   `/event_groups/<QA event>/create_clone {title:"QA PERM V2 …"}`) or create it on the screen (`perm_screen` as the buyer,
   then the browser tools); publish; QA vendors bid with `perm_call as:"vendor:<email>"` POST `/bids/template_input`. Keep
   one disposable round for the probes that really act (End Submission Time, close bid). Record ids in `chains.md`.
4. **Plan §1 — each key on its own**: on the QA role, `perm_change grant <key>` (only that key; add `event.view` when the
   action needs the event open), then `perm_probe` the key (expect passed) AND a sibling key of the same group (expect
   blocked), then `perm_change revoke`. One key at a time; `perm_whois` shows exactly what the QA user holds.
5. **Plan §2 — roles and users**: real role users with their own sessions (`perm_signin <id>`): one allowed and one
   blocked action each (guide table), on the screen (`perm_screen` + browser) AND through the API (`perm_call` /
   `perm_probe`). Two roles add up; a role through a team (`perm_change assign_team` on the QA role + QA team); empty / no
   role → everything checked is blocked; role removed then given back → blocked on the next request, then allowed; super
   admin with no role → everything; Procol staff → see §2; vendor → bids and onboarding work; a non-super-admin changes a
   role → refused (`perm_call` as that user on `/roles/...`, probe:true, a body that cannot save); a user changes their own
   roles → refused; a key of a module Jindal lacks → 422/15.
6. **Plan §3 — same action, other paths**: for each blocked action try the screen, the API directly, the mobile API
   (needs a mobile session — not in the tools yet: mark "for a person" unless the lead adds it), an Excel upload where one
   exists (multipart — not in `perm_call`: Blocked "tool gap"), and **another event's id** (an event the user cannot
   see). Every one must fail and change nothing — use `before_sql` / `after_sql` on the record.
7. **Plan §4 — rules keys do not replace**: with the key held, still blocked when the event is not visible / another plant
   / another company; not the owner and transferring ownership; someone else's draft award (sheet upload, discard); the
   event does not allow buyer surrogate bids; the PR is not assigned to them. `perm_probe` says "refused although the
   user holds the key" — that is the expected answer here.
8. **Plan §5 — companies without the setting**: AMNS (both off) and Decathlon (permission_v1 on): event create / edit,
   award, surrogate bid, evaluation, PO, onboarding, PR assignment, approval flows behave as before. Production is never
   touched — compare with the documented old behaviour and the old cases. Needs those companies approved for runs.
9. **`perm_restore`** at the end of every session (and before handing over). The diff must show only our QA role / user
   / team — anything else is someone else's change: report it, never undo it.

## 6. Judging
- Expected comes from the guide / test plan / the tester's matrix — never from what the role holds today or the code.
- **Blocked case Pass** = refused (101 / 455 / 10 / 165 / 403) AND `data_changed: false`. Refused for another reason
  (input, visibility) while the user lacks the key = "Couldn't Tell — the key was not reached"; send a valid body on our record.
- **Allowed case Pass** = the action really happened (read it back: DB or GET), not just "no refusal".
- "PASSED WITHOUT THE KEY" from the tool = possible bug: check bypasses (super admin / staff / vendor), then a control
  (same call as the QA user with no keys), then file it.
- Inputs checked before the key (probes marked `input_before_key`: evaluation submit, discard draft, unlock sealed bids,
  PR bulk template) prove nothing with an empty body.
- Screen and server disagree in both directions (10 Dec PRM-B01 / B02): a hidden button is not a block, a shown one is not
  permission. On UAT V2 button hiding is not deployed: a shown button that the server refuses is "known (not deployed)".

## 7. Traps seen live
- `toggle_permission` needs the NUMERIC permission id and status `"in_active"` ("inactive" = 500); role names snake_case;
  `assign_role` needs numeric user / team ids, never both. (The tools do this.)
- **Never PATCH `/teams/:id`** — a name-only PATCH wiped the QA team's categories and hub on 10 Dec and the QA user lost
  sight of every QA event (536). Use `perm_change join_team / leave_team`.
- The clone and start-award probes REALLY create for an allowed user (marked `safe:false`); End Submission Time and close
  bid really act — only on a disposable round of ours.
- Mobile-only / app-only calls with a web session answer 401 and SIGN THE SESSION OUT — `perm_signin` again after one.
- `get_all_users` is paginated (20 per page) — use `perm_whois` / the DB instead.
- Someone else uses the super admin login at the same time and the dev team edits roles on the same company — always
  `perm_roles diff_run` before calling a role "changed by us".
- Visibility needs the user's team to cover the event's plant or category (QA team above). Owner-only event pages answer
  101 for a non-owner WITH the key (visibility).
- The award's "Create PO form" works only for events made from a PR (contract flow on); submitting an award with no
  approval flow selects it and makes a PO at once.

## 8. Recording
Results go into the tester's sheet as each case finishes (house columns, Status dropdown); bugs in the house bug layout
with a picture (`bug_sheet.py`, in-cell); questions (inferred rules, guide vs code, guide vs matrix) in "Open Questions".
One run folder: `prototype/data/evidence/<run>/work/` (perm.jsonl = every perm call, roles-baseline / roles-pending).
