# Screen: flexi_record-id-RHBRTnBO (/flexi_record/Z1pYWmM%3D/RHBRTnBO)

Captured 2026-12-10 on company 900004. 126 controls, 0 with a known effect, 3 test cases written from it.

## How to reach the flexi_record-id-RHBRTnBO screen

Plan steps: (unknown). Path: `/flexi_record/Z1pYWmM%3D/RHBRTnBO`.
Headings on it: VENDOR | BUYER | LINE ITEMS | ORGANIZATIONAL DATA | Company Code * Purchasing Organization * Purchasing Group * | PAYMENT & DOWN PAYMENT | Payment Method * Retention Indicator DP Category Retention Percentage VFS Payment | DELIVERY & DISPATCH | QUALITY & PENALTIES | COMMERCIAL CLAUSES | DOCUMENTS REQUIRED | TEXTS.

## What each control on flexi_record-id-RHBRTnBO does

## Test cases written from the flexi_record-id-RHBRTnBO screen

- GEN-SCR-456: Line item actions show their disabled states and Add Line Item opens its entry flow. Steps: Log in to Procol (buyer side) with the buyer user Open the PO draft at /flexi_record/Z1pYWmM%3D/RHBRTnBO Click "Line Items" Move the mouse over "Bulk Edit" Try to click "Bulk Edit" Try to click "Previous page" Try to click "Next page" Click "Add Line Item" Expected: "Bulk Edit", "Previous page", and "Next page" are greyed out; attempting to click them does not open bulk editing or change the page. Record any tooltip explaining what enables each control. Record what happens when "Add Line Item" is clicked, including whether an entry row, panel, or dialog appears and which required markers it shows. The supplied screen does not establish the enabling conditions or the entry flow. [plan: full]
- GEN-SCR-457: Add Document opens the document entry flow. Steps: Log in to Procol (buyer side) with the buyer user Open the PO draft at /flexi_record/Z1pYWmM%3D/RHBRTnBO Click "Documents Required" Click "Add Document" Expected: Record what happens when "Add Document" is clicked: whether a dialog, panel, or new document row opens, its visible title, and any required markers. Do not add or upload a document. The supplied screen does not specify the resulting entry flow. [plan: full]
- GEN-SCR-458: Discard draft requests confirmation before removing the draft. Steps: Log in to Procol (buyer side) with the buyer user Open the PO draft at /flexi_record/Z1pYWmM%3D/RHBRTnBO Click "Discard draft" Stop without confirming the discard Expected: Record whether a confirmation dialog appears, its exact warning text, and the available choices. Do not complete the discard. If no confirmation appears, record what happens and whether the draft remains visible; the supplied screen does not establish the confirmation behavior. [plan: full]
