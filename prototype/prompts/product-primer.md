# Product primer — what is always true about each part of Procol

Read by `src/rag/productRag.ts` (`primerFor`): the sections of the modules a requirement touches go into every
prompt that reads, asks or writes. One section per module of `knowledge/product-questions.md` (same codes).
Only what was read from the product's code or seen on its screens is written here, in the screens' own words.
What the team confirms on the page "Product questions" is added to the prompts on its own and wins over this file.
Edit the words freely; a change shows on the next step without a restart.

## SGN · Signing in and people
- A buyer signs in on the buyer portal with a phone number and a one-time code. A vendor signs in on the vendor portal, which is a separate site; a buyer's sign-in does not open it.
- A new user must accept "Terms of Use" once before any screen opens.
- One person can belong to more than one company and switches between them.
- A buyer user has a role (Super Admin, Admin, Member, Viewer) and sits in one or more teams. Always test a rule with the person who may do it AND with a person who may not.

## ADM · Company settings, teams and rights
- Almost every feature is switched on per company. With the switch off the button or menu item is not shown at all — a case must say in "Configs Needed" which way the switch is.
- Some switches sit on the template of the event, not on the company (which auction types are allowed, whether a buyer may bid for a vendor, the default terms).
- Hiding vendor names ("vendor masking") is chosen per round and only works when the company allows it; while names are hidden "Order Activity" is hidden too.
- Every action that changes money or sends something to vendors writes a line in "Order Activity".

## MDM · Products, units and delivery locations
- A line item is a product (with its variant), a "Quantity Requested", a unit and a "Delivery location".
- The product is picked from a search box that finds products of the company's own list.
- One event can hold lines for several delivery locations; the automatic title then says "N locations".

## VND · Vendors
- Vendors are companies with one or more users. An event invites vendor companies; the invite reaches their users by email.
- A vendor can be invited by name from the vendor list or by typing an email that is not in the list yet.
- On some companies Procol suggests vendors for a product from past purchases ("Invite Vendor" then adds every suggested vendor).
- A vendor never sees another vendor's name, price or presence in the event.
- Vendors can be added one by one or with an Excel upload.

## VOB · Vendor onboarding and re-validation
- The buyer starts with "Start Onboarding" on a prospect; the vendor fills the onboarding form on the vendor portal (it can be saved and finished later); the buyer reviews it and clicks "Send For Approval"; approvers approve or reject; only an approved form updates the vendor's details.
- The form comes from an onboarding template; its rules can show, hide or require a field depending on another field's value.
- The last button of the approval box is "Continue" and it SENDS the request — there is no take-back.
- Re-validation asks an existing vendor to confirm their details again; it is on only for some companies.

## INT · Intake requests
- An intake request is a person's ask for material, a service or an asset, filled on a form that differs per company (intake templates).
- An approved intake leads to a Purchase Requisition; the PR should carry the values the requester typed.

## PRQ · Purchase requests (PR)
- Screen name: "Purchase Requisitions". A PR has lines (product, "Quantity Requested", delivery location). PRs are typed in, come from an intake, or are pushed from the ERP.
- The buyer ticks lines and clicks "Purchase Items" to start an event from them. The event's product, quantity and location are then locked to the PR.
- Refused with a message: lines of a short-closed PR, a rejected or sent-back line, several BOQ lines together, a BOQ line mixed with a material or service line; services with materials only where the company allows it.
- A PR line has an assignee (the buyer who must act); it can be re-assigned.
- An event made from a PR cannot be recreated with "Recreate Order".

## EVC · Creating an event
- From the Events list, "Create Event". A company without the project feature opens the single-round screen directly (one RFQ or one auction; only "Publish Event", no draft). A company with it builds a project with rounds (technical, RFQ, auction) and can "Save as draft".
- A project holds at most two rounds. An RFQ round and an auction round cannot both be added when creating — an RFQ becomes an auction later through "Convert to Auction".
- Order on the screen: pick the template FIRST (line items cannot be added before), then line items, "Invite Vendor", the schedule ("Save Schedule" must be clicked or the times are not kept), "Terms & Conditions", then "Publish Event".
- The title fills itself from the product and the delivery location on single-round events while the buyer has not typed one; a typed title is never replaced.
- "Recreate Order" copies an RFQ or auction into a new event (not a technical round, not a PR-made event, not an old version).
- States: draft, upcoming, live, evaluation (bidding ended), awarding, awarded, withdrawn. An action that does not fit the state is hidden or greyed; a greyed action must show a tooltip saying why.

