# Generated test cases — drafts (2026-12-10)

Every case below was written by the spine.ai assistant when someone typed a test case that no existing case covered.
They are DRAFTS: nothing here is in the catalog until a person reviews it and moves it into a catalog file
(the importer does not read `generated-*.md`, and `GEN-` ids are not parsed).

## 1. Drafts from the assistant

### GEN-JRN-147 — Changing the vendor replaces the previous vendor's address

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplie". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, in Vendor Name pick 360 DEG — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A and Vendor B are existing QA test vendors whose names start with QA_Platform. Both are searchable in "Vendor Name" and have different addresses saved in their vendor records. This case is run in the buyer portal.
- **Test data.** Vendor A address: Street / House Number = 12 Market Road; Postal Code = 110001; City = New Delhi; Country / Region = India. Vendor B address: Street / House Number = 48 Lake Road; Postal Code = 400001; City = Mumbai; Country / Region = India.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its existing QA_Platform name 6. Select Vendor A from the search results 7. Note the value in "Supplier" 8. Click "Vendor Name" 9. Search for Vendor B using its existing QA_Platform name 10. Select Vendor B from the search results 11. Inspect "Supplier", "Street / House Number", "Postal Code", "City" and "Country / Region"
- **Expected.** "Supplier" identifies Vendor B rather than Vendor A. The address shows "48 Lake Road", "400001", "Mumbai" and "India". No address value from Vendor A remains.
- **Oracle.** "Supplier" identifies Vendor B rather than Vendor A. The address shows "48 Lake Road", "400001", "Mumbai" and "India". No address value from Vendor A remains.
- **Trace.** High · Positive · draft · `GEN-JRN-147` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplier, Street / House Number, Postal Code, City and Country / Region are fi”

### GEN-JRN-148 — Clearing the vendor does not leave an unnoticed supplier-address mismatch

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplie". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, in Vendor Name pick 360 DEG — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A is an existing QA test vendor whose name starts with QA_Platform and has a complete address in its vendor record. This case is run in the buyer portal.
- **Test data.** Vendor A address: Street / House Number = 12 Market Road; Postal Code = 110001; City = New Delhi; Country / Region = India.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its existing QA_Platform name 6. Select Vendor A from the search results 7. Inspect the populated supplier and address fields 8. Click "Vendor Name" 9. Attempt to clear the selected vendor using the field's available clear control 10. Inspect "Vendor Name", "Supplier", "Street / House Number", "Postal Code", "City" and "Country / Region"
- **Expected.** Record what happens: whether "Vendor Name" can be cleared, whether the supplier and address fields clear with it, and whether any fields retain Vendor A's values. If clearing is unavailable or refused, record the visible control state and the exact on-screen message.
- **Oracle.** Record what happens: whether "Vendor Name" can be cleared, whether the supplier and address fields clear with it, and whether any fields retain Vendor A's values. If clearing is unavailable or refused, record the visible control state and the exact on-screen message.
- **Trace.** High · Edge · draft · `GEN-JRN-148` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplier, Street / House Number, Postal Code, City and Country / Region are fi”

### GEN-JRN-149 — A vendor with missing address fields does not inherit another vendor's address

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplie". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, in Vendor Name pick 360 DEG — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A and Vendor B are existing QA test vendors whose names start with QA_Platform. Vendor A has a complete address. Vendor B has Street / House Number and City saved, but Postal Code and Country / Region are blank in its vendor record. This case is run in the buyer portal.
- **Test data.** Vendor A address: Street / House Number = 12 Market Road; Postal Code = 110001; City = New Delhi; Country / Region = India. Vendor B address: Street / House Number = 48 Lake Road; City = Mumbai; Postal Code = blank; Country / Region = blank.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its existing QA_Platform name 6. Select Vendor A from the search results 7. Click "Vendor Name" 8. Search for Vendor B using its existing QA_Platform name 9. Select Vendor B from the search results 10. Inspect "Supplier", "Street / House Number", "Postal Code", "City" and "Country / Region"
- **Expected.** If Vendor B can be selected, "Supplier" identifies Vendor B, "Street / House Number" shows "48 Lake Road" and "City" shows "Mumbai". Vendor A's postal code "110001" must not remain as Vendor B's postal code. Record what happens for the missing postal code and country: blank fields, defaults or a refusal. Record any refusal message exactly as displayed.
- **Oracle.** If Vendor B can be selected, "Supplier" identifies Vendor B, "Street / House Number" shows "48 Lake Road" and "City" shows "Mumbai". Vendor A's postal code "110001" must not remain as Vendor B's postal code. Record what happens for the missing postal code and country: blank fields, defaults or a refusal. Record any refusal message exactly as displayed.
- **Trace.** High · Edge · draft · `GEN-JRN-149` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplier, Street / House Number, Postal Code, City and Country / Region are fi”

