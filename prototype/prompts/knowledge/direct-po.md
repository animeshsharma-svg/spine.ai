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
  MaterialCodification template (sheet "Products": the header row + one sample row; sheet "Data Sheet": the allowed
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

**Records that exist on GMMCO UAT (made by QA on 2 Dec 2026; use these names, never a real SAP PR).**
Products (all Active, codes CS1314005001001…027 under QA DPO Pooja Items > QA DPO Test): QA DPO Pooja Thali (Yes),
QA DPO Agarbatti (Yes), QA DPO Diya (Yes), QA DPO Camphor (Yes), QA DPO Bearing (No), QA DPO Bolt (No), QA DPO Nut (No),
QA DPO Gloves (field empty), spares QA DPO Spare 1–7.
Purchase Requisitions (Open tab, numbers start QADPO-PR-; read 3 Dec 2026): QADPO-PR-B2 (Pooja Thali Yes + Bearing No, BOTH
line items still open — the mixed PR to use), QADPO-PR-B (only its Bearing line still open; Pooja Thali used up),
QADPO-PR-C (Bearing, Bolt, Nut — all No, open), QADPO-PR-BIG (many Yes line items, open), QADPO-PR-DUP (Bearing twice; line 10
in progress), QADPO-PR-QTY, QADPO-PR-CAPS. QADPO-PR-A, D, G, H, I, K are no longer on the Open tab (used up).
Some were used up by earlier Create POs (QADPO-PR-A2 has two draft POs): a case that needs an open line item says
"a QADPO PR with the line item still open". Draft POs made from them: 6500001235, 6500001240, 6500001241.
A run on GMMCO is signed in as Procol Support, who adds products, raises PRs (Purchase Requisitions > Upload PRs,
PR Type Material: PR No, item no, product code, Location Code TS02, qty, UOM) and creates POs. Service PRs with
activities cannot be made from the screens (only the SAP integration makes them).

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
