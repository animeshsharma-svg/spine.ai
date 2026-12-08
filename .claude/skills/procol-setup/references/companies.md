# Companies and environments — where a case runs, and what each company has

## Why this skill (the runs that ended with blocked cases, Oct–Dec 2026)

| Run (sheet in `test-cases/`) | Cases | Blocked / Not run | What stopped them |
|---|---|---|---|
| PO Amendment Tech Improvements (M3M NOIDA) | 118 | 17 | no GRN on M3M, no vendor code on QA vendors, PR lines without item codes, variants that cannot be switched off, hidden settings, dev-only checks |
| Direct PO Eligibility (GMMCO) | 106 | 32 | no GMMCO login stored, no QA vendor on GMMCO, service PRs only from SAP, products that cannot be made inactive, approvals to real people, check-OFF needs Procol staff, second buyer |
| Template Audit Trail (DLF on the sandbox) | 177 | 39–42 | no second login (member, manager, 2nd admin), no QA users to share with, support console only, two setting yeses, a QA vendor |
| In-Principle Approval (Amity) | 194 | 21–31 | hidden feature switch, approvers, collaborator, Change Owner offers only real people, QA workflows deleted by someone |
| Stage-Based Tie Ranking (DLF) | 132 | 19 | approver login + team membership, ERP PRs, vendor code, BOQ/lots/TNA states |
| Serial Bidding (Blue Star / SLR) | 121 | 7–19 | auction-team login, NFA HOD approver, SLR login, dev checks |
| Multi-entity vendor emails (Gulbrandsen) | 123 | 19–21 | plants without PR lines, mapping changes, a setting not approved |
| 1 Dec bug-case metric (PROCOL DEMO) | 33 | 23 could not run | start state not built, a part with no step, second person, screen read wrongly, a setting that was really a workflow |

## Environments

| Environment | Address | Notes |
|---|---|---|
| UAT buyer app | `cpanel.ag-ri.in` | API `sec-api.ag-ri.in/api` (also `sec-api-v1`) |
| UAT vendor portal | `vendor-app.ag-ri.in` | older `quotes.ag-ri.in` |
| Support console (admin panel) | `console.ag-ri.in` | build 9.4.x, backend `sec-api.ag-ri.in` → `console.md` |
| rfx-qa sandbox | its own address | own backend, DB, catalogue and login code; UAT tokens are refused there |
| Preview builds | `*.preview.procol.tech` | the server picker must point at the right API, else login says "We couldn't send the code" |

A company exists on UAT and on the sandbox **with different data**: never assume a record seen on one is on the other.

## The companies (one row each; the same rows are in `recipes.json` → `companies`)

Logins are user ids only (`buyerUserId`) — never a phone or a code.