## TPL · Templates
- Each company has its own templates. The template decides the columns of the price sheet (which the buyer fills, which the vendor fills, which are required, formulas), the default terms, which auction types are allowed and whether a buyer may bid for a vendor.
- A round with no template cannot be published.
- The PO form has its own template; extra fields on it can decide who must approve.
- Test a template change on a copy named for testing, never on a client's live template.
- On an RFQ/Auction template, Update saves the page at once — columns, Column Settings, Template Category, Terms & Conditions, Ranking Criteria; leaving without Update loses them. Share is different: on a saved template it saves at Done, and only as Viewer.
- Default columns are limited: no Key Attribute, no Mandatory Field, locked Creator / Participant tag; deleting "Quantity Available" makes Update fail ("Invalid Formula for Total Amount").
- Template settings (Allow tie bid, Lock quote after submission, Increase auction time …) live in Configurations → Template configurations and save on the click, not with Update.
- Each change saved shows in the template's History ("Template history") as one entry: who, when, and rows "old → new" in the screen's words; RFP and intake templates show History only after Edit.
- "Restore to this version" is only for a super admin or Procol staff; it brings back columns, Terms & Conditions and Ranking Criteria, not template settings.

## LIN · Line items and the price sheet
- Line items are added from "Manage Line Items" after a template is chosen, or with "Upload Sheet". BOQ items come only by upload.
- The buyer may set a price cap per line (a vendor's price must not be above it) and a minimum quantity.
- The vendor fills the vendor's columns for each line; totals come from the template's formulas.

## INV · Inviting vendors
- "Invite Vendor" on the Participants section; vendors can also be invited after publish.
- A vendor can decline to take part.
- Two competing bids need two invited vendors.

## SCH · Schedule and publish
- An event can start now or later (not in the past, at most three months ahead). Ready-made durations: 30 minutes, 1 hour, 4 hours, 24 hours.
- In a project the technical round must not run past the end of the RFQ round.
- "Reschedule" is only for an event that has not started. "Publish Event" is refused with a message when something required is missing.
- Vendors are told by email when the event is published; emails go out a little after the action.

## VPT · Vendor portal and bidding
- The vendor opens the event from the vendor portal, accepts the terms when asked, fills the price sheet and submits. While bidding is open the vendor can "Revise"; a vendor can "Revoke" a bid and that is final.
- No bid is taken before the start or after the end.
- A vendor sees only their own bid (and, in auctions, what the auction type shows: rank, best price or a colour).
- While a counter offer waits for the vendor, the vendor cannot revise the bid.

## RFP · Technical round (RFP)
- Vendors answer the buyer's questions and upload documents; evaluators score them. The "Vendor Assessment" section must be filled or publish is refused.
- The technical round comes before the price round of the same project.

## AUC · Auctions
- Reverse auction = the buyer buys, prices go down. Forward auction = the buyer sells, prices go up.
- Types: Rank, Price, Rank and Price, Traffic Light, Knockout, Dutch, Book Building. "Japanese" means Knockout.
- A new bid must improve on the vendor's own last bid by at least the tick size; the price cap applies.
- Whether two vendors may hold the same price (tie bid) is a switch; how tied vendors are ranked is a rule worth asking about.
- An RFQ becomes an auction with "Convert to Auction" (published RFQ, vendor names not hidden).
- Dutch and Knockout run in timed rounds; the first vendor to accept a Dutch price wins.

## ACT · After publish: the event's settings menu
- Settings (gear) menu: "Extend" (not on a draft), "Reschedule" (before start only), "Withdraw" (called "Cancel Event" on a draft; needs a reason; refused once an award proposal is sent; on some companies refused while live), "Recreate Order", "Convert to Auction", "Bulk Counter Offer", "Rejected Bids", "Order Activity".
- Amending a published event makes a new version (the number gets ".1"); the old version is kept and marked as not the latest.
- "Reject Bid" works only after bidding has ended; the buyer may tick "Allow seller to bid again". A bid already chosen in an award proposal cannot be rejected.

## SUR · Buyer bids for a vendor (surrogate bid)
- On Participants the buyer clicks "Add Bid" for a vendor and fills the price sheet for them — only where the template allows it.
- One such bid per vendor: after it, "Add Bid" is gone for that vendor.
- After bidding has ended it is refused, except on companies that allow it.
- No counter offer can be sent on a bid the buyer entered.

## CTR · Counter offers
- From "Responses" the buyer sends a counter offer to a vendor (a new price for lines), while bidding is open or after it has ended. "Bulk Counter Offer" sends to several vendors and needs more than one bid.
- The vendor accepts, rejects or answers with a new price in the vendor portal. Until then the vendor cannot revise, and the buyer can "Revoke Counter Offer".
- A counter offer is never possible on a bid the buyer entered for the vendor.

## TNC · Terms & Conditions
- Default terms come from the template; the buyer can change them for the event before publish.
- When terms are mandatory the vendor must accept every clause and attach every asked file before bidding.

## QCS · Responses and Master QCS
- "Responses" lists each vendor's bid. "Master QCS" compares all bids line by line with ranks; L1 is the best price. It can be downloaded; each company can have its own report layout.
- Savings = reference price minus final price (per unit × quantity).
- Comparing and awarding need an event that HAS bids — a case must say which event and in which state.

## AWD · Awarding
- "Start Awarding" opens the award proposal ("Create Proposal"): the buyer gives each line's quantity to one or more vendors and submits.
- If an approval workflow matches, the proposal waits for the approvers; a rejected proposal can be made again.
- If a vendor's price changes after the proposal was made, the buyer must award again.
- Split awards and awards for less than the full quantity depend on company switches.

## APR · Approvals
- Approval workflows are set per team (and some for the whole company). A workflow has conditions (amount, unit, category, form fields) and steps with approvers; steps can run one after another or together.
- The approver opens "Approvals", ticks the row, clicks "Add Response", types "Approval Remarks" (required) and chooses Approve or Reject.
- Things that can need approval: a PR, publishing, a bid entered for a vendor, the award, in-principle approval before the award, the PO, vendor onboarding.
- On some companies an approver can answer from the email itself.
- Never change a client's live workflow for a test; make one named for testing and remove it afterwards.

## POR · Purchase orders
- After an approved award the buyer fills the PO form (from the PO template) and submits; if a workflow matches, the PO waits for approval. One PO per awarded vendor.
- Screen name: "Purchase Orders". The PO shows the awarded lines, quantities and prices; check them against the award.
- On companies linked to an ERP the PO is sent there.

## POA · Changing a purchase order (PO amendment)
- "Amend" on a PO (where the company has it) lets the buyer add products: a new version of the event opens, old lines are carried and locked, new lines are open for prices.
- If the same vendor wins, the original PO is changed; if another vendor wins, a new PO is made.
- One amendment at a time; a new one cannot start while one is running.

## CON · Contracts
- A contract records the agreed prices and terms with a vendor for a period (start and end date). The product workbook lists: a contract list, expiry notices, amendment, tracking how much of it is used, renewal.

## RCV · Delivery: ASN, GRN and quality check
- ASN = the vendor's notice that goods are shipped, made against a PO on the vendor portal. GRN = the buyer's record that goods were received, against a PO or an ASN; a PO can have several. Quality check can pass, fail or accept part.
- The product workbook lists limits on receiving more than the PO quantity, returns to the vendor, and GRN reversal — which of these a company uses must be asked.

## INC · Invoices, credit and debit notes, disputes
- A vendor submits an invoice against a PO; Procol matches it with the PO and the GRN (2-way, 3-way or 4-way, per company). Mismatches can open a dispute; credit and debit notes correct amounts.

## BUD · Budget
- Budgets are created, used up by purchases and tracked against actual spend; alerts come at set levels. Whether a purchase over budget is blocked or only warned must be asked.

## MAI · Emails and notifications
- Vendors get emails for: invite, changes, time extended, withdrawal, counter offer, award. Buyers and approvers get emails for bids and approvals.
- Emails are written when they are SENT, a little after the action — a value changed in between shows the new value.
- For a company with several entities the email can carry the entity of the first line item's delivery location instead of the company name (a company switch).
- On UAT, mail to test vendors (…@example.com) goes nowhere; never trigger mail to a real vendor.

## RPT · Reports and downloads
- Master QCS and the reports can be downloaded (Excel; some as PDF). A company can have its own report layout.

## ERP · ERP and SAP
- Some companies are linked to an ERP (SAP): PRs come in, POs and awards go out. Not every company has it — a case must say when it needs it.

## TST · How the team tests
- Testing is on UAT, on the company the tester names. Test events carry "QA_Platform" in the title and invite only test vendors.
- No company setting, template, workflow, team or user is changed without a yes for that one change, and it is put back afterwards.
- One case checks one thing, in the words on the screen, with the steps one action a line. Negative cases first.
- A refusal with no message, a greyed action with no tooltip, and a wrong number are bugs.