### GEN-JRN-150 — A postal code keeps its leading zero

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplie". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, in Vendor Name pick 360 DEG — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A is an existing QA test vendor whose name starts with QA_Platform. Its vendor record contains the postal code as text, including the leading zero. This case is run in the buyer portal.
- **Test data.** Vendor A address: Street / House Number = 25 Main Street; Postal Code = 02108; City = Boston; Country / Region = United States.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its existing QA_Platform name 6. Select Vendor A from the search results 7. Inspect "Postal Code"
- **Expected.** "Postal Code" shows "02108", not "2108", "21,08" or a rounded number. The five characters match the saved vendor postal code.
- **Oracle.** "Postal Code" shows "02108", not "2108", "21,08" or a rounded number. The five characters match the saved vendor postal code.
- **Trace.** Medium · Edge · draft · `GEN-JRN-150` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplier, Street / House Number, Postal Code, City and Country / Region are fi”

### GEN-JRN-151 — An address keeps accented letters and an alphanumeric postal code

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplie". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, in Vendor Name pick 360 DEG — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A is an existing QA test vendor whose name starts with QA_Platform. Its vendor record contains the address below without transliteration. This case is run in the buyer portal.
- **Test data.** Vendor A address: Street / House Number = 125 Rue de l'Église; Postal Code = H2Y 1C6; City = Montréal; Country / Region = Canada.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its existing QA_Platform name 6. Select Vendor A from the search results 7. Inspect "Street / House Number", "Postal Code", "City" and "Country / Region"
- **Expected.** The fields show "125 Rue de l'Église", "H2Y 1C6", "Montréal" and "Canada". Accented letters are readable, the apostrophe is preserved, and the postal code retains its letters and internal space.
- **Oracle.** The fields show "125 Rue de l'Église", "H2Y 1C6", "Montréal" and "Canada". Accented letters are readable, the apostrophe is preserved, and the postal code retains its letters and internal space.
- **Trace.** Medium · Edge · draft · `GEN-JRN-151` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplier, Street / House Number, Postal Code, City and Country / Region are fi”

### GEN-JRN-152 — An unmatched vendor search cannot select a different supplier

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplie". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, in Vendor Name pick 360 DEG — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A is an existing QA test vendor whose name starts with QA_Platform and has a complete address. No vendor has a name matching the search text below. This case is run in the buyer portal.
- **Test data.** Unmatched search text = QA_Platform_NO_MATCH_987654321. Vendor A address: Street / House Number = 12 Market Road; Postal Code = 110001; City = New Delhi; Country / Region = India.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its existing QA_Platform name 6. Select Vendor A from the search results 7. Click "Vendor Name" 8. Type "QA_Platform_NO_MATCH_987654321" in the vendor search 9. Inspect the search results 10. Click the "City" field to leave the vendor search 11. Inspect "Vendor Name", "Supplier" and the address fields
- **Expected.** The search offers no matching vendor to select. The unmatched text must not become a selected vendor or populate a different supplier's address. Record what happens to the previous selection when leaving the search: whether Vendor A remains selected or the selection clears. Record the exact empty-results message if one is displayed.
- **Oracle.** The search offers no matching vendor to select. The unmatched text must not become a selected vendor or populate a different supplier's address. Record what happens to the previous selection when leaving the search: whether Vendor A remains selected or the selection clears. Record the exact empty-results message if one is displayed.
- **Trace.** High · Negative · draft · `GEN-JRN-152` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, in Vendor Name pick 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED, then check that Supplier, Street / House Number, Postal Code, City and Country / Region are fi”

### GEN-SCR-456 — Line item actions show their disabled states and Add Line Item opens its entry flow

