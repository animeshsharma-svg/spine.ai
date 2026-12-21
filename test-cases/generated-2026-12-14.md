# Generated test cases — drafts (2026-12-14)

Every case below was written by the spine.ai assistant when someone typed a test case that no existing case covered.
They are DRAFTS: nothing here is in the catalog until a person reviews it and moves it into a catalog file
(the importer does not read `generated-*.md`, and `GEN-` ids are not parsed).

## 1. Drafts from the assistant

### GEN-SCR-471 — Choose is disabled on the draft purchase order

- **Why it matters.** Checks the disabled field and any visible explanation of what enables it without assuming an undocumented condition. Written from the flexi_record-id-id screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxn8mqo9/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-14 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-id — state
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer user has access to /flexi_record/Y3BaUWs=/a3BOTk5r. The purchase order shows Draft and Choose is disabled. User role: Buyer. Portal: Buyer portal.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open /flexi_record/Y3BaUWs=/a3BOTk5r 3. Confirm that "Draft" is displayed 4. Move the mouse over "Choose" 5. Try to click "Choose"
- **Expected.** "Choose" is disabled and cannot be used to select a value. Record what happens when hovering and clicking, including any exact tooltip or explanation of what enables it. If no enabling condition is displayed, record that no explanation is shown.
- **Oracle.** What the tester sees on the flexi_record-id-id screen.
- **Trace.** Medium · Negative · draft · `GEN-SCR-471` · layer ui · coverage full · typed: “screen flexi_record-id-id (/flexi_record/Y3BaUWs=/a3BOTk5r)”

### GEN-SCR-472 — Required purchase order line columns have visible markers

- **Why it matters.** Covers every column identified as required on this screen. Written from the flexi_record-id-id screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxn8mqo9/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-14 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-id — state
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer user has access to the purchase order at /flexi_record/Y3BaUWs=/a3BOTk5r, with PO Line Item selected and three results displayed. User role: Buyer. Portal: Buyer portal.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open /flexi_record/Y3BaUWs=/a3BOTk5r 3. Click "PO Line Item" 4. Inspect the required marker beside "Item Category" 5. Inspect the required marker beside "Material Group" 6. Inspect the required marker beside "Quantity" 7. Inspect the required marker beside "UOM" 8. Inspect the required marker beside "Unit Price" 9. Inspect the required marker beside "Tax Code"
- **Expected.** "PO Line Item" is selected. Each of the six listed columns has a visible required marker. The screen shows "Showing 3 out of 3 results."
- **Oracle.** What the tester sees on the flexi_record-id-id screen.
- **Trace.** High · Positive · draft · `GEN-SCR-472` · layer ui · coverage full · typed: “screen flexi_record-id-id (/flexi_record/Y3BaUWs=/a3BOTk5r)”

### GEN-SCR-473 — Submit PO reveals the next submission step

- **Why it matters.** Checks the enabled submission button without inventing submission prerequisites or refusal text. Written from the flexi_record-id-id screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxn8mqo9/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-14 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-id — button
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer user has access to the QA purchase order PO/2026/70 at /flexi_record/Y3BaUWs=/a3BOTk5r. It shows Draft and Submit PO is enabled. Use a QA record that may be submitted if the button acts immediately. User role: Buyer. Portal: Buyer portal.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open /flexi_record/Y3BaUWs=/a3BOTk5r 3. Confirm that "PO/2026/70" and "Draft" are displayed 4. Click "Submit PO"
- **Expected.** Record what happens: whether a submission form or confirmation opens, the purchase order submits immediately, or the app refuses. Capture any exact refusal message and the resulting status. Do not complete a further confirmation if one opens.
- **Oracle.** What the tester sees on the flexi_record-id-id screen.
- **Trace.** High · Edge · draft · `GEN-SCR-473` · layer ui · coverage full · typed: “screen flexi_record-id-id (/flexi_record/Y3BaUWs=/a3BOTk5r)”

