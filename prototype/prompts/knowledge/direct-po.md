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
  **Bulk Upload** (Products > Bulk Upload): download the template (column "Allowed for Direct PO"), fill, upload;
  products made this way are Active at once.
- Purchase Requisitions: the list, then one PR's details; tick line items → **Purchase Items** → **Create PO**.
  With a line item that is not allowed, Create PO is greyed out and its hover reads
  "Direct PO not allowed for one or more selected items"; a request sent anyway is refused with
  "Direct PO is not allowed for: <product codes>" (one message, every blocked code, each once).
  A PR's "Actions" menu is NOT where Create PO lives.
- Purchase Orders: the draft PO opens from Purchase Orders; "Send for Validation" starts the ERP check and the
  PO approval — never press it on a shared company without the tester's yes.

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