- **Why it matters.** Checks the three disabled line item controls and the enabled action for adding a line, without guessing their enabling conditions. Written from the flexi_record-id-RHBRTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhlb7h6/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RHBRTnBO — button
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer portal: the PO draft shown on this screen is open. "Bulk Edit", "Previous page", and "Next page" are disabled.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the PO draft at /flexi_record/Z1pYWmM%3D/RHBRTnBO 3. Click "Line Items" 4. Move the mouse over "Bulk Edit" 5. Try to click "Bulk Edit" 6. Try to click "Previous page" 7. Try to click "Next page" 8. Click "Add Line Item"
- **Expected.** "Bulk Edit", "Previous page", and "Next page" are greyed out; attempting to click them does not open bulk editing or change the page. Record any tooltip explaining what enables each control. Record what happens when "Add Line Item" is clicked, including whether an entry row, panel, or dialog appears and which required markers it shows. The supplied screen does not establish the enabling conditions or the entry flow.
- **Oracle.** What the tester sees on the flexi_record-id-RHBRTnBO screen.
- **Trace.** High · Edge · draft · `GEN-SCR-456` · layer ui · coverage full · typed: “screen flexi_record-id-RHBRTnBO (/flexi_record/Z1pYWmM%3D/RHBRTnBO)”

### GEN-SCR-457 — Add Document opens the document entry flow

- **Why it matters.** Checks what the enabled document action opens. Written from the flexi_record-id-RHBRTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhlb7h6/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RHBRTnBO — button
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer portal: the PO draft shown on this screen is open and "Add Document" is enabled.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the PO draft at /flexi_record/Z1pYWmM%3D/RHBRTnBO 3. Click "Documents Required" 4. Click "Add Document"
- **Expected.** Record what happens when "Add Document" is clicked: whether a dialog, panel, or new document row opens, its visible title, and any required markers. Do not add or upload a document. The supplied screen does not specify the resulting entry flow.
- **Oracle.** What the tester sees on the flexi_record-id-RHBRTnBO screen.
- **Trace.** Medium · Positive · draft · `GEN-SCR-457` · layer ui · coverage full · typed: “screen flexi_record-id-RHBRTnBO (/flexi_record/Z1pYWmM%3D/RHBRTnBO)”

### GEN-SCR-458 — Discard draft requests confirmation before removing the draft

- **Why it matters.** Checks only the confirmation step of the destructive action. Written from the flexi_record-id-RHBRTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhlb7h6/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RHBRTnBO — button
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer portal: the PO draft shown on this screen is open and "Discard draft" is enabled. Use a disposable QA draft.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the PO draft at /flexi_record/Z1pYWmM%3D/RHBRTnBO 3. Click "Discard draft" 4. Stop without confirming the discard
- **Expected.** Record whether a confirmation dialog appears, its exact warning text, and the available choices. Do not complete the discard. If no confirmation appears, record what happens and whether the draft remains visible; the supplied screen does not establish the confirmation behavior.
- **Oracle.** What the tester sees on the flexi_record-id-RHBRTnBO screen.
- **Trace.** High · Edge · draft · `GEN-SCR-458` · layer ui · coverage full · typed: “screen flexi_record-id-RHBRTnBO (/flexi_record/Z1pYWmM%3D/RHBRTnBO)”

### GEN-SCR-459 — Required values are marked before Submit PO is used

- **Why it matters.** Checks the required markers, the disabled date field, and submission with missing required values without assuming an undocumented refusal message. Written from the flexi_record-id-RFhaTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhle3o6/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RFhaTnBO — negative
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer user in the Buyer portal, viewing an unsubmitted PO draft on this screen. At least one required "Select" is empty. "Select Date" is disabled and "Submit PO" is enabled.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the unsubmitted PO draft at /flexi_record/Z1pYWmM%3D/RFhaTnBO 3. Check the required marker beside "Select Date" 4. Click "Select Date" 5. Check the required marker beside the empty "Select" 6. Click "Submit PO"
- **Expected.** "Select Date" has a required marker but cannot be edited. The empty "Select" has a required marker. Record what happens after clicking "Submit PO", including the exact validation message, any highlighted fields, and whether the draft remains unsubmitted. The supplied screen does not establish the refusal wording.
- **Oracle.** What the tester sees on the flexi_record-id-RFhaTnBO screen.
- **Trace.** High · Negative · draft · `GEN-SCR-459` · layer ui · coverage full · typed: “screen flexi_record-id-RFhaTnBO (/flexi_record/Z1pYWmM%3D/RFhaTnBO)”

