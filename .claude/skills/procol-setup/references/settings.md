# Company settings

**The catalogue** is `master_configurations`: `item_type` 1 = Company (~533 active) and **0 = Template** (~50: Allow tie
bid `is_tie_bid_allowed`, Lock Quote After Submission, Increase auction time, Allow to add price cap
`can_add_ceil_price`, closed envelope, surrogate `is_buyer_not_allowed_to_add_surrogate_bid`, dutch / knockout …).
`visibility 0` = **hidden**: only Procol staff can switch it (395 of 583); anyone else gets 1103 "The Config type is
not supported". Template settings → `templates.md`.

**Resolution:** a custom override → the company master default → Procol's global default. The app reads it from
`GET /v1/dashboard_configuration` → `configurations.global_config` (the same call the front end makes).

**Three kinds of flag:** feature-existence (`is_pr_partial_closure_enabled`, `is_vendor_entity_mapping_enabled`,
`rfx_project_enabled`, `boq_in_erfx_allowed`, `po_amendment_sourcing_enabled`,
`in_principle_approval_price_recovery`, `direct_po_eligibility_check_enabled` …); rule flags that change the expected
outcome (`article_code_mandatory_on_product_create`, `over_quantity_tolerance_percentage`,
`allowed_maximum_line_items` {boq, non_boq}, `is_partial_awarding_enabled`, `is_over_awarding_allowed`,
`allow_price_reversal_in_counter_offer_in_rfq`, `is_tie_bid_allowed` …); ERP-sync flags (`*_sync_enabled`) that never
gate a feature.

**Known values:** PROCOL DEMO `lock_vendors_addition_in_event_creation` true, `default_event_type` rfi, `hide_withdraw`
true, versioning on, partial awarding on; Amity partial awarding on, versioning off; M3M scheduled events on; DLF
`trade_force_close` on (End Submission / Evaluation Time), tie ranking on, `enable_open_tender_events`; Blue Star
Indirect serial on, no auction team; SLR auction team on, `disallow_partial_line_item_awarding`; GMMCO
`fx_duplicate_amendment_guard_enabled` on (hidden).

### A company setting switched (approved company)
When a case needs it    "Configs Needed: <name> = <value> (<key>)", "with X switched on/off", a plan's `require_setting`
Read first              the company's value: `currentValue(companyId, key)` (custom override, else default) — **compare first**: if it already matches, switch nothing
Where it lives          `custom_configurations` (item_type Company) over `master_configurations`
How to do it            the app's own call `POST /custom_configuration/update_or_create {config_key, item_type:"Company", modifications:{value}}` as the company's super admin (the dashboard also sends `uuid: <encoded company id>`; sending `id` → "Insufficient parameters"); read back from the app's answer and the DB (waits ≤30 s for the replica); log in `data/setting-changes.jsonl`; keep it in `data/setting-pending.json` until restored
Needs a yes?            none on an approved company (`ALLOWED` = PROCOL DEMO 198678 + `qa-workspaces.json` entries with `settings: true`: Amity 55379)
Put back                always, right after the case (also after a crash: `restorePendingSettings` undoes `setting-pending.json` at start-up); group cases that need the same value — switch once, run them, restore once
Traps                   547 refusals in one night came before compare-first existed; a setting the app will not change per company is recorded in `config/setting-blockers.json` (today: `disable_withdraw_during_submission_time`, `disable_reject_bid_in_bidding_time`, `can_buyer_edit_bid`); `setting-pending.json` is one file — keep it safe when several runs run at once
Code                    `src/checks/companySettings.ts` (`currentValue`, `withSettings`, `restorePendingSettings`, `ALLOWED`, `knownTestCompany`); `sheetRunner.ts` (Configs Needed + `require_setting`)

