# Products, locations, units, variants, codes

A case that edits product data edits **its own fresh product**, never a shared one (3 Dec: a run flipped the shared
"No" product to Yes and every later result was wrong).

### A product that exists, found by name
When a case needs it    "the test product", "product Bolt", "CYLINDER WITH KEY & KNOB", any named product
Read first              `GET /products/search?query=<name>` — pick the option whose name IS the product; the DB (SELECT) for status
Where it lives          the company's catalogue (`products`, status; in-review = 3 / 4)
How to do it            search the exact name; when the case's product belongs to another company, map it to this company's own (`config/test-data-map.json`) after reading its real value
Needs a yes?            none
Put back                nothing
Traps                   the Products list's search defaults to Product Code; search is case-sensitive on ordering and one regex of the whole text (word order or double spaces → nothing); names with hidden characters (nbsp, en-dash, tabs) are unsearchable; the list hides in-review products (status 3/4) — they are under Approvals → Initiated by me
Code                    `src/ui/uiSetup.ts` (product by name: `/products/search`, `shape.product`); `config/test-data-map.json`

### A fresh product in a known state (bulk upload)
When a case needs it    "a new product", "a product created for this case", any case that edits a product's fields
Read first              the company's bulk template (Products → Bulk Upload → Download Template: sheet "Products" + "Data Sheet" of allowed values)
Where it lives          the catalogue; the upload job row (its Download Excel = the error sheet)
How to do it            fill the template's "Products" sheet from the Data Sheet's allowed values → Upload File → the job row; an uploaded product is **Active at once, no approval** — the fastest way to a fresh product in a known state
Needs a yes?            none on approved companies; on a client → the tester's yes (it adds a catalogue record)
Put back                deactivate it after the case if the company allows; list it in the run's records
Traps                   on GMMCO the material code = the L6 commodity's code, one product per commodity (an existing L6 → "Failed to generate material code"); `POST /products/products_populate {sheet: base64}` with header 'Item Code' skips the duplicate check (bug PB-50 — don't rely on it); `POST /products` needs RAW category_id / unit_ids
Code                    generic `upload` step (`procol-ui-tests/src/plan/generic/catalog.ts`); `make_upload_file{rows}`: none yet

### A product added on the screen (with approval)
When a case needs it    "add a product", "the product goes to review", Material Creation approval cases
Read first              the company's mandatory product fields; the Material Creation workflow and its approver (must be this login or a QA person)
Where it lives          Products → Add Product → "Select Approval Flow" → Approvals
How to do it            fill the company's mandatory fields (GMMCO: SAP Material Description 40 ch, Long Description, HSN/SAC Code 8 digits, UOM, Plant Location; Storage Location / Profit Center / Material Tax Classification unlock a beat later; Material Type; the 6-level category cascade — every L6 list is empty, so "Create new commodity" is part of the recipe) → "Select Approval Flow" (the flow whose step is this login) → the product is in review → `/approvals` → Pending on me → tick the row → Add Response → Approve
Needs a yes?            none where the approver is this login; a flow ending on a real person → never (→ `workflows.md`)
Put back                list the product; never approve someone else's
Traps                   only `.has-error` form explains are refusals (antd `.ant-form-explain` also holds hints); in-review products are not in the Products list
Code                    `fill_required` (`planner.ts`, `runPlan.ts`); `procol-ui-tests/src/support/requiredFields.ts` (`textFor`); `dpo-restore-setup.ts`, `dpo-approve-pending.ts` (on `learn`: `git show spine/learn:procol-ui-tests/scripts/<name>`)

### A product whose variants are all inactive
When a case needs it    "inactive product", "all variants switched off"
Read first              `product_qualities` for the product (SELECT)
Where it lives          the product's variants
How to do it            it cannot be built: creating a product adds one ACTIVE variant; editing a variant switches the old one off and adds a new ACTIVE one (and re-cases the name)
Needs a yes?            never — impossible from the screen or the API
Put back                —
Traps                   do not try; say so: "needs a product whose variants are all inactive; neither the screen nor the API can make one; a dev can set it in the database"
Code                    none (impossible)

### A product extended field set (e.g. "Allowed for Direct PO")
When a case needs it    "a product allowed for Direct PO", "a product not allowed", extended-field cases
Read first              `extended_fields` (item_type Product) for the product (SELECT)
Where it lives          `extended_fields`; a change goes through product approval
How to do it            edit the field on the case's OWN fresh product → the change goes to approval → approve it (this login as approver)
Needs a yes?            none on our own product; never on a client's shared product
Put back                not automatic: a rejected change is NOT reverted — use a fresh product per case
Traps                   3 Dec drift: a shared "No" product flipped to Yes poisoned every later case; GMMCO's dev's Yes products (728663L, CA0101001004001, CS0301001001001, 1122L) are untouchable
Code                    none yet

### The template's unit on the product
When a case needs it    any event built on a template with a fixed unit (M3M `nos`)
Read first              the template's unit and the product's units
Where it lives          the product's units; the template
How to do it            pick a product that has the template's unit, or pass the unit to the build (`choose.unit`)
Needs a yes?            none
Put back                nothing
Traps                   "The unit bag is not present" = the unit is missing on the product; refrigerant gases are KG — mixed units are possible
Code                    `src/checks/eventJourney.ts` (`choose.unit`)

### A delivery location (hub) — active, inactive, or the first active one
When a case needs it    "Delivery location", "Plant", "first active hub", "QA delivery location North"
Read first              the company's buyer hubs and their status (SELECT); what the case names vs what this company has
Where it lives          `buyer_hubs`
How to do it            create screen: the required "Delivery location" cell starts EMPTY — pick it (dropdown cells wait up to 6 s for the server option; matched across spacing / brackets); "Pan India" or the first option when the case's value belongs to another company. "First active hub" cases: make a hub inactive for seconds `PATCH /buyer_hubs/edit {id, status:"in_active"}`, run, restore
Needs a yes?            none to pick; making a hub inactive → approved companies only, restored at once
Put back                the hub's status back to active; read it back
Traps                   `completeRequiredCells` fills what `fillFirstLineItem` left; a case written for another company names its locations — map them
Code                    `procol-ui-tests/src/plan/runPlan.ts` (`completeRequiredCells`); `fillFirstLineItem` (`procol-ui-tests/src/flows/…`); hub inactive/restore: none yet

### A product code / item code on a PR line
When a case needs it    "item code", "material code", PR lines published on a template that requires an Item Code
Read first              the PR line's item code; the template's locked columns
Where it lives          the product / the PR line (from the ERP on SAP companies)
How to do it            use PR lines that carry an item code (on M3M: our SVC-DUMMY-11191618-01…10 service PRs); on SAP companies Material Code is read-only
Needs a yes?            never to edit a client's ERP data
Put back                nothing
Traps                   a PR line without an Item Code cannot be published on templates that require it (M3M Project Purchase Template, locked and empty); duplicate product codes exist from ERP integration
Code                    `src/checks/eventJourney.ts` (`fromPr`)