### GEN-SCR-460 — Line-item controls show their disabled state before an item is added

- **Why it matters.** Covers the disabled grid controls, the required line-item columns, and what Add Line Item opens. The conditions that enable the disabled controls are not supplied. Written from the flexi_record-id-RFhaTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhle3o6/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RFhaTnBO — state
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer user in the Buyer portal, viewing the PO draft in its supplied state: "Bulk Edit", "Previous page", and "Next page" are disabled, and "Add Line Item" is enabled.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the PO draft at /flexi_record/Z1pYWmM%3D/RFhaTnBO 3. Click the "Line Items" tab 4. Move the mouse over "Bulk Edit" 5. Try to click "Bulk Edit" 6. Try to click "Previous page" 7. Try to click "Next page" 8. Check the required markers on the line-item columns 9. Click "Add Line Item"
- **Expected.** "Bulk Edit", "Previous page", and "Next page" are disabled; clicking them does not open bulk editing or change the page. Required markers appear on "Item No.", "Material", "Short Text", "Material Group", "PO Quantity", "Order Unit", "Unit Price", "Tax Code", "Delivery Date", "Plant", "Storage Location", and "Account Assignment Category". Record what "Add Line Item" opens, any displayed explanation for the disabled controls, and whether their states change. Record what happens rather than assuming how these controls become enabled.
- **Oracle.** What the tester sees on the flexi_record-id-RFhaTnBO screen.
- **Trace.** High · Edge · draft · `GEN-SCR-460` · layer ui · coverage full · typed: “screen flexi_record-id-RFhaTnBO (/flexi_record/Z1pYWmM%3D/RFhaTnBO)”

### GEN-SCR-461 — Save Draft preserves additional notes

- **Why it matters.** Checks the enabled Save Draft action and persistence of an editable value on the draft. Written from the flexi_record-id-RFhaTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhle3o6/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RFhaTnBO — positive
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer user in the Buyer portal, viewing an editable, unsubmitted PO draft on this screen. "Save Draft" is enabled.
- **Test data.** Additional notes if any: QA draft persistence check 01
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the PO draft at /flexi_record/Z1pYWmM%3D/RFhaTnBO 3. Type "QA draft persistence check 01" in "Additional notes if any" 4. Click "Save Draft" 5. Record the message or destination shown after saving 6. Reopen the same PO draft at /flexi_record/Z1pYWmM%3D/RFhaTnBO 7. Check "Additional notes if any"
- **Expected.** "Additional notes if any" contains "QA draft persistence check 01" after reopening. The PO remains a draft rather than being submitted. Record the exact save message and any screen opened by "Save Draft"; their wording and destination are not supplied.
- **Oracle.** What the tester sees on the flexi_record-id-RFhaTnBO screen.
- **Trace.** High · Positive · draft · `GEN-SCR-461` · layer ui · coverage full · typed: “screen flexi_record-id-RFhaTnBO (/flexi_record/Z1pYWmM%3D/RFhaTnBO)”

### GEN-SCR-462 — Discard draft asks for confirmation before deleting the draft

- **Why it matters.** Checks only the confirmation step of the destructive action; the draft must not be discarded during this test. Written from the flexi_record-id-RFhaTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhle3o6/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RFhaTnBO — button
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer user in the Buyer portal, viewing a QA PO draft on this screen. "Discard draft" is enabled. Stop at the confirmation step and do not confirm deletion.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the QA PO draft at /flexi_record/Z1pYWmM%3D/RFhaTnBO 3. Click "Discard draft" 4. Record the confirmation content without selecting any action that completes discarding
- **Expected.** Record whether a confirmation opens and capture its exact wording. If a confirmation appears, the draft remains undiscarded while it is awaiting a decision. Do not complete the destructive action. The supplied screen does not establish the confirmation wording or guarantee that a confirmation exists.
- **Oracle.** What the tester sees on the flexi_record-id-RFhaTnBO screen.
- **Trace.** High · Edge · draft · `GEN-SCR-462` · layer ui · coverage full · typed: “screen flexi_record-id-RFhaTnBO (/flexi_record/Z1pYWmM%3D/RFhaTnBO)”