### GEN-SCR-474 — New reveals how to add a purchase order line

- **Why it matters.** Checks what the enabled creation button opens from the selected line-item tab. Written from the flexi_record-id-id screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxn8mqo9/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-14 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-id — button
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer user has access to the QA purchase order at /flexi_record/Y3BaUWs=/a3BOTk5r. PO Line Item is selected, New is enabled, and three results are displayed. User role: Buyer. Portal: Buyer portal.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open /flexi_record/Y3BaUWs=/a3BOTk5r 3. Click "PO Line Item" 4. Note the message "Showing 3 out of 3 results." 5. Click "New"
- **Expected.** Record what happens after clicking "New", including whether a form, drawer, dialog, or inline row opens. Record the visible required markers, any exact message, and whether the result count changes before any data is entered.
- **Oracle.** What the tester sees on the flexi_record-id-id screen.
- **Trace.** High · Edge · draft · `GEN-SCR-474` · layer ui · coverage full · typed: “screen flexi_record-id-id (/flexi_record/Y3BaUWs=/a3BOTk5r)”

### GEN-JRN-164 — An extra RFQ item does not change the source purchase requisition

- **Why it matters.** A senior tester's addition to the journey "From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came o". **Draft, needs review** — written by the assistant on 2026-12-14 from a request typed in the chat box; the automation covers part of it — not yet: see the gaps.
- **Module / scenario.** Journey — From an open purchase requisition with 2 line items, click P — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** An open purchase requisition contains QA Bolt, quantity 10, and QA Washer, quantity 20. Buy Template is available. The buyer can create RFQs and add items.
- **Test data.** Title: QA PR Extra Item Draft; added product: QA Nut; quantity: 5
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Requisitions" 3. Click the "Open" tab 4. Open the purchase requisition containing QA Bolt and QA Washer 5. Click "Purchase Items" 6. Choose "RFQ" 7. Choose "Buy Template" 8. Enter QA PR Extra Item Draft in the title field 9. Open "Items" 10. Add QA Nut with quantity 5 11. Open "Participants" 12. Click "Invite Vendor" to invite everyone mapped to the products 13. Click "Save as draft" 14. From the left menu click "Purchase Requisitions" 15. Open the source purchase requisition
- **Expected.** The source purchase requisition still contains only QA Bolt, quantity 10, and QA Washer, quantity 20. QA Nut is not added to the purchase requisition. Record what happens to the purchase requisition's status and remaining purchasable quantities after saving the RFQ as a draft.
- **Oracle.** The source purchase requisition still contains only QA Bolt, quantity 10, and QA Washer, quantity 20. QA Nut is not added to the purchase requisition. Record what happens to the purchase requisition's status and remaining purchasable quantities after saving the RFQ as a draft.
- **Trace.** High · Positive · draft · `GEN-JRN-164` · layer ui · coverage partial · typed: “journey: From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came over, choose the template Buy Template, set the title, invite QA_Platfor”

### GEN-JRN-165 — Fractional and large quantities retain their exact values after reopening the draft

- **Why it matters.** A senior tester's addition to the journey "From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came o". **Draft, needs review** — written by the assistant on 2026-12-14 from a request typed in the chat box; the automation covers part of it — not yet: see the gaps.
- **Module / scenario.** Journey — From an open purchase requisition with 2 line items, click P — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** An open purchase requisition contains QA Cable, quantity 0.125, and QA Washer, quantity 10000. Buy Template is available and supports these products.
- **Test data.** Title: QA Quantity Precision Draft; QA Cable quantity: 0.125; QA Washer quantity: 10000
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Requisitions" 3. Click the "Open" tab 4. Open the purchase requisition containing QA Cable and QA Washer 5. Click "Purchase Items" 6. Choose "RFQ" 7. Choose "Buy Template" 8. Enter QA Quantity Precision Draft in the title field 9. Open "Participants" 10. Click "Invite Vendor" to invite everyone mapped to the products 11. Click "Save as draft" 12. From the left menu click "Events" 13. Click the "Drafts" tab 14. Open QA Quantity Precision Draft 15. Open "Items"
- **Expected.** QA Cable shows quantity 0.125, not 0 or 0.13. QA Washer shows quantity 10000, not a truncated value. The quantities remain attached to the correct products; they are not swapped between rows.
- **Oracle.** QA Cable shows quantity 0.125, not 0 or 0.13. QA Washer shows quantity 10000, not a truncated value. The quantities remain attached to the correct products; they are not swapped between rows.
- **Trace.** High · Edge · draft · `GEN-JRN-165` · layer ui · coverage partial · typed: “journey: From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came over, choose the template Buy Template, set the title, invite QA_Platfor”