| Company | Login spine uses | Settings | QA vendors | QA users | Not ours (never act on) | Facts that make cases impossible here |
|---|---|---|---|---|---|---|
| **PROCOL DEMO 198678** (default) | Procol Support (automation buyer) | switchable without a yes, always restored | QA_Platform Vendor 1–4 with logins (companies 71167 / 71169 / 71171 / 71173); each QA vendor has TWO companies — the invited one and a "Home" one: award the invited one | second_buyer (super_admin) 28397, approver 28398, requester_a 28399, requester_b 28400 — created 3 Dec, **inactive in DEMO, cannot sign in yet** | RFX-2688, RFX-378 / 381 / 382 | `lock_vendors_addition_in_event_creation` ON (every create-and-publish case needs it Off); `default_event_type` = rfi; no contracts; award approval TAT 1 min → "Overdue" is config |
| **Demo Account 2 32461** | — | needs a yes | 71175 / 71177 / 71179 / 71181 | — | — | versioning off; its own login code |
| **M3M NOIDA 43569** | support login 20454 (an ordinary mapped user, NOT Procol staff) | needs a yes per switch; hidden ones need the staff console | none (no vendor code either) | — | event_groups ≤ 102296, orders ≤ 24513 | amendment feature ON; no GRN / goods receipt screen (an order never leaves "active" → every "PO not active" case is impossible); no PO forms unless `custom_po_enabled` + an active t-po template (its three are inactive, cannot be re-activated); no Cancel / Close on a PO (only Delete); QA PRs (PR-qa_clean_…) cannot be published on the Project Purchase Template (Item Code locked and empty) — the SVC-DUMMY-11191618-01…10 service PRs are ours; ERP declines every new PO ("Order Failed") → Update PO Status on the console before amending; Master QCS hides API-placed vendor bids (on-behalf bids show) |
| **DLF Hospitality 43386** | Procol Support 19046 | needs a yes | none qa_…; test vendors Demo1/2/3/4/6 (+10/11) pinned by name; Demo2 has vendor code | Shivlok (QA-approved approver; needs a team membership to see anything) | the dev's RFQ-1629…1658 / RFX-2366…2377 (same login); company flows 6815–6817; dev RFX-2376 request | real people; PRs only from the ERP (Upload PRs makes a PR the ERP never turns into a PO); approval rules 7285–7287 "wsadzx" → Shivlok; templates 5323 Project Procurement, 6696 Discount Based (Lock Quote ON, report without prices), 6794 Liquor; API-built RFQs were OPEN tenders until the publish body sent `show_under_open_events:false` — keep it false; `use_stage_based_tie_ranking` ON only here; `trade_force_close` ON |
| **Blue Star Indirect 68835** | Procol Support 23261 | needs a yes | QA SER V1–V3 (qa_ser_v1..3@example.com; 74918 / 74920 / 74923) | — | dev's RFX-377…415 | award approval active (6 flows → real approvers; NFA HOD u-23666 was authorised once, for one run); serial bidding ON; no auction team |
| **Amity University 55379** | Procol Support 20755 | standing yes (switch and put back) | 3 QA vendors | the IPA personas (`ipa-setup.ts`) | dev workflows 7145 / 7146; RFX-939…966 + 1330 / 1331 | In-Principle feature (hidden switch); placeholder User1…20@gmail.com and @amity.edu people are never approvers; **all QA workflows were deleted by someone on 20 Nov — never re-create them**; IPA workflows route by initiator team role × product category × value — only "It hardware/software b" (7292, approver = the Support login) is safe; event masking on RFQs hides the QCS from a Change-Owner owner |
| **Gulbrandsen 50169** | "Procol Support +1" u-20401; approver u-20252 | `hide_company_name_in_emails` may be switched for its cases, with restore | QA_Platform Vendor 1/2 1794583459190 (74284 / 74286) | — | — | plant → entity mapping; Create New Version is broken (VER-B01) |
| **GMMCO 47053** | Procol Support 20030 (shared with a real person at times → "Authentication failed" mid-run) | hidden ones need staff; others need a yes | **none by design — never invite, never create one** | — | Yes products 728663L, CA0101001004001, CS0301001001001, 1122L; PRs 0170000490… | real customer tenant; PRs from SAP (Upload PRs: Material only; Service needs the dev); "Send for Validation" is a SAP test run that refuses QA POs — never press it; Material Code read-only; bulk-uploaded products are Active at once; Add Product goes to review (Approvals → Initiated by me), not into the Products list; Direct PO switches ON; amendment guard `fx_duplicate_amendment_guard_enabled` ON (hidden) |
| **SLR Metaliks 44158** | auction-team login u-19247 (given once) | needs a yes | — | — | — | auction team ON (a Procol employee is NEVER an auction-team user: `authorized_modes` = customer_success); 96 award approval flows → real approvers; `disallow_partial_line_item_awarding` |
| **Grasim 32836, Laxmi Organic 38158, Ashoka 56777** | — | read only | — | — | Laxmi's real PRs | control companies for Create PO from PR / template rules; Laxmi PRs only from ERP, form products get no code; never Create PO on a real Laxmi PR |
| **Blue Star Limited 41533, Decathlon 57675, AppSecure 50198, Carus 43274** | — | read only | — | — | everything | data for bug checks only |
| **Jindal sandbox 54986** | own deployment (p2p-v3 preview + custom backend, since 1 Dec) | — | — | — | — | id inferred from the logo path |

---