### GEN-SCR-463 — Submit PO checks the required fields before submission

- **Why it matters.** The screen marks Select and Select Date as required, but Select Date is disabled. Submission validation and its exact message need to be recorded. Written from the flexi_record-id-RFFjTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhlj68n/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RFFjTnBO — negative
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer · Buyer portal. The PO draft on this screen has an empty required Select field. Select Date is disabled as shown. Use a QA draft that must not become a submitted PO.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the PO draft at /flexi_record/Z1pYWmM%3D/RFFjTnBO 3. Locate the empty required "Select" field 4. Check the required marker and disabled appearance of "Select Date" 5. Click "Submit PO"
- **Expected.** The required markers are visible for "Select" and "Select Date", and "Select Date" cannot be edited. Record what happens after clicking "Submit PO": whether the draft remains open, which fields are highlighted, and the exact validation message in quotes. If submission proceeds despite the empty required field, record that outcome.
- **Oracle.** What the tester sees on the flexi_record-id-RFFjTnBO screen.
- **Trace.** Critical · Negative · draft · `GEN-SCR-463` · layer ui · coverage full · typed: “screen flexi_record-id-RFFjTnBO (/flexi_record/Z1pYWmM%3D/RFFjTnBO)”

### GEN-SCR-464 — Bulk Edit and pagination are disabled in the current draft

- **Why it matters.** These three buttons are explicitly disabled on this screen. Their explanations and enabling conditions must not be guessed. Written from the flexi_record-id-RFFjTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhlj68n/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RFFjTnBO — state
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer · Buyer portal. Open the PO draft in the supplied screen state, with Bulk Edit, Previous page and Next page disabled.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the PO draft at /flexi_record/Z1pYWmM%3D/RFFjTnBO 3. Move the mouse over "Bulk Edit" 4. Try clicking "Bulk Edit" 5. Move the mouse over "Previous page" 6. Try clicking "Previous page" 7. Move the mouse over "Next page" 8. Try clicking "Next page" 9. Inspect "Go to page number" and the visible pagination information
- **Expected.** "Bulk Edit", "Previous page" and "Next page" remain disabled; clicking them does not open an editor or change the page. Record any tooltip exactly in quotes, along with the visible page number and total page count. Record any explanation shown for what enables these buttons; if none is shown, record that the enabling condition is not stated.
- **Oracle.** What the tester sees on the flexi_record-id-RFFjTnBO screen.
- **Trace.** Medium · Edge · draft · `GEN-SCR-464` · layer ui · coverage full · typed: “screen flexi_record-id-RFFjTnBO (/flexi_record/Z1pYWmM%3D/RFFjTnBO)”

### GEN-SCR-465 — Add Line Item opens the line-item entry flow

- **Why it matters.** Add Line Item is enabled and is the screen's entry point for adding a PO line. Written from the flexi_record-id-RFFjTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhlj68n/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RFFjTnBO — button
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer · Buyer portal. The PO draft is open in the supplied screen state. No submission or deletion is needed.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the PO draft at /flexi_record/Z1pYWmM%3D/RFFjTnBO 3. Note the current number of line items 4. Click "Add Line Item"
- **Expected.** Record what happens: whether a dialog, panel, new row or another page opens. Record its visible title, required markers and the resulting line-item count. Record whether an empty line is added immediately or only an entry flow opens; do not submit the PO.
- **Oracle.** What the tester sees on the flexi_record-id-RFFjTnBO screen.
- **Trace.** High · Positive · draft · `GEN-SCR-465` · layer ui · coverage full · typed: “screen flexi_record-id-RFFjTnBO (/flexi_record/Z1pYWmM%3D/RFFjTnBO)”

### GEN-SCR-466 — Discard draft requests confirmation before deleting the draft

