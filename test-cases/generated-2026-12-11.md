# Generated test cases — drafts (2026-12-11)

Every case below was written by the spine.ai assistant when someone typed a test case that no existing case covered.
They are DRAFTS: nothing here is in the catalog until a person reviews it and moves it into a catalog file
(the importer does not read `generated-*.md`, and `GEN-` ids are not parsed).

## 1. Drafts from the assistant

### GEN-JRN-158 — Changing the vendor removes the previous vendor’s supplier and address details

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-11 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A and Vendor B are QA test vendors whose names start with QA_Platform. Both are available in Purchase Orders and have different supplier and address details in their vendor records.
- **Test data.** Vendor A master data: Supplier = QA Supplier A; Street / House Number = 12 Lake Road; Postal Code = 400001; City = Mumbai; Country / Region = India. Vendor B master data: Supplier = QA Supplier B; Street / House Number = 48 Park Road; Postal Code = 600001; City = Chennai; Country / Region = India.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its exact QA_Platform name from the test fixture 6. Select Vendor A from the search results 7. Click "Vendor Name" 8. Search for Vendor B using its exact QA_Platform name from the test fixture 9. Select Vendor B from the search results
- **Expected.** "Vendor Name" shows Vendor B. "Supplier" shows QA Supplier B, "Street / House Number" shows 48 Park Road, "Postal Code" shows 600001, "City" shows Chennai and "Country / Region" shows India. None of Vendor A’s supplier or address values remain.
- **Oracle.** "Vendor Name" shows Vendor B. "Supplier" shows QA Supplier B, "Street / House Number" shows 48 Park Road, "Postal Code" shows 600001, "City" shows Chennai and "Country / Region" shows India. None of Vendor A’s supplier or address values remain.
- **Trace.** High · Positive · draft · `GEN-JRN-158` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region automatic”

### GEN-JRN-159 — A vendor with missing address details does not inherit the previous vendor’s address

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-11 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A and Vendor B are QA test vendors whose names start with QA_Platform. Vendor A has a complete address. Vendor B has a supplier value but no street, postal code, city or country in its vendor record.
- **Test data.** Vendor A master data: Supplier = QA Supplier A; Street / House Number = 12 Lake Road; Postal Code = 400001; City = Mumbai; Country / Region = India. Vendor B master data: Supplier = QA Supplier B; Street / House Number, Postal Code, City and Country / Region = empty.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its exact QA_Platform name from the test fixture 6. Select Vendor A from the search results 7. Click "Vendor Name" 8. Search for Vendor B using its exact QA_Platform name from the test fixture 9. Select Vendor B from the search results
- **Expected.** No address field displays Vendor A’s address as Vendor B’s address. Record what happens when Vendor B has missing address details: whether the fields become blank, selection is refused or a message appears. If a message appears, record its exact text in quotes.
- **Oracle.** No address field displays Vendor A’s address as Vendor B’s address. Record what happens when Vendor B has missing address details: whether the fields become blank, selection is refused or a message appears. If a message appears, record its exact text in quotes.
- **Trace.** High · Edge · draft · `GEN-JRN-159` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region automatic”

### GEN-JRN-160 — A postal code keeps its leading zero after vendor selection

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-11 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A is a QA test vendor whose name starts with QA_Platform. Its saved vendor address has a postal code beginning with zero.
- **Test data.** Vendor A master data: Supplier = QA Supplier A; Street / House Number = 8 Cambridge Road; Postal Code = 02139; City = Cambridge; Country / Region = United States.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its exact QA_Platform name from the test fixture 6. Select Vendor A from the search results 7. Click "City"
- **Expected.** "Postal Code" shows 02139, not 2139, both immediately after selection and after clicking "City". "Country / Region" shows United States.
- **Oracle.** "Postal Code" shows 02139, not 2139, both immediately after selection and after clicking "City". "Country / Region" shows United States.
- **Trace.** High · Edge · draft · `GEN-JRN-160` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region automatic”

