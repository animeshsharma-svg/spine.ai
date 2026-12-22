# Vendors

**QA vendors only, everywhere.** Names `QA_Platform …` / `QA SER …`, contacts `qa_…@example.com`; our events carry
the QA tag. After every publish read the audience — a real vendor on it stops everything (tell Animesh, never withdraw
it yourself). **GMMCO never gets a QA vendor.** A company with no QA vendor: the tester's yes to create one, or Blocked.

### A QA vendor on the company
When a case needs it    "Vendor A / Vendor B", "QA_Platform Vendor 1", any case that invites, bids or awards
Read first              `qaVendorsFor(companyId)` / `listQaVendors`; the company's row in `companies.md`
Where it lives          `buyer_seller_company_mappings` + the spine DB (`qa_vendors`) + `qa-workspaces.json`
How to do it            create one: buyer `POST /invitations/send_invite` with `skip_vendor_onboarding:true` → the vendor's email code (`verify_otp` creates the user; the company's code rule) → `POST /v1/vendor_signup {email, name, firm_name, city_id, address, terms_and_policy_accepted}`; an existing user accepts at once; record it
Needs a yes?            none on PROCOL DEMO / Demo Account 2 (QA vendor workspaces); any other company → the tester's yes; GMMCO → never
Put back                vendors stay (reused)
Traps                   each PROCOL DEMO QA vendor has TWO companies — the invited one and a "Home" one; award needs the BIDDING (invited) company uuid, the Home one → 826
Code                    `src/checks/matrixVendors.ts` (`ensureQaVendors`, `qaVendorsFor`, `approvedQaWorkspaces`, `readVendorState`); `serial-vendors.ts` (on demo since 8 Dec)

### A QA vendor that can sign in
When a case needs it    any vendor-portal step, a QA vendor's own bid
Read first              `readVendorState` (has a login); the buyer whose code it signs in with
Where it lives          the vendor's user + the code rule (→ `sign-in.md`)
How to do it            as above; the vendor portal sign-in recipe in `sign-in.md`
Needs a yes?            none for a QA vendor
Put back                —
Traps                   a vendor-app token gets 401 on `/orders` and that kills the vendor session
Code                    `src/checks/actors.ts` (`vendorSessionFor`); `matrixVendors.vendorClient`

### A vendor code on the QA vendor
When a case needs it    Flexi / direct POs ("Vendor Name fills only from Vendor Code"), ERP POs ("vendor.code is required")
Read first              `buyer_seller_company_mappings` vendor code for the QA vendor (SELECT)
Where it lives          `buyer_seller_company_mappings` (per buyer company)
How to do it            set the code on the mapping through the app's vendor screen
Needs a yes?            ask before writing one on a client
Put back                clear it if the case needs "no code" later
Traps                   QA vendors have none by default; DLF's Demo2 has code 12345678 (the pinned test vendor)
Code                    none yet

### Invite exactly the named vendor
When a case needs it    a case that names a vendor ("invite QA_Platform Vendor 2"), or does not name one
Read first              the participants already on the event (the product adds its mapped vendors with the line items — DEMO adds Test007-001 with AAC Block)
Where it lives          the event's participants
How to do it            a case that names a vendor → search "Search vendors you want to add" and add exactly that one (chips removed; stop before publish if a non-QA participant remains); a case that does not → the run's QA vendors. Never "Invite Vendor — Invite N more…"
Needs a yes?            —
Put back                —
Traps                   "Invite Vendor" invites every suggested real vendor (Gulbrandsen RFX-447; 248 on DEMO, 23 Nov) — on a QA-only run spine refuses the press and the case is Blocked with that cause (lesson 55, 3 Dec); the API client renames titles to `spine-API-automation-<n>` — find events by uuid / ref, not title
Code                    `procol-ui-tests/src/pages/CreateEventPage.ts` (`inviteExactly`, `removeNonQaParticipants`); `procol-ui-tests/src/plan/runPlan.ts` (`INVITE_ALL`, publish-time removal, `auditPublishedAudience`)

