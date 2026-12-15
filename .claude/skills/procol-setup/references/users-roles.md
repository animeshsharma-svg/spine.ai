# Users, roles, teams, designations, permissions

Never a real person: every other person a case needs is a QA user spine (or the tester) created —
`qa_…@example.com`, name starting `QA_Platform`. The full list of who may do what is the policy map (547 policy
actions, `knowledge/product/permissions.md/.json` — on the learn branch, not in this repo yet); use it to pick the
user, never to soften a result.

**Two role enums, same words, different numbers:**

| Word | `users.role` (global) | `team_members.role` (team) |
|---|---|---|
| member | 0 | 0 |
| manager | 1 | 2 |
| admin | 2 | 3 |
| super_admin | 3 | — |
| quality_check | 4 | 1 |

Authority on an event = the **team** role. The Users screen offers the global roles member / manager / super_admin
(no "admin"; on the DLF sandbox likewise).

**Permission order** (Pundit, `User#is_allowed_to_perform_action?`): valid token (else 401) → super_admin or Procol
employee bypass → a required config flag OFF → 422 (before the role!) → (company, team type, role) grants module ·
operation → record in the allowed companies → allow. A deny is 455 → HTTP 422 "You are not authorized to perform
this action".

### A QA user with a role
When a case needs it    "as a member", "as a manager", "the requester", "the approver", "a second buyer", "view-only user", "deactivated user", "share target"
Read first              the identity vault (`prototype/data/qa-identities.json`: companyId, key, plays, userId, email, name, status); on the live app `dashboard_configuration` → `user` + `authorized_permissions` for that user
Where it lives          `users` + `user_company_mappings` (status must be 1 = active in the company)
How to do it            `POST /users/create_user {name, email, phone, phone_prefix, role}` (test phones that no real person has; email `qa_<stamp>_<key>@example.com`); read back with SELECT; record in the vault with `plays`; to move an email `PATCH /users/update_user/<UUID>` (a numeric id gives 500)
Needs a yes?            the tester's yes to create users on a company; Animesh gave it for PROCOL DEMO on 3 Dec (four users)
Put back                users stay (reused next run); a deactivated-user case deactivates its own user
Traps                   3 Dec, PROCOL DEMO: create_user made users 28397 (second_buyer, super_admin), 28398 (approver), 28399 / 28400 (requesters) — each got a blank placeholder company of its own and an **inactive** DEMO link (`user_company_mappings.status` 0) → sign-in "Invalid OTP"; activation approved by Animesh 8 Dec, but UAT has no Recover route: `POST /users/recover/<uuid>` (the Users screen's "Deleted → Recover" call for a mapping `in_active`) → 404 "Route you are looking for doesn't exists"; `update_user` cannot change status → the console (a staff session the tester opens) is the only way; `POST /teams/add_member_dashboard` for them → 422 "You are not allowed to perform this action" (`qa-users.ts activate`). The September leftover QA users on DEMO are all inactive too
Code                    `src/checks/qaIdentities.ts` (`ensureQaUsers`, `loadIdentities`, `identityFor`); `prototype/scripts/qa-users.ts` (users / signin / list); `prototype/scripts/ipa-setup.ts users` (Amity personas). Still to add (brief §3.D): team + team role, designation, a read-back of the role on the live app

### A user in a team, with a team role
When a case needs it    "member of the Testing team", "team manager", "Change Owner offers the new owner", any case that needs the user to see projects
Read first              `team_members` for the user (status 1) and the team's type / buyer hubs / categories
Where it lives          `teams`, `team_members`
How to do it            our own team `QA_Platform QA Team` (`POST /teams {name, team_type:"purchase", product_category_uuids:[], buyer_hub_uuids:[]}`), then `POST /teams/add_member_dashboard {team_uuid, users:[{role, uuid}]}`; read back with SELECT
Needs a yes?            none for our own QA team; adding to a client's team → the tester's yes for that one change
Put back                remove our users from our team only when a case needs "removed member"
Traps                   a user in no team signs in to "You haven't been added to a team yet" and every read is 455/101 (Shivlok on DLF, Santosha on SLR, Amity Approver A 18 Nov); 3 Dec PROCOL DEMO: our team 140517 was created but adding the inactive users was refused (422 "You are not allowed to perform this action"); adding a team AFTER a project exists does not give its members access; Change Owner offers only active members of the owner's teams minus planners — put the QA buyer in a shared QA team first
Code                    `src/checks/qaIdentities.ts` (`ensureQaTeam`, `QA_TEAM`)

### A user with a designation
When a case needs it    "planner", "section incharge", "line incharge", "area incharge" cases (Change Owner / Clone hidden)
Read first              `user_company_mappings.extended_fields` (the designation) and `planner_role_based_permissions_enabled`
Where it lives          the user's company link
How to do it            set the designation on our own QA user's company link
Needs a yes?            none on our own QA user
Put back                clear the designation after the case
Traps                   a designation hides Change Owner and Clone unless `planner_role_based_permissions_enabled`
Code                    none yet

### A user who sees only one category / location
When a case needs it    "user with category X only", "limited to a subcategory", "only hub North"
Read first              `user_company_mappings.trade_identifier` tokens (category / subcategory / `bh#<hub>`)
Where it lives          the visibility tokens on the user's company link
How to do it            pick an existing QA user whose tokens hold exactly X and nothing else; else set them on our own QA user
Needs a yes?            none on our own QA user; never on a real user
Put back                tokens back as they were
Traps                   tokens decide PR lists and assignee dropdowns; a parent category token matches its children
Code                    none yet (the mapping is read by hand: `procol-qa/references/understand.md` §1.5)

### What each kind of user sees (read before predicting a screen)
When a case needs it    any case whose expected result depends on the user's role
Read first              the user's global role, team role, designation, and the company's flags
Where it lives          —
How to do it            use the facts: a manager has no Templates page (restore_preview 455, user list 422); Admin-only workflows are invisible to Members; Start Awarding is `display:none` for an auction-team login and shown to the project owner; a Procol employee is never an auction-team user (`authorized_modes` = customer_success)
Needs a yes?            —
Put back                —
Traps                   a missing button for the wrong user is a set-up miss, not a bug
Code                    none yet (knowledge only)

### Self-approval is not a bug
When a case needs it    "the requester approves", "approved by the buyer"
Read first              the workflow that applied (→ `workflows.md`)
Where it lives          the workflow, not the user
How to do it            —
Needs a yes?            —
Put back                —
Traps                   approvals have no "specific approver" rule; who approves is decided by the workflow; 88 % of UAT awards are approved by the requester
Code                    —
