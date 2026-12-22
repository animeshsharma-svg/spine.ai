# Templates, template settings, PO forms

**Choosing the template is a step, not a detail.** Never edit a client's live template — rules go on a QA copy.

Per company: M3M "Project Purchase Template" 3134 (unit `nos`; locked Item Code for PR lines) and 6180 for BOQ; DLF
5323 Project Procurement (unlocked) / 6696 Discount Based (Lock Quote After Submission ON, report without prices) /
6794 Liquor; PROCOL DEMO "Buy Template" 2804 (`isMultiCurrencyEnabled` off → no Edit Currencies button); GMMCO "Demo
Template 1" (needs buyer "Testing") and "RFQ Template - Materials" (Make / Model / Dimension / GST); "test currency"
allows only USD.

### The right template for the case
When a case needs it    any case that builds or creates an event: a price sheet, PR columns, multi-currency, lock quote, partial awarding, serial bidding
Read first              the company's templates and their columns / settings (SELECT `templates`, `custom_configurations` item_type Template)
Where it lives          the event's pricing / technical template
How to do it            pick by what the case needs and say which was picked; priced cases on an RFP template need `configure_single_stage{eventType: rfq|auction}` first; the eRFX create screen is **template first** (the Items button is inert until a template is chosen); the single-stage screen opens as RFP
Needs a yes?            none to pick
Put back                nothing
Traps                   an RFP template is a questionnaire with no price sheet; a stage with no template fails "Please select a valid column for savings"; a technical stage needs its Vendor Assessment filled or publish refuses
Code                    `src/checks/eventJourney.ts` (`choose.pricingTemplateUuid`, `technicalTemplateUuid`); `configure_single_stage` step; `StateShape.template` (`uiSetup.ts`)

### A template setting switched (tie bid, lock quote, price cap, surrogate…)
When a case needs it    "Allow tie bid = No", "Lock Quote After Submission on", "price cap allowed", "buyer may not add surrogate bids", "Event template setting: …" (the writer's prefix from 5 Dec)
Read first              the template's value: `custom_configurations` item_type Template for that template (a Company row overrides a Template row)
Where it lives          `custom_configurations` (item_type Template), copied into `trade_requests.config` **at event creation**
How to do it            `POST /custom_configuration/update_or_create {config_key, item_type:"Template", uuid: <encoded template id>, modifications:{value}}` — BEFORE the event is made; logged and restored; on a client's template only on our QA copy
Needs a yes?            Animesh's / the tester's yes for that one change on a client's template; prefer a QA copy
Put back                the old value; read it back
Traps                   `body.configurations.is_tie_bid_allowed` on the event is ignored — the template's value at creation decides; the settings reader does not read the Template catalogue yet, so these needs say "no setting clearly means …" today
Code                    `prototype/scripts/_tie-template.ts` (on demo since 8 Dec)

### A QA copy of a client's template
When a case needs it    any template rule change on a client ("QA TVAL <client>", "QA TAT …"), column rules (#6356)
Read first              our own copies (names start with the QA tag)
Where it lives          the company's templates
How to do it            copy = `POST /templates/:id/duplicate` — **support console only**; create = `POST /templates {template_for:[…], template_type:"default"}`; column rules (participant columns only): text_rules {max_length, regex, regex_message}, date_rules.allow; share saves at Done (`PATCH /templates/:id/access_lists`, viewer only); delete our own after (`DELETE /templates/<uuid>`)
Needs a yes?            a console session (→ `console.md`); none for our own copy afterwards
Put back                delete the copy after the case
Traps                   duplicate from a client-app session → 401 AND that session is signed out; an inactive template cannot be re-activated (update finds only active ones); names are unique per company (422 code 8)
Code                    the template_* tools are specced in docs/Handover_to_terminal_2026-12-16_template-crud.md (not built yet); until then `agents/recipes/template-crud.md` (record-then-copy with a request helper)

### A multi-select column (Allow multiple selections)
When a case needs it    multi-select dropdown cases (#18807): buyer / vendor picks, type lock, dependent dropdowns
Where it lives          a Dropdown column's "Allow multiple selections" switch → `input_type: "multi_select"`
How to do it            screen: Add Column > Dropdown > pick a list > switch On > Publish; request: copy a screen-made body and set `input_type` (recipe `agents/recipes/template-crud.md`)
Needs a yes?            new company lists ("Create new options list") — they cannot be deleted from the builder; ask first. Switching a list option OFF is one-way by request — ask first, our own list only
Put back                delete our QA templates (not used by events); lists stay, and so do options switched off
Traps                   type lock once ANY event (drafts too) uses the template; float_value/autofill refused on a new multi-select; the list picker never makes a dependent link; the builder clears Float Value + Autofill itself when the switch goes On (the server refusal only shows through Update with them kept); option labels can end in a space — match with contains; an event-level (Global Sheet) vendor multi-select crashed Responses on the 16 Dec preview (MSD-B02, fixed on the 17 Dec retest — keep it as a regression check); the buyer fills Global Sheet Creator fields only with `allow_creator_input_in_global_components` On
Code                    none yet (see the handover above); recipes `agents/recipes/template-crud.md` and, for the event / quote / counter-offer screens, `agents/recipes/event-screens-bid-counter-offer.md`

### PO forms on the award
When a case needs it    "Generate PO from the PO form", "PO form fields", award → proposal → PO form cases
Read first              `custom_po_enabled` and an ACTIVE t-po template (default) on the company
Where it lives          company setting + the company's t-po template
How to do it            award → proposal → `POST /proposal/<uuid>/create_po_form` → `/po-form/<proposal uuid>` (General Details: unit_name = hub id as a string, form_type = template id; header + per-vendor columns) → Submit Proposal → NTD page → workflow window
Needs a yes?            none on DEMO; elsewhere follows the company's row
Put back                nothing (the records are listed)
Traps                   without `create_po_form` the PO form page says "Please award for at least one Vendor"; M3M has no active t-po template and cannot re-activate one; some companies (M3M) make the PO at approval even with PO forms
Code                    `create_po_form` (`procol-ui-tests/scripts/aw-e2e-ui.ts`, `caseDisplay.ts`); `aw-e2e-build.ts`; `_award_pf.ts`, `_submit.ts` (on demo since 8 Dec)

### Template Studio, onboarding and intake templates
When a case needs it    "a new template in Template Studio", "vendor onboarding template", "intake template", "Intake Condition Mapping"
Read first              the company's active buyer-form / intake templates (SELECT)
Where it lives          the support console (Admin Controls → Manage Templates; every call carries `client_company_uuid`)
How to do it            through the console; runners `ts-api-run.ts`, `ts-ui-run.ts`; the intake builder `/templates/create?template_for=intake`
Needs a yes?            creating a buyer-form template makes it the company's ACTIVE one; the intake builder creates an "Intake Condition Mapping" on save — both need a yes
Put back                delete our own after
Traps                   see above: our own copies only, delete after
Code                    `ts-api-run.ts`, `ts-ui-run.ts` (on demo since 8 Dec)

### Template history (audit trail) available
When a case needs it    Template Audit Trail cases ("Template History", "restore a version")
Read first              `is_template_audit_trail_available` on the environment
Where it lives          sandbox / preview builds only
How to do it            run those cases on the sandbox / preview (→ `companies.md` preview recipe)
Needs a yes?            restore is super admin / Procol staff only
Put back                —
Traps                   not on UAT
Code                    none yet