### A QA vendor's own bid
When a case needs it    "Vendor 1 has submitted a bid of INR 100 for 6 pieces on Line 1", two bidders, a vendor revises
Read first              the event's bids (`bid_trade_products` per vendor per line — `setupReadBack.ts`)
Where it lives          the vendor's bid on the round
How to do it            by API in the vendor's session (the event journey's bid step: `bidPrices`, `linePrices`, `extraBidders`); two bidders with no prices named bid 100 / 90; revise needs the bid's own user and `is_allowed_to_revoke_bid`
Needs a yes?            none for QA vendors
Put back                —
Traps                   before 3 Dec every API-built bid was 139 per unit whatever the case said — the case's numbers now go into the build and are read back (lesson 56); a tie shows "Rank 2 and 2"; a vendor removed from the Technical stage can still bid (RCA finding)
Code                    `src/checks/eventJourney.ts` (`bidPrices`, `linePrices`, `extraBidders`); `src/ui/stateRecipe.ts`, `src/ui/setupReadBack.ts`; `_vbid.ts` / `_vbidc.ts` (on demo since 8 Dec)

### An on-behalf (surrogate) bid
When a case needs it    "surrogate bid", "Add Bid for the vendor", companies where Master QCS hides API bids (M3M)
Read first              the vendor is invited (and participated in the technical stage where there is one)
Where it lives          Participants tab → the vendor's Actions → Add Bid
How to do it            price cells → Surrogate Bid Reference → Submit Quote
Needs a yes?            none on our own event
Put back                —
Traps                   `is_buyer_not_allowed_to_add_surrogate_bid` (Template setting) can forbid it; a vendor that missed the technical stage cannot be bid for
Code                    surrogate steps (`procol-ui-tests/src/plan/qcsAudienceSteps.ts`, `runPlan.ts`)

### The vendor portal screens
When a case needs it    any vendor-side check
Read first              the round's ref (the portal lists events by round ref, not project title)
Where it lives          `vendor-app.ag-ri.in`, stage page `/tender/<eg uuid>/<stage uuid>`
How to do it            desktop width; quote sheet = react-data-grid; "Upload Bid Sheet" modal downloads an S3 file and takes a file on its `input[type=file]`; Submit needs the "Your evaluation … Gross Total" tick
Needs a yes?            —
Put back                —
Traps                   the portal saves only the NEW line items on an amendment; "Event Overview" shows the buyer's phone — never photograph it (open the stage tab)
Code                    `procol-ui-tests/src/pages/VendorPortalPage.ts`; `serial-vendor.ts` (on demo since 8 Dec), `_sbx-login.ts` (on no branch yet)

## Vendor onboarding prefill (learned on KFin UAT, 21 Dec 2026)
- Prefill mapping lives in the template field's source (`auto_fetch_hash`: `path` + ordered `fallback`); KFin's template 6697 on UAT is mapped (22 fields). Read it with `GET templates/<uuid>` and list fields with `auto_fetch_hash`.
- Bulk upload answers before rows run — judge by row status (`vendor_bulk_upload_jobs` by user + id above the baseline, or the error sheet), never by the 200.
- UAT mails land in the test mail catcher (mailhog-dev.procol.tech, API `/api/v1/search?query=<email>`, keeps ~500 mails).
- KFin's upload screen sends only the file, so uploaded vendors wait under Prospects; Start Onboarding (pick the template) makes one event per vendor. The draft is made when the vendor signs up (no user, no draft) and again on Extend Submission Time — which REBUILDS an existing draft and wipes the vendor's typing (bug VPF-B02).
- Read a vendor's prefilled draft as the portal does: `GET v1/trade/<event uuid>/quote_details/<template response uuid>` with the vendor's headers; values are in `draft_value`. Vendor form fields sit in wrappers `[id$="#<key_attribute>"]`; Upload opens "Upload Participant attachments" (set the file on its input, then Save).
- KFin traps: India + GST rows are refused on UAT since 18 Dec ("Tax Type not configured…", bug VPF-B01) → upload without the tax columns, GST in the "GST Number" column; no phone column and no phone on Invite Vendor (TEL_NUMBER always empty); Submit stays silent while PAN / bank checks fail (dummy values) → submit QA forms with Supplier Country = Outside India; the vendor's Reset deletes the draft; onboarding approval flow reaches real KFin people.
