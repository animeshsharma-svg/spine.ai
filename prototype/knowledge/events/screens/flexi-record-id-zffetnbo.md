# Screen: flexi_record-id-ZFFETnBO (/flexi_record/Z1pYWmM%3D/ZFFETnBO)

Captured 2026-12-10 on company 900004. 126 controls, 0 with a known effect, 4 test cases written from it.

## How to reach the flexi_record-id-ZFFETnBO screen

Plan steps: (unknown). Path: `/flexi_record/Z1pYWmM%3D/ZFFETnBO`.
Headings on it: VENDOR | BUYER | LINE ITEMS | ORGANIZATIONAL DATA | Company Code * Purchasing Organization * Purchasing Group * | PAYMENT & DOWN PAYMENT | Payment Method * Retention Indicator DP Category Retention Percentage VFS Payment | DELIVERY & DISPATCH | QUALITY & PENALTIES | COMMERCIAL CLAUSES | DOCUMENTS REQUIRED | TEXTS.

## What each control on flexi_record-id-ZFFETnBO does

## Test cases written from the flexi_record-id-ZFFETnBO screen

- GEN-SCR-467: Submit PO checks required fields before submission. Steps: Log in to Procol (buyer side) with the buyer user Open /flexi_record/Z1pYWmM%3D/ZFFETnBO Locate the required "Select" field and check its required marker Locate "Select Date" and check that it is marked required but cannot be edited Click "Submit PO" Expected: The required markers are visible, and "Select Date" cannot be edited. The purchase order is not submitted with the required "Select" field empty. Record what happens, including the exact validation message and which missing fields are highlighted. Record whether the disabled required date affects submission; its handling is not specified. [plan: full]
- GEN-SCR-468: Disabled line-item controls cannot be used in the current draft. Steps: Log in to Procol (buyer side) with the buyer user Open /flexi_record/Z1pYWmM%3D/ZFFETnBO Move the mouse over "Bulk Edit" Attempt to click "Bulk Edit" Attempt to click "Previous page" Attempt to click "Next page" Click "Add Line Item" Inspect the resulting screen and the state of "Bulk Edit" Expected: "Bulk Edit", "Previous page" and "Next page" are visibly disabled. Clicking them opens no editor and does not change pages. Record any tooltip exactly. Record what "Add Line Item" opens or adds, and whether "Bulk Edit" becomes enabled. The enabling conditions and pagination thresholds are not specified, so record what happens rather than assume them. [plan: full]
- GEN-SCR-469: Add Document opens the document-adding interface. Steps: Log in to Procol (buyer side) with the buyer user Open /flexi_record/Z1pYWmM%3D/ZFFETnBO Click the "Documents Required" tab Click "Add Document" Expected: Record what happens after clicking "Add Document": whether a dialog, panel, file chooser or inline entry appears, its visible heading, and any required markers. Do not add a document. The exact interface and document requirements are not specified. [plan: full]
- GEN-SCR-470: Discard draft is checked only up to its confirmation step. Steps: Log in to Procol (buyer side) with the buyer user Open /flexi_record/Z1pYWmM%3D/ZFFETnBO Click "Discard draft" once Record the resulting screen without taking any further action Expected: Check whether a confirmation appears before the draft is discarded. Record its exact message and visible choices. Do not select a choice that completes discarding. If the draft is discarded immediately, record that outcome as a missing confirmation safeguard and stop. [plan: full]