### A company setting on a company that is not approved
When a case needs it    the same words, on DLF, M3M, Blue Star, Gulbrandsen, GMMCO…
Read first              compare first (as above); `knownTestCompany(companyId)` (in `qa-workspaces.json`)
Where it lives          as above
How to do it            ask once per run, naming the setting, the cases and the restore ("Switch `hide_company_name_in_emails` = On on Gulbrandsen for MEN-004…009, then back?"); on a yes the same switch as above (`opts.switchSettings` / the run's grant)
Needs a yes?            the tester's yes for THIS run; never on a company that is not a known test workspace
Put back                always, as above
Traps                   a yes is for this run only — never carried to the next
Code                    `src/checks/companySettings.ts` (`withSettings(…, grant)`); `src/checks/runAsks.ts` (the settings question); `sheetRunner.preflight`

### A hidden setting
When a case needs it    a setting with `visibility 0` (In-Principle on Amity, the amendment guard on GMMCO, `is_awarded_quantity_to_order_enabled`, `show_best_price_by_default_in_english_auction` …)
Read first              the catalogue's `hidden` flag; the company's current value — if it already matches, run
Where it lives          `custom_configurations`; switchable only by a Procol staff account (company 500 "Procol Traders", `is_procol_employee?`)
How to do it            the tester signs in on `console.ag-ri.in` in the pane, switches the console company to the client (localStorage `procol_support_dashboard_company` = the client's uuid), and the switch is a fetch from THAT tab to `sec-api.ag-ri.in/api/custom_configuration/update_or_create?client_company_uuid=<uuid>` (header access-token from that tab's localStorage); check with `fetch_configs` / `_cfg.ts`
Needs a yes?            a Procol staff session the tester opened — never otherwise
Put back                the same fetch with the old value; read it back
Traps                   until a staff session is given: Blocked with "needs <key> = <value>; only Procol staff can switch it (console.ag-ri.in → Admin Controls)"; 1 Dec bug metric: two cases stopped exactly here (hidden setting, error 1103)
Code                    `src/checks/companySettings.ts` (hidden → "BLOCKED — … hidden setting", error 1103); staff-tab switch: none yet; `_cfg.ts` (on no branch yet)

### The words in a case → the real key
When a case needs it    every "Configs Needed" and every pre-condition that names a configuration
Read first              the catalogue (`settingsCatalog()`); `data/setting-map.json` (cached word → key)
Where it lives          —
How to do it            `nearestSettingKey`: at least two meaning words, never a setting that turns the idea round ("Disallow …") unless the phrase says so; the turned settings: counter offers → `hide_counter_offer_rfq`; surrogate → `is_buyer_not_allowed_to_add_surrogate_bid`; best offer → `allow_request_for_best_offer_on_auction`; versioning → `is_event_versioning_enabled`; extend time → `increase_auction_time` is a list of time blocks on the Template, not a switch
Needs a yes?            —
Put back                —
Traps                   **not settings** (kept on the event / stage): counter offers, extend submission time, price cap value, tick size, evaluation time, surrogate bidding; "Decrement" is not a word on the dashboard; "po approval absent" is an approval workflow (→ `workflows.md`); a case whose Configs Needed names no real key is **sent back to the writer**, never guessed; `settingsCatalog()` reads only item_type 1 — that is why runs said "no setting clearly means 'allow tie bid'" (the template catalogue is not read yet)
Code                    `src/checks/companySettings.ts` (`settingsCatalog`, `isSettingKey`, `nearestSettingKey`, `settingsFor`); `config-places.json`, `config-ideas.json` (learn branch, not in this repo)

### Partial awarding must be on
When a case needs it    "split award", "award 6 to A and 4 to B", "Quantity Offered", "partially award"
Read first              `global_config.is_partial_awarding_enabled`; the template's Award Quantity widget; the event's closing mode
Where it lives          company setting + template widget + the event's awarding rule
How to do it            switch `is_partial_awarding_enabled` (approved companies; on DEMO and Amity it is already on); pick a template with the Award Quantity widget or make the event through Create Event / Recreate Order / a PR event (`misc.dummy_event_group`); the create screen's awarding rule "I may partially award the event to multiple vendors" (line_item_based, `configure_single_stage{closing:'line_item_based'}`)
Needs a yes?            the company setting on a non-approved company
Put back                the setting back; delete our own template copy
Traps                   API-built projects have no Award Quantity widget (23 Nov); impossible on SLR (`disallow_partial_line_item_awarding`); serial bidding is offered only with line_item_based AND strategy Rank / Price / Traffic light
Code                    `companySettings.withSettings`; `configure_single_stage` (`procol-ui-tests/src/plan/steps.ts`); `allocate_award` step; `_tie-template.ts` (on demo since 8 Dec)

### Vendors may be added at event creation (PROCOL DEMO)
When a case needs it    every create-and-publish case on PROCOL DEMO ("Invite Vendor and Publish are greyed out")
Read first              `lock_vendors_addition_in_event_creation` (ON on DEMO)
Where it lives          company setting
How to do it            the case's Configs Needed `lock_vendors_addition_in_event_creation = Off`; switched and restored by `withSettings`
Needs a yes?            none on DEMO
Put back                back to On
Traps                   with it On the create screen greys out Invite Vendor and Publish
Code                    `companySettings.withSettings`

### The create screen opens with the right event type
When a case needs it    "create an RFQ", any case whose first screen is the create screen with a given type
Read first              `default_event_type` (DEMO: rfi)
Where it lives          company setting
How to do it            switch `default_event_type` to the plan's first create screen's type (rfq / rfp / auction) for the case
Needs a yes?            none on DEMO
Put back                back to the company's value
Traps                   the single-stage drawer loses a changed type (10 Nov: 6 cases, 20 min each) — the screen must open with the type; the plan's first `configure_single_stage` wins over the sheet's own line (13 Nov, SRC-AUC-006)
Code                    `src/checks/sheetRunner.ts` (default_event_type from the plan's first `configure_single_stage`)

### Event versioning on
When a case needs it    "Create New Version", "version .1", amendment cases
Read first              `is_event_versioning_enabled` (hidden on many companies)
Where it lives          company setting
How to do it            usually already on (DEMO); hidden elsewhere → staff
Needs a yes?            a staff session where it is off and hidden
Put back                as it was
Traps                   Demo Account 2 and Amity have versioning off; a version must be made BEFORE an award proposal exists (→ `start-states.md`)
Code                    `companySettings.withSettings`; `uiSetup.ts` (amended / amendment)

### What a setting does on the screen
When a case needs it    every case whose expected result is a button / column / refusal that a setting controls
Read first              the setting's effect (which button, column or refusal it controls)
Where it lives          knowledge: `settings_effects.py` (249 explained), `greyed-out.json` (135 greyed controls with condition + tooltip), `refusing-settings.json` (27 that make the server refuse)
How to do it            before step 1, read the effect so a missing button is called a set-up miss, not a bug ("Counter Offers = Off" means "Send Counter Offer is not shown"); per-round flags that only count with a company override: vendor masking (`is_vendor_masking_enabled` on the round counts only with `is_vendor_masking_allowed_for_everyone`)
Needs a yes?            —
Put back                —
Traps                   a missing control for a setting the case did not mention is "Set-up did not work", not Fail
Code                    knowledge on the learn branch (not in this repo); none yet in the runner

## Offline PO closure ("Add PO & Close") settings (learned 18 Dec 2026, Epsilon Carbon run)
- Both settings are hidden (staff route only): "Enable Offline Purchase Request Closure" (`offline_pr_closure_enabled`, default Off) and "Offline PR Closure PO Attachment Mandatory" (`offline_pr_closure_attachment_mandatory`).
- "Offline PR Closure PO Attachment Mandatory" defaults to On; with it On the drawer label reads "Upload PO*" and Submit stays greyed out without a file.
- The "Offline PO Number" column (Completed tab, PR details completed section) and the export columns need at least one existing offline closure in the company before they show (M3M NOIDA: On but no closures, no column).
- DLF Hospitality (43386) is a control with offline closure Off: "Add PO & Close" is still listed under Actions but greyed out.

## Vendor onboarding "Category + country routing" (learned 21 Dec 2026, Amity University UAT run)
- Key `vendor_onboarding_category_country_routing`: hidden (staff route only), default Off, works only when the company's `vendor_onboarding_version` is v2 (no effect on v3). The page-load configuration (`v1/dashboard_configuration`) returns it to the screen.
- Amity University (55379) has it On (company override set before 21 Dec). PROCOL DEMO (198678) is a v2 control with it Off.
- With it On, only members of the vendor's team(s) and super admins start, act and get the mails. Details updates ("Update Vendor"), assessment / CAPA / site visit and plain RFIs keep today's rules. Amity has no assessment/CAPA/site-visit templates and Update Vendor is off there.
- Trap (21 Dec): on UAT the start check calls `BuyerSellerCompanyMapping.onboarding_audience_statuses`, which main-uat-test lacks (#18763 not on UAT) → every non-super-admin start answers 500 while the setting is On (bug VTR-B01). With the setting Off that code is skipped.
- Amity's onboarding approval flows A–D list only the team "Vendor_management" as initiator: QA team members see "No Approval Workflow Found" and Continue accepts the vendor directly.