### GEN-JRN-161 — An alphanumeric postal code keeps its letters and internal space

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-11 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A is a QA test vendor whose name starts with QA_Platform. Its saved vendor address has an alphanumeric postal code.
- **Test data.** Vendor A master data: Supplier = QA Supplier A; Street / House Number = 25 King Street; Postal Code = SW1A 1AA; City = London; Country / Region = United Kingdom.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its exact QA_Platform name from the test fixture 6. Select Vendor A from the search results 7. Click "City"
- **Expected.** "Postal Code" shows SW1A 1AA with both letters and the internal space intact. It is not blank or reduced to digits. "Country / Region" shows United Kingdom.
- **Oracle.** "Postal Code" shows SW1A 1AA with both letters and the internal space intact. It is not blank or reduced to digits. "Country / Region" shows United Kingdom.
- **Trace.** Medium · Edge · draft · `GEN-JRN-161` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region automatic”

### GEN-JRN-162 — Supplier and address text preserves punctuation and accented characters

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-11 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A is a QA test vendor whose name starts with QA_Platform. Its saved supplier and address values contain punctuation and accented characters.
- **Test data.** Vendor A master data: Supplier = QA Supplier A & Co.; Street / House Number = 12/3, Rue de l’Église; Postal Code = 75005; City = Paris; Country / Region = France.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its exact QA_Platform name from the test fixture 6. Select Vendor A from the search results
- **Expected.** "Supplier" shows QA Supplier A & Co. and "Street / House Number" shows 12/3, Rue de l’Église. The ampersand, slash, comma, apostrophe and accented É remain readable; no replacement characters or encoded text appear.
- **Oracle.** "Supplier" shows QA Supplier A & Co. and "Street / House Number" shows 12/3, Rue de l’Église. The ampersand, slash, comma, apostrophe and accented É remain readable; no replacement characters or encoded text appear.
- **Trace.** Medium · Edge · draft · `GEN-JRN-162` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region automatic”

### GEN-JRN-163 — An unmatched vendor search does not replace the selected vendor’s details

- **Why it matters.** A senior tester's addition to the journey "Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, ". **Draft, needs review** — written by the assistant on 2026-12-11 from a request typed in the chat box; no automation could be built for it yet — no step of this journey's plan checks it yet.
- **Module / scenario.** Journey — Open Purchase Orders, click New, and select 360 DEGREE MEDIA — A senior tester's addition
- **Who.** Buyer · Buyer portal
- **Setup.** Vendor A is a QA test vendor whose name starts with QA_Platform and has complete supplier and address details. No vendor matches the search text QA_Platform_NO_MATCH_73921.
- **Test data.** Vendor A master data: Supplier = QA Supplier A; Street / House Number = 12 Lake Road; Postal Code = 400001; City = Mumbai; Country / Region = India. Unmatched search text = QA_Platform_NO_MATCH_73921.
- **Steps.** 1. Log in to Procol (buyer side) with the buyer user 2. From the left menu click "Purchase Orders" 3. Click "New" 4. Click "Vendor Name" 5. Search for Vendor A using its exact QA_Platform name from the test fixture 6. Select Vendor A from the search results 7. Click "Vendor Name" 8. Type "QA_Platform_NO_MATCH_73921" in the vendor search 9. Click outside the vendor search
- **Expected.** The unmatched text does not become a selected vendor. Record what happens to the existing selection when the search is dismissed: whether Vendor A remains selected or the selection is cleared. If Vendor A remains selected, its supplier and all four address values remain unchanged. Record any empty-results message exactly as displayed.
- **Oracle.** The unmatched text does not become a selected vendor. Record what happens to the existing selection when the search is dismissed: whether Vendor A remains selected or the selection is cleared. If Vendor A remains selected, its supplier and all four address values remain unchanged. Record any empty-results message exactly as displayed.
- **Trace.** Medium · Edge · draft · `GEN-JRN-163` · layer ui · coverage none · typed: “journey: Open Purchase Orders, click New, and select 360 DEGREE MEDIA SOLUTIONS PRIVATE LIMITED in Vendor Name. Verify Supplier, Street / House Number, Postal Code, City and Country / Region automatic”

