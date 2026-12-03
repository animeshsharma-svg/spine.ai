---
name: direct-po
title: Create PO straight from a PR (Direct PO) and the product field "Allowed for Direct PO"
match: direct po|create po|allowed for direct po|flexi order|po from (a |the )?pr\b|eligib
---
**What it is.** On an approved Purchase Requisition the buyer ticks line items, opens **Purchase Items** and
chooses **Create PO**: a draft PO is made from those line items with no RFQ, event or contract; the buyer
picks the vendor and types the prices on the PO form. With the company's eligibility check on, every ticked
line item's product must be Active, picked from the product master (not free text) and have
"Allowed for Direct PO" = Yes; a service line item needs every remaining activity to be Yes.

**Where things are on the screens (GMMCO on UAT, read 2 Dec 2026).**
- Products: the **Products** menu → list (Create Product, Search, columns Item Name · Product Code · Status).
  **Add Product** has the dropdown **Allowed for Direct PO** (Yes / No) beside Material Code, UOM, Material Type.
  Its mandatory boxes (read 2 Dec 2026): SAP Material Description (the product's name, 40 characters), Long Description,
  HSN/SAC Code (8 digits), UOM, Plant Location, Material Tax Classification; Storage Location and Profit Center are
  greyed out until a Plant Location is chosen. **Material Code is read-only** — SAP fills it, nobody types a product code
  here (a case that types a product code cannot be done on GMMCO; say so). Pressing **create** with a mandatory box empty
  keeps the form open with red field messages; a complete product goes to the Products list with Status "In review"
  (GMMCO's product creation approval), and is Active once approved.
  **Bulk Upload** (Products > Bulk Upload): download the template (column "Allowed for Direct PO"), fill, upload;
  products made this way are Active at once.
  On the Bulk Upload screen (Products > Bulk Upload, address /product/bulk-upload) "NEW UPLOAD" opens the "Upload Excel"
  pop-up: a file box (.xlsx / .xls, up to 10 MB), "OR", and a "Download Template" button that downloads GMMCO's
  MaterialCodification template (sheet "Products": the header row — SAP Material Description, Long Description, UOM, Plant Location, Activity,
  Storage Location, Profit Center, HSN/SAC Code, Material Type, HSN Code Suggestion, Material Tax Classification, Allowed for Direct PO (read from
  a job's error sheet 3 Dec 2026) — + one sample row; sheet "Data Sheet": the allowed
  Material Types, L1 Categories, Plant Locations, UOM, Type of Supplier, Activity). OK sends the file; the upload runs in
  the background and the list shows Status, Total / Completed / Failed Entries and, per job, an "Error Product Sheet"
  "Download Excel" button — greyed out while the job runs or when no row failed (it is the error sheet, not the template;
  read 3 Dec 2026 from the app's code). A row's "Allowed for Direct PO" takes Yes / No (case-insensitive) or blank; any
  other word fails that row only, the other rows go through.
- Purchase Requisitions: the list, then ONE PR's own page (open the PR number from the list; address
  /purchase-requisitions/<key>). On the PR's page the line items are filtered by the buttons Open n / m, In Progress, Completed: with an In Progress line item ticked (a PO already made from it) the Purchase Items menu shows no Create PO at all. Tick OPEN line items → **Purchase Items** → **Create PO**. On the LIST
  the Purchase Items menu offers only Start New Project and Purchase Contract — Create PO is not there (checked 3 Dec 2026).
  With a line item that is not allowed, Create PO is greyed out and its hover reads
  "Direct PO not allowed for one or more selected items"; a request sent anyway is refused with
  "Direct PO is not allowed for: <product codes>" (one message, every blocked code, each once).
  A PR's "Actions" menu is NOT where Create PO lives.
- Purchase Orders: the draft PO opens from Purchase Orders; "Send for Validation" starts the ERP check and the
  PO approval — never press it on a shared company without the tester's yes.

**Records that exist on GMMCO UAT (made by QA on 2 Dec 2026; read from the database 3 Dec 15:10 IST; use these, never a real SAP PR).**
Products (all under QA DPO Pooja Items > QA DPO Test; name → product code → Allowed for Direct PO):
QA DPO Pooja Thali → CS1314005001001 → Yes · QA DPO Agarbatti → CS1314005001002 → Yes · QA DPO Diya → CS1314005001018 → Yes ·
QA DPO Camphor → CS1314005001019 → Yes · QA DPO Form Yes → CS1314005001028 → Yes · QA DPO Bulk Yes → CS1314005001020 → Yes ·
QA DPO Bulk Yes 2 → CS1314005001027 → Yes · QA DPO Bulk Capital YES → CS1314005001025 → Yes · QA DPO Bulk Small yes → CS1314005001023 → Yes ·
QA DPO Bearing → CS1314005001003 → No · QA DPO Bolt → CS1314005001004 → No · QA DPO Nut → CS1314005001005 → No · QA DPO Bulk No → CS1314005001021 → No ·
QA DPO Gloves → CS1314005001006 → (empty) · QA DPO Bulk Empty → CS1314005001022 → (empty) · QA DPO Bulk Maybe → CS1314005001024 (the refused upload row) ·
spares QA DPO Spare 1–7 → CS1314005001011…017 (Spare 4 is on hold / rejected, Spare 5 inactive — the "not Active" examples), QA DPO Broom / Floor Cleaner / Grease / Spanner Set → …007/008/009/010.
Purchase Requisitions (numbers start QADPO-PR-; every line item is at plant TS02, UOM "ea"). STILL OPEN on 3 Dec 15:10 IST:
QADPO-PR-C (Bearing, Bolt, Nut — all No: the "refused" PR), QADPO-PR-B (only its Bearing line is open), QADPO-PR-DUP (Bearing twice open, Bolt in progress),
QADPO-PR-BIG (many open lines: Agarbatti, Spare 1, Spare 3, Bulk Yes, Bulk Yes 2, Form Yes = Yes; plus Bearing line 310 and Nut line 320 = No — tick only
the Yes lines for an allowed PO, or a Yes line + Bearing for a mixed refusal), QADPO-PR-CAMPHOR (Camphor, Yes), QADPO-PR-DIYA (Diya, Yes),
QADPO-PR-MAYBE (Bulk Maybe), QADPO-PR-H (Spare 4, not Active), QADPO-PR-I (Spare 5, not Active).
USED UP (Completed — no open line): QADPO-PR-A, A2, B2 (both lines went into draft PO 6500001243 on 3 Dec), CAPS, D (Gloves), G, K, QTY; QADPO-PR-RFQ is in an event.
There is NO open Pooja Thali or Gloves line any more: a case that needs one raises a fresh PR (below). Draft POs made so far: 6500001235, 6500001240, 6500001241, 6500001243.
A case that says "QA DPO Material PR" / "the approved PR" means: the QADPO PR above whose OPEN line items match the products it ticks; none matching → raise one.

**Raising a PR the run needs (Procol Support may; read 3 Dec 2026 from the app's code).** Purchase Requisitions → "Upload PRs" (address
/purchase-requisitions/bulk-upload) → "NEW UPLOAD" → the "Upload PR Sheet" pop-up: "PR Type" (Material / Service), a file box, "Download Template".
The Material template's columns: PR Number (Optional), PR Item Number, Product Code, Product Description (Optional), Location Code, Quantity, UOM,
Delivery Date (DD/MM/YYYY) (Optional), Release Date (DD/MM/YYYY) (Optional), Purchase Group / Purchase Org / HSN Code / GL Account Number / Assignee Email /
Item Description / Fixed Vendor (all Optional). One row per line item: PR Number "QADPO-PR-<stamp>", PR Item Number 10, 20, 30…, Product Code from the
table above, Location Code TS02, Quantity, UOM ea. The upload runs in the background; the PR appears on the Open tab, already approved (no approval
workflow for uploaded PRs on GMMCO), a minute later at most. Service PRs with activities cannot be made this way (only the SAP integration makes them).

**The flows.** Product made (or edited) with the field → approval → Active → PR with that product →
Create PO allowed / refused → draft PO → (approval, numbering, PR closing as before).

**Rules worth a case each.** Empty field = not eligible. Draft, in review, rejected, inactive, deleted and
free-text products are never eligible, whatever the field says. One blocked line item blocks the whole
action and nothing changes (no PO, no draft, PR quantities and statuses as before, no emails). Only the
ticked line items are checked; none ticked = every open line item. The check happens when Create PO is
pressed, with the product's value at that moment. An existing draft PO is not affected by a later No.
Purchase Contract POs, event award POs, the purchase cart and ERP POs are not touched. Other companies see
no field and no refusal.

**What tends to go wrong here.** Two Create PO requests at the same moment make two draft POs for the same
line items. Lowering a draft PO's quantity never gives the rest back to the PR. PR item details show a
service as not allowed even when every activity is Yes.

**Ask first.** Which GMMCO login may the run use (never a GMMCO employee's)? Which products and PRs are the
tester's own (names starting "QA DPO")? May a draft PO be sent for validation (it reaches real approvers)?


## Names the written cases use for records (3 Dec 2026)

- "QA DPO Material PR" / "the approved QA DPO Material PR" = one of the material PRs that still have open line items: QADPO-PR-C (QA DPO Bearing, QA DPO Bolt, QA DPO Nut — all "Allowed for Direct PO" No), QADPO-PR-B (QA DPO Bearing open; its Pooja Thali line is used up), QADPO-PR-BIG (many Yes lines plus Bearing and Nut). A case that needs a YES line uses QADPO-PR-BIG; a NO line QADPO-PR-C. open_pr takes the PR NUMBER (QADPO-PR-C), select_pr the product's name.
- "QA DPO Service PR", "QA DPO Maintenance Service", "QA DPO Cleaning Service", "QA DPO Inspection", "QA DPO Repair", "QA DPO Sweeping", "QA DPO Mopping": NO such service products or service PR exist on GMMCO yet (set-up case DPO-SET-006 has not been done). A case that starts from them is "Not run — set-up missing", never an automation gap.
- QADPO-PR-DUP: on 3 Dec the run itself turned its Bearing and Bolt lines "in progress" by starting events from them (the old PR → event chain). Until those draft events are deleted, PR-DUP has no open line. QADPO-PR-BIG lost its Agarbatti and Spare 3 lines the same way.
- A product named in a case that is not in the table above (QA DPO Double Submit, QA DPO Blank Direct PO, QA DPO Spare…) is one the case itself creates on Add Product; the run makes it with a fresh stamp — never a question.

- Add Product (3 Dec 2026 evening, probed): CREATE with every starred box filled is refused by the server — POST /api/products answers 422 "Category can't be blank" — and the screen shows NOTHING (no message, the form stays). "Material Type" is the box the server calls Category; it is not starred. fill_required{also:["Material Type"]} fills it. A refusal the screen does not show is itself worth a bug note.
- Add Product categories on GMMCO: a 6-level cascade (Category(L1) → Sub Category(L2) → Type of Material(L3) → Build/Application/Composition(L4) → Shape/Structure/Class(L5) → Specifications/Dimensions-Make(L6)); every QA DPO product sits under Consumables → Other Consumables (database, 3 Dec 2026). The "00 #" branch dead-ends: L6 offers only "Create new commodity", which opens an "Add Categories" dialog. The form requires ALL SIX levels once a level has children, and most branches dead-end (Other Consumables → Tarpaulin has no L4). The complete QA branch: Consumables → Other Consumables → Stationery → QA DPO Pooja Items → QA DPO Test → QA DPO Bolt (or QA DPO Gloves) — fill_required{values:{"Category(L1)":"Consumables","Sub Category(L2)":"Other Consumables","Type of Material(L3)":"Stationery","Build/Application/Composition of Material(L4)":"QA DPO Pooja Items","Shape/Structure/Class of Material(L5)":"QA DPO Test","Specifications/Dimensions of Material-Make(L6)":"QA DPO Bolt"}}.
- After CREATE the app asks "Select Approval Flow" (a dialog): the runner picks the flow (the QA one when offered) and confirms; closed instead, the product stays created with no flow (status 3) and is nowhere to be seen. A new product in review is NOT in the Products list (hidden by name, code and page) — it is under Approval Requests (/approvals), tab "Initiated by me" (its approver sees it under "Pending on me"). Products CS1314005001030/31/32 were made by spine on 3 Dec night.

## Product bulk upload on GMMCO (probed 4 Dec 2026)
- The pop-up "Upload Product Sheet" has the file box, "Download Template", Cancel and Ok. It stays open after Download Template (press Escape, then NEW UPLOAD again to upload).
- Template MaterialCodification_BulkUpload_47053.xlsx: sheet "Products" (24 columns) and "Data Sheet" (allowed Material Types, L1 Categories, Plant Locations, UOM, Type of Supplier, Activity, Commodity, BEC Code). The sample row leaves Plant Location empty — the upload refuses it ("Plant Location is required").
- Values the upload accepts: UOM ea · Plant Location ADRIYALA · Activity Fast · Storage Location "S001 - Yard" · Profit Center "GODAVARIKHANI-EMP - GTS02EM" · HSN/SAC Code 84821010 · Material Type "NON OEM/OEM" · Material Tax Classification "Taxable under GST" · Category(L1) Consumables · Sub Category(L2) Other Consumables · L3 Stationery · L4 QA DPO Pooja Items · L5 QA DPO Test · L6 a NEW name each time · Type of Supplier "L:Procured from a local supplier". L1+L2 alone → "L3 Category is required for non_oem". An existing L6 → "Failed to generate material code" (the material code ends in the L6 commodity's code: one product per commodity; the upload creates the new L6 by itself).
- An uploaded product is Active at once (no approval), unlike Add Product. The job row (first row of the list) goes Completed; "Download Excel" on it is the error sheet (Error column first).
- The Products list keeps a SAVED column filter (filter button badge, e.g. Integration Status = Success) that hides new products ("No rows found"): clear it ("Clear Filter" in the filter pop-over) before searching. The runner's fill{label:"Search"} does this by itself.