### GEN-JRN-166 — Repeated vendor selection does not silently create duplicate participants

- **Why it matters.** A senior tester's addition to the journey "From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came o". **Draft, needs review** — written by the assistant on 2026-12-14 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — From an open purchase requisition with 2 line items, click P — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** An RFQ draft was created from an open two-item purchase requisition using Buy Template. QA_Platform Vendor 1 and QA_Platform Vendor 2 were each added by search. The draft has not been published.
- **Test data.** Search terms: QA_Platform Vendor 1; QA_Platform Vendor 2
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Events" 3. Click the "Drafts" tab 4. Open the RFQ draft 5. Open "Participants" 6. Search for QA_Platform Vendor 1 in the vendor search 7. Attempt to add QA_Platform Vendor 1 again 8. Search for QA_Platform Vendor 2 in the vendor search 9. Attempt to add QA_Platform Vendor 2 again 10. Click "Save as draft" 11. From the left menu click "Events" 12. Click the "Drafts" tab 13. Reopen the same RFQ draft 14. Open "Participants"
- **Expected.** Record what happens when an already selected vendor is added again: whether selection is disabled, the existing selection is retained, or another row appears. Record the exact refusal message if one appears. Count the participant rows after reopening and record whether each named vendor appears once or more than once.
- **Oracle.** Record what happens when an already selected vendor is added again: whether selection is disabled, the existing selection is retained, or another row appears. Record the exact refusal message if one appears. Count the participant rows after reopening and record whether each named vendor appears once or more than once.
- **Trace.** High · Edge · draft · `GEN-JRN-166` · layer ui · coverage none · typed: “journey: From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came over, choose the template Buy Template, set the title, invite QA_Platfor”

### GEN-JRN-167 — Saving changes to an existing draft does not create another event

- **Why it matters.** A senior tester's addition to the journey "From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came o". **Draft, needs review** — written by the assistant on 2026-12-14 from a request typed in the chat box; the automation covers part of it — not yet: see the gaps.
- **Module / scenario.** Journey — From an open purchase requisition with 2 line items, click P — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** One RFQ draft titled QA PR Draft Original exists. It was created from a two-item purchase requisition using Buy Template and has not been published. No event titled QA PR Draft Revised exists.
- **Test data.** Original title: QA PR Draft Original; revised title: QA PR Draft Revised
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Events" 3. Click the "Drafts" tab 4. Open QA PR Draft Original 5. Replace the title with QA PR Draft Revised 6. Click "Save as draft" 7. From the left menu click "Events" 8. Click the "Drafts" tab 9. Find QA PR Draft Revised 10. Open QA PR Draft Revised 11. Click "Save as draft" without changing any fields 12. From the left menu click "Events" 13. Click the "Drafts" tab 14. Find events with the original and revised titles
- **Expected.** There is exactly one event titled QA PR Draft Revised, with the "Draft" status badge. There is no separate event titled QA PR Draft Original. Saving the unchanged draft again does not create a second copy of QA PR Draft Revised.
- **Oracle.** There is exactly one event titled QA PR Draft Revised, with the "Draft" status badge. There is no separate event titled QA PR Draft Original. Saving the unchanged draft again does not create a second copy of QA PR Draft Revised.
- **Trace.** High · Positive · draft · `GEN-JRN-167` · layer ui · coverage partial · typed: “journey: From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came over, choose the template Buy Template, set the title, invite QA_Platfor”

