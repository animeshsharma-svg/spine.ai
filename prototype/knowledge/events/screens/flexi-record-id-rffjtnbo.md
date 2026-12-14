# Screen: flexi_record-id-RFFjTnBO (/flexi_record/Z1pYWmM%3D/RFFjTnBO)

Captured 2026-12-10 on company 900004. 126 controls, 0 with a known effect, 4 test cases written from it.

## How to reach the flexi_record-id-RFFjTnBO screen

Plan steps: (unknown). Path: `/flexi_record/Z1pYWmM%3D/RFFjTnBO`.
Headings on it: VENDOR | BUYER | LINE ITEMS | ORGANIZATIONAL DATA | Company Code * Purchasing Organization * Purchasing Group * | PAYMENT & DOWN PAYMENT | Payment Method * Retention Indicator DP Category Retention Percentage VFS Payment | DELIVERY & DISPATCH | QUALITY & PENALTIES | COMMERCIAL CLAUSES | DOCUMENTS REQUIRED | TEXTS.

## What each control on flexi_record-id-RFFjTnBO does

## Test cases written from the flexi_record-id-RFFjTnBO screen

- GEN-SCR-463: Submit PO checks the required fields before submission. Steps: Log in to Procol (buyer side) with the buyer user Open the PO draft at /flexi_record/Z1pYWmM%3D/RFFjTnBO Locate the empty required "Select" field Check the required marker and disabled appearance of "Select Date" Click "Submit PO" Expected: The required markers are visible for "Select" and "Select Date", and "Select Date" cannot be edited. Record what happens after clicking "Submit PO": whether the draft remains open, which fields are highlighted, and the exact validation message in quotes. If submission proceeds despite the empty required field, record that outcome. [plan: full]
- GEN-SCR-464: Bulk Edit and pagination are disabled in the current draft. Steps: Log in to Procol (buyer side) with the buyer user Open the PO draft at /flexi_record/Z1pYWmM%3D/RFFjTnBO Move the mouse over "Bulk Edit" Try clicking "Bulk Edit" Move the mouse over "Previous page" Try clicking "Previous page" Move the mouse over "Next page" Try clicking "Next page" Inspect "Go to page number" and the visible pagination information Expected: "Bulk Edit", "Previous page" and "Next page" remain disabled; clicking them does not open an editor or change the page. Record any tooltip exactly in quotes, along with the visible page number and total page count. Record any explanation shown for what enables these buttons; if none is shown, record that the enabling condition is not stated. [plan: full]
- GEN-SCR-465: Add Line Item opens the line-item entry flow. Steps: Log in to Procol (buyer side) with the buyer user Open the PO draft at /flexi_record/Z1pYWmM%3D/RFFjTnBO Note the current number of line items Click "Add Line Item" Expected: Record what happens: whether a dialog, panel, new row or another page opens. Record its visible title, required markers and the resulting line-item count. Record whether an empty line is added immediately or only an entry flow opens; do not submit the PO. [plan: full]
- GEN-SCR-466: Discard draft requests confirmation before deleting the draft. Steps: Log in to Procol (buyer side) with the buyer user Open the PO draft at /flexi_record/Z1pYWmM%3D/RFFjTnBO Click "Discard draft" Read the confirmation content without confirming the discard Expected: Record whether a confirmation appears and copy its title and warning text exactly in quotes. The draft should not be deleted before confirmation. If no confirmation appears, record what happens and stop; do not take any further destructive action. [plan: full]