- **Why it matters.** Discard draft is destructive, so this case stops at the confirmation step. Written from the flexi_record-id-RFFjTnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhlj68n/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-RFFjTnBO — button
- **Who.** Buyer · Buyer portal
- **Setup.** Buyer · Buyer portal. A disposable QA PO draft is open on this screen. Do not complete any discard confirmation.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open the PO draft at /flexi_record/Z1pYWmM%3D/RFFjTnBO 3. Click "Discard draft" 4. Read the confirmation content without confirming the discard
- **Expected.** Record whether a confirmation appears and copy its title and warning text exactly in quotes. The draft should not be deleted before confirmation. If no confirmation appears, record what happens and stop; do not take any further destructive action.
- **Oracle.** What the tester sees on the flexi_record-id-RFFjTnBO screen.
- **Trace.** High · Positive · draft · `GEN-SCR-466` · layer ui · coverage full · typed: “screen flexi_record-id-RFFjTnBO (/flexi_record/Z1pYWmM%3D/RFFjTnBO)”

### GEN-JRN-153 — Changing the vendor does not leave the previous vendor's address

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** QA test Vendor A and Vendor B have different saved supplier and address details. Both names start with QA_Platform and are available in the Vendor Name search.
- **Test data.** Vendor A: Supplier = QA Supplier A; Street / House Number = 12 Test Road; Postal Code = 110001; City = New Delhi; Country / Region = India. Vendor B: Supplier = QA Supplier B; Street / House Number = 45 Sample Street; Postal Code = 400001; City = Mumbai; Country / Region = India.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Search for "QA_Platform" in "Vendor Name" 5. Select QA test Vendor A from the search results 6. Search for "QA_Platform" again in "Vendor Name" 7. Select QA test Vendor B from the search results 8. Check "Supplier", "Street / House Number", "Postal Code", "City" and "Country / Region"
- **Expected.** Vendor Name shows Vendor B. Supplier shows QA Supplier B, Street / House Number shows 45 Sample Street, Postal Code shows 400001, City shows Mumbai and Country / Region shows India. No field retains Vendor A's supplier or address details.
- **Oracle.** Vendor Name shows Vendor B. Supplier shows QA Supplier B, Street / House Number shows 45 Sample Street, Postal Code shows 400001, City shows Mumbai and Country / Region shows India. No field retains Vendor A's supplier or address details.
- **Trace.** High · Positive · draft · `GEN-JRN-153` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region are autom”

### GEN-JRN-154 — A vendor with missing address details does not inherit another vendor's address

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** QA test Vendor A has a complete saved address. QA test Vendor B has a saved supplier name but no Street / House Number, Postal Code or City. Both names start with QA_Platform and are available in the Vendor Name search.
- **Test data.** Vendor A: Supplier = QA Supplier A; Street / House Number = 12 Test Road; Postal Code = 110001; City = New Delhi; Country / Region = India. Vendor B: Supplier = QA Supplier B; Street / House Number = blank; Postal Code = blank; City = blank; Country / Region = India.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Search for "QA_Platform" in "Vendor Name" 5. Select QA test Vendor A from the search results 6. Search for "QA_Platform" again in "Vendor Name" 7. Select QA test Vendor B from the search results 8. Check "Supplier", "Street / House Number", "Postal Code", "City" and "Country / Region"
- **Expected.** Record what happens when Vendor B has incomplete address details, including any message shown verbatim. If Vendor B is accepted, Supplier shows QA Supplier B and Country / Region shows India; the missing fields do not show 12 Test Road, 110001 or New Delhi from Vendor A.
- **Oracle.** Record what happens when Vendor B has incomplete address details, including any message shown verbatim. If Vendor B is accepted, Supplier shows QA Supplier B and Country / Region shows India; the missing fields do not show 12 Test Road, 110001 or New Delhi from Vendor A.
- **Trace.** High · Edge · draft · `GEN-JRN-154` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region are autom”

### GEN-JRN-155 — Postal codes keep leading zeroes and address text keeps its punctuation

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** QA test Vendor A has the exact supplier and address details below saved in its vendor record. Its name starts with QA_Platform and it is available in the Vendor Name search.
- **Test data.** Supplier = QA Supplier A; Street / House Number = 12/3, Test Road – Block B; Postal Code = 00123; City = Test City; Country / Region = India.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Search for "QA_Platform" in "Vendor Name" 5. Select QA test Vendor A from the search results 6. Check "Postal Code" 7. Check "Street / House Number"
- **Expected.** Postal Code displays 00123, not 123. Street / House Number displays 12/3, Test Road – Block B without losing the slash, comma, dash or final Block B.
- **Oracle.** Postal Code displays 00123, not 123. Street / House Number displays 12/3, Test Road – Block B without losing the slash, comma, dash or final Block B.
- **Trace.** High · Edge · draft · `GEN-JRN-155` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region are autom”