### The right company and environment
When a case needs it    every case: "on PROCOL DEMO", "for GMMCO", "on the sandbox", a client's PRD
Read first              Home → Where (the company search) and the saved place's snapshot (`env-profiles.json`: settings, gates, vendors, actor); the row above
Where it lives          the saved place (`prototype/data/env-profiles.json`) + `qa-workspaces.json` + `UAT_COMPANIES` (`src/session/environment.ts`)
How to do it            Home → "Which company should I test?" → search by name or type the company number; the server reads the snapshot at once (`runEnvironmentStep`). PRD page: Run → "where?" row → Client + Environment (UAT / Custom URL… = the API address, e.g. `https://…ag-ri.in/api`)
Needs a yes?            none to read; the kind of change each case needs is checked against the company's row (settings / users / vendors) NOW, not at case 40
Put back                nothing
Traps                   a case written for another company names that company's records — map them (`config/test-data-map.json`) after reading this company's own value (12 Nov); a company exists on UAT and the sandbox with different data
Code                    `src/session/environment.ts` (`UAT_COMPANIES`, `companiesFor`, `runEnvironmentStep`, `useProfile`); `public/guide.js` (Where); `public/prd.js` (`whereRow`)

### A company added to spine
When a case needs it    a company not in Home's list ("test a new client", a PRD for a client never tested)
Read first              `qa-workspaces.json` `approved[]` (companyId, `buyerUserId`, `settings`, `qaVendorsOnly`); `UAT_COMPANIES`; the saved places
Where it lives          three places: a saved place (`env-profiles.json`), `qa-workspaces.json`, `UAT_COMPANIES`
How to do it            (1) add it as a saved place (Home → Where → type its number, or the `_env-add.ts` script); (2) an entry in `qa-workspaces.json` with `buyerUserId` (the user id spine signs in as — never a phone), `settings` (true only with the tester's standing yes), `qaVendorsOnly: true`; (3) a line in `UAT_COMPANIES`. Then read its snapshot once (settings, gates, templates, workflows, QA vendors, QA users) — the resolver reads that snapshot, never the live app twice
Needs a yes?            the tester's (and Animesh's) yes to put a company in `qa-workspaces.json`: it allows QA users / vendors there
Put back                remove the entries when testing ends
Traps                   without `buyerUserId` spine signs in as whoever has the newest console session — a real colleague; GMMCO-like real tenants: `qaVendorsOnly` and NO QA vendors
Code                    `src/session/environment.ts`; `config/qa-workspaces.json`; `_env-add.ts` (on demo since 8 Dec); Home company search (`/api/session/env/describe`)

### A preview or sandbox environment
When a case needs it    "on the staging preview", "on the sandbox", a PRD for a feature only on a preview build (Template Audit Trail, p2p-v3)
Read first              the preview's website address AND its API address; which login code the sandbox uses
Where it lives          the custom environment (top bar "Custom URL" = API address) or an added client with its own app + API address
How to do it            API cases: Environment → Custom URL… → the API address. Browser cases on a preview website: the "added client" feature (app URL + API URL per client, used for Jindal 1 Dec) — in Aanya's backup stash (`addedClients.ts`, `target.ts`), not on `demo`
Needs a yes?            none to read; a change there follows that environment's company row
Put back                switch the environment back to UAT
Traps                   a preview whose server picker points at the wrong API → "We couldn't send the code"; UAT tokens are refused on the sandbox; the sandbox has its own catalogue
Code                    `public/app.js` (`customBase`, `?base=`); added-client feature: none on `demo` yet (stash `aanya-backup-2026-12-02`)

### QA-only vendors on this company
When a case needs it    every run (Animesh 3 Dec: QA vendors only, sheet or Home)
Read first              `qaVendorsOnly(companyId)` (env `SPINE_QA_VENDORS_ONLY=1` or `qaVendorsOnly: true` in `qa-workspaces.json`)
Where it lives          env on the server's start line + `qa-workspaces.json`
How to do it            start servers with `SPINE_QA_VENDORS_ONLY=1`; PROCOL DEMO is in `qa-workspaces.json` with `qaVendorsOnly: true` (commit 2744dbe1, 3 Dec) so it is QA-only whatever the env
Needs a yes?            none
Put back                never
Traps                   the `demo` branch does not yet list PROCOL DEMO as QA-only — a server from it started without the env invites Procol's 200+ suggested vendors (23 Nov: 248 on DEMO; Gulbrandsen RFX-447)
Code                    `src/checks/eventVendors.ts` (`qaVendorsOnly`, `qaOnlyCompanies`); `procol-ui-tests/src/db/qaVendors.ts` (`allowRealVendors`); `procol-ui-tests/src/plan/runPlan.ts` (`INVITE_ALL` refusal, lesson 55)