### GEN-JRN-168 — A whitespace-only title has an observable draft-saving outcome

- **Why it matters.** A senior tester's addition to the journey "From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came o". **Draft, needs review** — written by the assistant on 2026-12-14 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — From an open purchase requisition with 2 line items, click P — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** The buyer is creating an RFQ from an open two-item purchase requisition. Buy Template is available. Required pricing-sheet fields can be completed so the title is the only field under test.
- **Test data.** Title: three spaces
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Requisitions" 3. Click the "Open" tab 4. Open the two-item purchase requisition 5. Click "Purchase Items" 6. Choose "RFQ" 7. Choose "Buy Template" 8. Complete the required pricing-sheet fields for both items 9. Enter three spaces in the title field 10. Open "Participants" 11. Click "Invite Vendor" to invite everyone mapped to the products 12. Click "Save as draft" 13. From the left menu click "Events" 14. Click the "Drafts" tab
- **Expected.** Record what happens: whether "Save as draft" refuses the whitespace-only title or creates a draft. If refused, record the exact on-screen message in quotes and whether the entered item data remains available. If saved, record the displayed title and whether it is blank, trimmed, or replaced with a generated title.
- **Oracle.** Record what happens: whether "Save as draft" refuses the whitespace-only title or creates a draft. If refused, record the exact on-screen message in quotes and whether the entered item data remains available. If saved, record the displayed title and whether it is blank, trimmed, or replaced with a generated title.
- **Trace.** Medium · Edge · draft · `GEN-JRN-168` · layer ui · coverage none · typed: “journey: From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came over, choose the template Buy Template, set the title, invite QA_Platfor”

### GEN-JRN-169 — A purchase requisition linked to a draft has an observable second-purchase outcome

- **Why it matters.** A senior tester's addition to the journey "From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came o". **Draft, needs review** — written by the assistant on 2026-12-14 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — From an open purchase requisition with 2 line items, click P — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** An open purchase requisition contains QA Bolt, quantity 10, and QA Washer, quantity 20. One RFQ titled QA First PR Draft has already been saved as a draft from both items. No RFQ from this purchase requisition has been published or awarded.
- **Test data.** Second title, if creation is allowed: QA Second PR Draft
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Requisitions" 3. Click the "Open" tab 4. Find the source purchase requisition 5. Open the source purchase requisition if it is still listed 6. Inspect the availability of "Purchase Items" 7. Click "Purchase Items" if it is enabled 8. Choose "RFQ" if stage selection is available 9. Inspect the products and quantities offered for the second RFQ 10. Choose "Buy Template" if a second RFQ can be created 11. Enter QA Second PR Draft in the title field if a second RFQ can be created 12. Click "Save as draft" if a second RFQ can be saved
- **Expected.** Record what happens to the source purchase requisition after the first draft: its tab, status badge, and whether "Purchase Items" is available. If another purchase attempt is refused, record the exact on-screen message in quotes. If allowed, record whether the second RFQ receives QA Bolt 10 and QA Washer 20, reduced quantities, or no items, and whether both drafts remain linked to the same purchase requisition.
- **Oracle.** Record what happens to the source purchase requisition after the first draft: its tab, status badge, and whether "Purchase Items" is available. If another purchase attempt is refused, record the exact on-screen message in quotes. If allowed, record whether the second RFQ receives QA Bolt 10 and QA Washer 20, reduced quantities, or no items, and whether both drafts remain linked to the same purchase requisition.
- **Trace.** High · Edge · draft · `GEN-JRN-169` · layer ui · coverage none · typed: “journey: From an open purchase requisition with 2 line items, click Purchase Items and start an RFQ, check both line items came over, choose the template Buy Template, set the title, invite QA_Platfor”

