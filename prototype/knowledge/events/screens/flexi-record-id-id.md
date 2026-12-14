# Screen: flexi_record-id-id (/flexi_record/Y3BaUWs=/a3BOTk5r)

Captured 2026-12-14 on company 34020. 31 controls, 0 with a known effect, 4 test cases written from it.

## How to reach the flexi_record-id-id screen

Plan steps: (unknown). Path: `/flexi_record/Y3BaUWs=/a3BOTk5r`.

It shows: Showing 3 out of 3 results. /1.

## What each control on flexi_record-id-id does

## Test cases written from the flexi_record-id-id screen

- GEN-SCR-471: Choose is disabled on the draft purchase order. Steps: Log in to Procol (buyer side) with the buyer user Open /flexi_record/Y3BaUWs=/a3BOTk5r Confirm that "Draft" is displayed Move the mouse over "Choose" Try to click "Choose" Expected: "Choose" is disabled and cannot be used to select a value. Record what happens when hovering and clicking, including any exact tooltip or explanation of what enables it. If no enabling condition is displayed, record that no explanation is shown. [plan: full]
- GEN-SCR-472: Required purchase order line columns have visible markers. Steps: Log in to Procol (buyer side) with the buyer user Open /flexi_record/Y3BaUWs=/a3BOTk5r Click "PO Line Item" Inspect the required marker beside "Item Category" Inspect the required marker beside "Material Group" Inspect the required marker beside "Quantity" Inspect the required marker beside "UOM" Inspect the required marker beside "Unit Price" Inspect the required marker beside "Tax Code" Expected: "PO Line Item" is selected. Each of the six listed columns has a visible required marker. The screen shows "Showing 3 out of 3 results." [plan: full]
- GEN-SCR-473: Submit PO reveals the next submission step. Steps: Log in to Procol (buyer side) with the buyer user Open /flexi_record/Y3BaUWs=/a3BOTk5r Confirm that "PO/2026/70" and "Draft" are displayed Click "Submit PO" Expected: Record what happens: whether a submission form or confirmation opens, the purchase order submits immediately, or the app refuses. Capture any exact refusal message and the resulting status. Do not complete a further confirmation if one opens. [plan: full]
- GEN-SCR-474: New reveals how to add a purchase order line. Steps: Log in to Procol (buyer side) with the buyer user Open /flexi_record/Y3BaUWs=/a3BOTk5r Click "PO Line Item" Note the message "Showing 3 out of 3 results." Click "New" Expected: Record what happens after clicking "New", including whether a form, drawer, dialog, or inline row opens. Record the visible required markers, any exact message, and whether the result count changes before any data is entered. [plan: full]