### GEN-JRN-156 — The last vendor selected supplies all five fields

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** QA test Vendor A and Vendor B have different saved supplier and address details. Both names start with QA_Platform and are available in the Vendor Name search.
- **Test data.** Vendor A: Supplier = QA Supplier A; Street / House Number = 12 Test Road; Postal Code = 110001; City = New Delhi; Country / Region = India. Vendor B: Supplier = QA Supplier B; Street / House Number = 45 Sample Street; Postal Code = 400001; City = Mumbai; Country / Region = India. Selection order: A, B, A.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Search for "QA_Platform" in "Vendor Name" 5. Select QA test Vendor A from the search results 6. Immediately search for "QA_Platform" again in "Vendor Name" 7. Select QA test Vendor B from the search results 8. Immediately search for "QA_Platform" again in "Vendor Name" 9. Select QA test Vendor A from the search results 10. Wait until the supplier and address fields stop updating 11. Check "Supplier", "Street / House Number", "Postal Code", "City" and "Country / Region"
- **Expected.** Vendor Name shows Vendor A. The final values are QA Supplier A, 12 Test Road, 110001, New Delhi and India. No delayed update replaces any field with Vendor B's details, and the form does not show a mixture of the two vendors' details.
- **Oracle.** Vendor Name shows Vendor A. The final values are QA Supplier A, 12 Test Road, 110001, New Delhi and India. No delayed update replaces any field with Vendor B's details, and the form does not show a mixture of the two vendors' details.
- **Trace.** High · Edge · draft · `GEN-JRN-156` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region are autom”

### GEN-JRN-157 — An unmatched search does not become a selected vendor

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-10 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** QA test Vendor A has a complete saved supplier and address. Its name starts with QA_Platform. No vendor matches the search text QA_Platform_NO_MATCH_987654.
- **Test data.** Search text = QA_Platform_NO_MATCH_987654. Vendor A: Supplier = QA Supplier A; Street / House Number = 12 Test Road; Postal Code = 110001; City = New Delhi; Country / Region = India.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Search for "QA_Platform" in "Vendor Name" 5. Select QA test Vendor A from the search results 6. Enter "QA_Platform_NO_MATCH_987654" in the "Vendor Name" search 7. Check the search results 8. Click the "Supplier" field to leave the search 9. Check "Vendor Name" and the supplier and address fields
- **Expected.** The search offers no matching vendor to select. Record the empty-search message verbatim and whether leaving the search retains Vendor A or clears the selection. QA_Platform_NO_MATCH_987654 must not appear as a selected vendor associated with Vendor A's supplier and address.
- **Oracle.** The search offers no matching vendor to select. Record the empty-search message verbatim and whether leaving the search retains Vendor A or clears the selection. QA_Platform_NO_MATCH_987654 must not appear as a selected vendor associated with Vendor A's supplier and address.
- **Trace.** Medium · Edge · draft · `GEN-JRN-157` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region are autom”

### GEN-SCR-467 — Submit PO checks required fields before submission

- **Why it matters.** The screen marks required fields, including a disabled date field. Submission must not silently bypass missing required information. Written from the flexi_record-id-ZFFETnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhn7fae/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-ZFFETnBO — negative
- **Who.** Buyer · Buyer portal
- **Setup.** The displayed purchase order draft has an empty required Select field. Select Date is disabled. No vendor changes are needed.
- **Test data.** Leave the required Select field empty.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open /flexi_record/Z1pYWmM%3D/ZFFETnBO 3. Locate the required "Select" field and check its required marker 4. Locate "Select Date" and check that it is marked required but cannot be edited 5. Click "Submit PO"
- **Expected.** The required markers are visible, and "Select Date" cannot be edited. The purchase order is not submitted with the required "Select" field empty. Record what happens, including the exact validation message and which missing fields are highlighted. Record whether the disabled required date affects submission; its handling is not specified.
- **Oracle.** What the tester sees on the flexi_record-id-ZFFETnBO screen.
- **Trace.** High · Negative · draft · `GEN-SCR-467` · layer ui · coverage full · typed: “screen flexi_record-id-ZFFETnBO (/flexi_record/Z1pYWmM%3D/ZFFETnBO)”

### GEN-SCR-468 — Disabled line-item controls cannot be used in the current draft

- **Why it matters.** Bulk editing and both pagination controls are disabled now. Add Line Item is enabled and provides a way to investigate whether adding an item changes that state. Written from the flexi_record-id-ZFFETnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhn7fae/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-ZFFETnBO — state
- **Who.** Buyer · Buyer portal
- **Setup.** The displayed draft is in its current line-item state, with Bulk Edit, Previous page and Next page disabled.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open /flexi_record/Z1pYWmM%3D/ZFFETnBO 3. Move the mouse over "Bulk Edit" 4. Attempt to click "Bulk Edit" 5. Attempt to click "Previous page" 6. Attempt to click "Next page" 7. Click "Add Line Item" 8. Inspect the resulting screen and the state of "Bulk Edit"
- **Expected.** "Bulk Edit", "Previous page" and "Next page" are visibly disabled. Clicking them opens no editor and does not change pages. Record any tooltip exactly. Record what "Add Line Item" opens or adds, and whether "Bulk Edit" becomes enabled. The enabling conditions and pagination thresholds are not specified, so record what happens rather than assume them.
- **Oracle.** What the tester sees on the flexi_record-id-ZFFETnBO screen.
- **Trace.** Medium · Edge · draft · `GEN-SCR-468` · layer ui · coverage full · typed: “screen flexi_record-id-ZFFETnBO (/flexi_record/Z1pYWmM%3D/ZFFETnBO)”

### GEN-SCR-469 — Add Document opens the document-adding interface

- **Why it matters.** The enabled Add Document button is an important entry point whose destination needs to be checked. Written from the flexi_record-id-ZFFETnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhn7fae/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-ZFFETnBO — button
- **Who.** Buyer · Buyer portal
- **Setup.** The displayed purchase order draft is open. No document is uploaded during this case.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open /flexi_record/Z1pYWmM%3D/ZFFETnBO 3. Click the "Documents Required" tab 4. Click "Add Document"
- **Expected.** Record what happens after clicking "Add Document": whether a dialog, panel, file chooser or inline entry appears, its visible heading, and any required markers. Do not add a document. The exact interface and document requirements are not specified.
- **Oracle.** What the tester sees on the flexi_record-id-ZFFETnBO screen.
- **Trace.** Medium · Positive · draft · `GEN-SCR-469` · layer ui · coverage full · typed: “screen flexi_record-id-ZFFETnBO (/flexi_record/Z1pYWmM%3D/ZFFETnBO)”

### GEN-SCR-470 — Discard draft is checked only up to its confirmation step

- **Why it matters.** Discard draft is destructive, so testing must stop at the confirmation step without completing deletion. Written from the flexi_record-id-ZFFETnBO screen; grounded in what the screen shows; screenshot procol-ui-tests/evidence/plan-mxhn7fae/01-do_on_screen.png. **Draft, needs review** — written by the assistant on 2026-12-10 from what a screen shows and the rules in Procol's code; the automation built for it covers all of it.
- **Module / scenario.** Screen — flexi_record-id-ZFFETnBO — button
- **Who.** Buyer · Buyer portal
- **Setup.** A disposable QA purchase order draft is open. The tester must not confirm discarding it.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. Open /flexi_record/Z1pYWmM%3D/ZFFETnBO 3. Click "Discard draft" once 4. Record the resulting screen without taking any further action
- **Expected.** Check whether a confirmation appears before the draft is discarded. Record its exact message and visible choices. Do not select a choice that completes discarding. If the draft is discarded immediately, record that outcome as a missing confirmation safeguard and stop.
- **Oracle.** What the tester sees on the flexi_record-id-ZFFETnBO screen.
- **Trace.** High · Edge · draft · `GEN-SCR-470` · layer ui · coverage full · typed: “screen flexi_record-id-ZFFETnBO (/flexi_record/Z1pYWmM%3D/ZFFETnBO)”

