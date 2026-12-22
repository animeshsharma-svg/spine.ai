# Product questions — what spine must know about Procol to test it correctly

Each line is one question a tester can answer with one tap. The answers are kept on this machine
(`data/learned/product-facts.json`) and become PRODUCT FACTS: spine reads them before it asks, plans or writes,
and they win over every other note. Read by `src/rag/productFacts.ts`; answered on the page "Product questions".

Line format:  `- type | question | options | => what spine thinks now`
  yn     Yes / No / Depends on the company / Not sure
  one    pick one of the options
  multi  tick every option that is true
  text   one word or a number
A question's key is its module code + its words, so lines can be added or moved freely; changing a question's
words makes it a new question.

## SGN · Signing in and people
match: sign in|login|log in|otp|password|sso|user|role|session|terms of use
- yn | Does a buyer sign in with a phone number and a code (OTP)? | => Yes
- multi | Which ways can a buyer sign in? | Phone and OTP; Email and OTP; Email and password; Company single sign-on (SSO)
- multi | Which ways can a vendor sign in? | Email and OTP; Phone and OTP; Email and password; The link in the invite email
- one | How many wrong codes lock the sign-in? | 3; 5; 10; It never locks
- one | How long does one code (OTP) work? | 1 minute; 5 minutes; 10 minutes; 30 minutes
- yn | Must a new user accept "Terms of Use" before using Procol? | => Yes
- yn | Can one person work for more than one company with one sign-in? | => Yes
- yn | Can one user be signed in on two devices at the same time?
- one | When is an idle user signed out? | Never; After 30 minutes; After 1 day; After a week or more
- yn | Can a user who was switched off still sign in? | => No
- multi | Which roles can a buyer user have? | Super Admin; Admin; Member; Viewer; Approver only
- yn | Can the same email be a buyer user and a vendor user?
- yn | Does a vendor need a password at all?
- yn | Can a buyer open the vendor portal with the buyer sign-in? | => No

## ADM · Company settings, teams and rights
match: setting|team|permission|rights|admin|super admin|member|viewer|access|configuration
- one | Who can change company settings? | Only Super Admin; Super Admin and Admin; Any user; Only Procol's support team
- yn | Does a team decide which events a Member can see?
- yn | Can a Member open an event made by another team?
- yn | Can an Admin open every event of the company?
- multi | What can a Viewer do? | Open events; Create events; Bid for a vendor; Award; Download reports; Approve
- yn | Can one user be in more than one team?
- yn | Does a changed setting also change events that are already live?
- one | When a user is removed, what happens to approvals waiting for them? | They stay stuck; They move to another person; They are skipped; An admin must pick someone
- one | Where are vendor names hidden (vendor masking)? | For the whole company; Per round of an event; Both must be on | => Both must be on
- yn | Is "Order Activity" hidden while vendor names are hidden? | => Yes
- yn | Does Procol keep a record of who changed what on an event? | => Yes
- yn | Can a client switch a feature on by themselves, without Procol's team?
- yn | Do two companies ever share vendors, products or events?
- yn | Can a user see anything of a company they do not belong to?

## MDM · Products, units and delivery locations
match: product|item master|unit|uom|location|plant|hub|cost center|category|variant|hsn|gst
- yn | Must a product exist in the product list before it can be put in an event?
- yn | Can two products have the same product code?
- yn | Can two products have the same name?
- yn | Does a product have variants (for example grade or size)? | => Yes
- yn | Can a product be deleted after it was used in an event?
- one | Who can add a product? | Only Super Admin; Admin and Super Admin; Any buyer user; It comes only from the ERP
- yn | Is the unit (kg, nos, MT) fixed on the product?
- yn | Can the buyer change the unit inside an event?
- yn | Must every line item have a delivery location?
- yn | Can one event have line items for different delivery locations? | => Yes
- yn | Does the product search find a product by its code as well as its name?
- yn | Is the GST rate taken from the product automatically?
- one | How many decimals can a quantity have? | 0; 2; 3; 4 or more
- yn | Can a quantity be zero?
- yn | Can products be added in bulk with an Excel upload?

## VND · Vendors
match: vendor|supplier|participant|seller|vendor list|block|blacklist|vendor code|gst number|pan
- yn | Can a vendor who is not in the vendor list be invited to an event? | => Yes
- yn | Can two vendors of one company have the same email?
- yn | Can two vendors of one company have the same GST number?
- yn | Can two vendors of one company have the same PAN?
- yn | Can a blocked vendor be invited to a new event?
- yn | Can a blocked vendor still bid in an event they were invited to earlier?
- yn | Can a blocked vendor still get a PO?
- yn | Does one vendor company have more than one user who can bid?
- yn | If two users of one vendor bid, is it one bid for the vendor?
- multi | What is needed to add a vendor by hand? | Company name; Email; Phone; GST number; PAN; Address; Category
- yn | Can vendors be added in bulk with an Excel upload? | => Yes
- yn | In a bulk upload, does one wrong row stop the whole file?
- yn | Does Procol suggest vendors for a product from past purchases? | => Depends on the company
- yn | Can a vendor see which other vendors are invited? | => No
- yn | Can a vendor be removed from the vendor list after they have bid?
- yn | Is a vendor's GST number checked against the government record?

## VOB · Vendor onboarding and re-validation
match: onboarding|onboard|prospect|vendor form|buyer form|revalidation|re-validation|vendor approval|kyc
- one | How does vendor onboarding start? | The buyer clicks "Start Onboarding"; The vendor signs up alone; Both ways
- yn | Does the vendor fill the onboarding form on the vendor portal? | => Yes
- yn | Can the vendor save the form and finish later? | => Yes
- yn | Can the buyer fill the form for the vendor?
- yn | Does a filled form go for approval before the vendor is active? | => Yes
- yn | Can an approver send the form back to the vendor for changes? | => No — the buyer's onboarding page has only Send For Approval and Reject (Amity sandbox, 11 Dec 2026)
- yn | After rejection, can the same vendor be onboarded again?
- yn | Can a vendor be invited to an event before onboarding is finished?
- yn | Can a vendor get a PO before onboarding is finished?
- yn | Do form rules (show, hide, make required) work on the vendor's side?
- multi | Which file types may a vendor upload? | PDF; Word; Excel; Images; Zip
- one | What is the largest file a vendor may upload? | 2 MB; 5 MB; 10 MB; 25 MB or more
- yn | Is a vendor asked to confirm their details again after some time (re-validation)? | => Depends on the company
- one | Who starts a re-validation? | It starts by itself on a date; A buyer starts it; Both
- yn | Can a vendor bid while their re-validation is pending?
- yn | Does an approved vendor form update the vendor's details in the vendor list? | => Yes

Format rules — answered by the Amity sandbox run of 10–11 Dec 2026 (RGX, #18769 / #1431 / #6460). See product/vendor-onboarding-format-rules.md.
- one | How do I make PAN's format depend on Country in onboarding? | => Template Studio → onboarding form → Logic → Add rule "Country is India" → Add effect "Set format (regex)" on PAN Details, pattern + message
- yn | Can a format rule be put on the buyer form in Template Studio? | => No — the buyer form has no Logic tab; only the API can add one
- yn | Can an event (RFI / RFQ) template carry a format rule? | => No — Logic is only on Vendor Onboarding Form templates
- yn | Can a super admin switch "Enable Conditional Regex In Vendor Onboarding" on the settings screen? | => No — it is hidden; the Procol team switches it
- yn | Does a rule added to the template reach a vendor already in onboarding? | => No — rules are copied into the vendor's form at Start Onboarding
- yn | Does the server check a field's own format (one with no condition)? | => No — only the vendor screen shows a hint
- yn | Does the vendor screen stop a new vendor's Submit when a format is wrong? | => No — only the server does (bug RGX-B01)
- yn | Are spaces before or after a value trimmed before the format check? | => On the screen yes, on the server no (bug RGX-B02)
- yn | Is a hidden field checked against its format rule? | => No
- yn | Is an empty field under an active format rule refused on Submit? | => Yes — "Please fill '<field>'" from the server
- yn | Is each box of a repeatable field checked on its own? | => Yes — empty extra boxes are skipped
- yn | Are buyer-form answers (Vendor Code) shown on the vendor's page after approval? | => No — kept on the server only (open question)

## INT · Intake requests
match: intake|request form|requester|indent
- one | Who can raise an intake request? | Any user of the company; Only users with a right; Also people outside Procol
- yn | Does an intake request need approval before it becomes a PR?
- one | How does an intake become a PR? | By itself after approval; A buyer clicks to create it; Both ways
- yn | Can one intake request create more than one PR?
- yn | Can an intake be changed after it is sent?
- yn | Can the requester cancel an intake after it is sent?
- yn | Does the requester see the status of the PR and the PO later?
- yn | Are the intake fields different for each company (templates)? | => Yes
- yn | Can an intake be raised with no product, only a description?
- yn | Can an intake be rejected with a reason?
- yn | Does the PR keep every value the requester typed in the intake?
- yn | Can an intake carry attachments into the PR?

## PRQ · Purchase requests (PR)
match: purchase request|purchase requisition|\bpr\b|purchase items|assign|assignee|short close|quantity requested
- multi | How does a PR get into Procol? | Typed in Procol; From an intake request; From the ERP (SAP); Excel upload
- yn | Does a PR need approval before an event can be made from it?
- yn | Can one event be made from lines of different PRs? | => Yes
- yn | Can one PR line be split across two events?
- yn | Can the event quantity be more than the "Quantity Requested" of the PR line?
- yn | Can the event quantity be less than the PR quantity?
- yn | After part of a PR line is bought, can the rest go into a new event?
- yn | Can material lines and service lines be bought in one event? | => Depends on the company
- yn | Can a PR line be used in two live events at the same time?
- yn | When the event is withdrawn, does the PR line become free again?
- one | Who can assign a PR to a buyer? | Only Super Admin and Admin; Any buyer; The PR comes already assigned
- yn | Does the new assignee get a notification?
- yn | Can a PR be closed before everything is bought ("short close")? | => Yes
- yn | Can a short-closed PR still be put in an event? | => No
- yn | Can a PR that came from the ERP be edited in Procol?
- yn | Is the product of an event line locked when it comes from a PR?
- yn | Can a rejected PR line be bought?
- multi | Which PR types are there? | Material; Service; Asset; BOQ

## EVC · Creating an event
match: create event|start new project|new project|event type|rfq|rfp|erfx|project|stage|round|draft|title
- multi | Which event types can a buyer create? | RFQ; RFP (technical); Reverse Auction; Forward Auction; Project with several rounds (eRFX); BOQ event
- yn | Is the project with several rounds (eRFX) on for every company? | => No
- one | How many rounds can one project have? | 1; 2; 3; More than 3 | => 2
- yn | Can one project have both an RFQ round and an auction round from the start? | => No
- yn | Can an event be saved as a draft on the single-round screen? | => No
- yn | Can an event be saved as a draft on the project (eRFX) screen? | => Yes
- yn | Is the event title filled in automatically from the product and location? | => Yes
- yn | Is a title the buyer typed ever replaced automatically? | => No
- one | How long can an event title be? | 50 letters; 100 letters; 255 letters; No limit
- yn | Can two events have the same title?
- yn | Must a template be picked before line items can be added? | => Yes
- yn | Can the buyer change the template after line items are added?
- yn | Can an event be made with no line item?
- multi | What must be filled before "Publish Event" works? | Title; Template; At least one line item; At least one vendor; Schedule; Terms & Conditions; Delivery location
- yn | Can a draft be deleted?
- yn | Can another user of the team edit my draft?
- yn | Can an old event be copied into a new one ("Recreate Order")? | => Yes
- yn | Can an event made from a PR be recreated? | => No
- one | Which currency can an event use? | Only rupees; One currency picked by the buyer; Each vendor picks their own
- yn | Is an "expired" event shown differently from a "closed" event?
- yn | Do clients use the automatic title in reports or POs, so a wrong one is a real bug?

## TPL · Templates
match: template|column|field|formula|custom field|mandatory field|template studio|buy template|audit trail|precision|key attribute|quote sheet|global sheet|ranking criteria
- one | Who makes and changes templates? | Only Procol's team; The client's admin; Both
- yn | Does each company have its own templates? | => Yes
- yn | Does the template decide which columns the vendor must fill? | => Yes
- yn | Can a template have a column only the buyer sees? | => Yes
- yn | Can a column be made required for the vendor? | => Yes
- yn | Can a column have a formula (for example price × quantity)? | => Yes
- yn | Does a template change also change events already published?
- yn | Does a template change also change drafts?
- yn | Can a template set the default Terms & Conditions? | => Yes
- yn | Can a template limit which auction types are allowed? | => Yes
- yn | Can a template stop the buyer from bidding for a vendor? | => Yes
- yn | Can a template in use be deleted?
- yn | Can a text column have a maximum length? | => Yes
- yn | Can a date column refuse past dates? | => Yes
- yn | Is the PO form made from its own template (PO template)? | => Yes
- yn | Is one PO template tied to one RFQ template?
- yn | Is a Share saved before Update is clicked? | => Yes
- one | Which access level can a template be shared with? | Viewer only; Viewer or Editor; Viewer, Editor or Commenter | => Viewer only
- yn | Are Terms & Conditions saved before Update is clicked? | => No
- yn | Is a change kept if you leave the template page without Update? | => No
- multi | Which column types are in Add Column? | Text; Creator Attachments; Participant Attachment; Date; Price; Amount; Number; Percentage; Dropdown; Formula; Image | => Text; Creator Attachments; Participant Attachment; Date; Price; Amount; Number; Percentage; Dropdown; Formula
- yn | Can a default column get a Key Attribute? | => No
- yn | Does renaming a saved column also change its Key Attribute? | => Yes
- yn | Can the default "Quantity Available" column be deleted and saved? | => No
- yn | Does the default Price column have Prefix and Suffix? | => No
- yn | Does a Price column added with Add Column have Prefix and Suffix? | => Yes
- yn | Can Creator Attachments be added twice on one sheet? | => No
- yn | Can "CBD Field" be On for two Global Sheet Amount columns? | => No
- yn | Does an option list made in a Dropdown column become a company list? | => Yes
- one | Where are template settings such as Allow tie bid changed? | On the template page; Configurations → Template configurations; Company settings | => Configurations → Template configurations
- yn | Do template settings need Update to be saved? | => No
- one | Where are vendor onboarding and PO forms made? | Templates page; Template Studio; Configurations | => Template Studio
- yn | Can a company login copy a template? | => No
- yn | Is a template with BOQ ticked offered when creating an RFQ? | => No
- yn | Does an RFP template show History without clicking Edit? | => No
- yn | Does History show changes made before the feature was released? | => No
- one | Who can restore a template? | Anyone who can edit it; Super admin or Procol staff only; Only the owner | => Super admin or Procol staff only
- yn | Are template settings restored with a template? | => No
- yn | Does a restore bring back Terms & Conditions? | => Yes
- one | Is Precision shown as 1.00 or as 2? | As 1.00 / 1.000; As 2 / 3 | => As 1.00 / 1.000
- yn | Can a History entry take more than a minute to appear after Update? | => Yes
- yn | Does History show the text of Terms & Conditions? | => No
- yn | Does every History entry say if the change came from the Dashboard or the API?
- yn | Can a deleted template's history be read?

## LIN · Line items and the price sheet
match: line item|items|sheet|boq|quantity|upload sheet|lot|price cap|minimum quantity|specification
- yn | Can the same product be added twice in one event?
- one | How many line items can one event have? | Up to 50; Up to 200; Up to 1,000; No limit
- yn | Can line items be added with "Upload Sheet"? | => Yes
- yn | In an upload, does one wrong row stop the whole sheet?
- yn | Do BOQ line items come only by upload? | => Yes
- yn | Can a line item be removed after the event is published?
- yn | Can a quantity be changed after the event is published?
- yn | Do vendors get told when a line item changes after publish?
- yn | Can the buyer set a price cap that a vendor's price must stay under? | => Yes
- yn | May a vendor's price be equal to the price cap? | => Yes
- yn | Can the buyer set a minimum quantity a vendor must offer? | => Yes
- yn | Must a vendor quote for every line item?
- yn | Can a vendor quote for part of a line's quantity?
- yn | Can line items be grouped into lots?
- yn | Is a negative price refused?
- yn | Is a price of zero refused?
- one | How many decimals can a price have? | 0; 2; 3; 4 or more
- yn | Can the buyer attach a file to one line item?
- yn | Can the buyer set a lowest price a vendor may bid (floor price)?
- yn | In an uploaded sheet, can each line name its own vendors?

## INV · Inviting vendors
match: invite|invitation|participant|suggested vendor|add vendor|open tender|trade audience
- yn | Can an event be published with no vendor invited?
- one | What is the least number of vendors for an event? | 0; 1; 2; 3
- yn | Can a vendor be invited by typing only an email (not in the vendor list)? | => Yes
- yn | Can more vendors be invited after the event is published? | => Yes
- yn | Can more vendors be invited after bidding has ended?
- yn | Can an invited vendor be removed after publish?
- yn | Can a vendor be removed after they have bid?
- yn | Does a vendor invited late see the whole event at once?
- yn | Does "Invite Vendor" show suggested vendors for the products? | => Depends on the company
- yn | Can an event be open to every vendor (open tender)?
- yn | Does every user of the invited vendor see the event?
- yn | Can the buyer see if the vendor opened the invite?
- yn | Can a vendor refuse to take part (decline)? | => Yes
- yn | Can a vendor who declined still bid later?
- yn | Can the buyer send the invite again (reminder)?
- yn | Are the vendors of round 1 carried to round 2 automatically?
- yn | Are suggested vendors added by themselves, with no click, on some companies?
- one | Is there a largest number of vendors for one event? | No limit; A set number

## SCH · Schedule and publish
match: schedule|start time|end time|duration|publish|save schedule|reschedule|upcoming|live|bidding time
- yn | Can an event start right now? | => Yes
- yn | Can an event start in the past? | => No
- one | How far ahead can an event start? | 1 week; 1 month; 3 months; Any time | => 3 months
- one | What is the shortest bidding time allowed? | 5 minutes; 15 minutes; 30 minutes; No limit
- one | What is the longest bidding time allowed? | 1 day; 30 days; 90 days; No limit
- multi | Which ready-made durations does the schedule offer? | 30 minutes; 1 hour; 4 hours; 24 hours; 7 days | => 30 minutes; 1 hour; 4 hours; 24 hours
- yn | Is the schedule kept only after "Save Schedule" is clicked? | => Yes
- yn | Must the technical round end before the RFQ round ends? | => Yes
- yn | Can the start time be changed after publish, before the event starts ("Reschedule")? | => Yes
- yn | Can the start time be changed once the event is live? | => No
- yn | Does publishing need an approval on some companies?
- yn | Do vendors get an email as soon as the event is published?
- yn | Can a published event be edited without making a new version?
- yn | Are all times shown in the user's own time zone?
- yn | Is there an evaluation time after bidding ends, before awarding?
- yn | When several things are missing, does "Publish Event" show one message at a time?

## VPT · Vendor portal and bidding
match: vendor portal|bid|quote|submit bid|revise|revoke|vendor side|bidding|response
- yn | Must a vendor accept the Terms & Conditions before bidding?
- yn | Can a vendor bid before the start time? | => No
- yn | Can a vendor bid after the end time? | => No
- yn | Can a vendor change their bid while bidding is open ("Revise")? | => Yes
- one | How many times can a vendor revise a bid? | Once; A set number of times; Any number of times
- yn | Must a revised price in an RFQ be lower than the last one?
- yn | Can a vendor take back their bid ("Revoke")? | => Yes
- yn | Can a vendor bid again after revoking? | => No
- yn | Can a vendor see other vendors' prices in an RFQ? | => No
- yn | Can a vendor see their own rank in an RFQ?
- yn | Can a vendor attach files to a bid?
- yn | Can a vendor add taxes, freight and other charges to a bid? | => Depends on the company
- yn | Can a vendor bid in a different currency?
- yn | Can a vendor ask the buyer a question from the event (chat)?
- yn | Does the vendor see the buyer's name and company?
- yn | Can a vendor save a bid as a draft and submit later?
- yn | Does the vendor get an email after submitting a bid?
- yn | Can a vendor see the event after it is closed?
- yn | Must a vendor pay a fee to bid on some events?
- yn | Can two users of one vendor bid at the same time?

## RFP · Technical round (RFP)
match: rfp|technical|vendor assessment|evaluator|evaluation|score|questionnaire|specification|qualify
- yn | Must "Vendor Assessment" be filled before a technical round can be published? | => Yes
- yn | Do vendors answer questions and upload files in the technical round? | => Yes
- yn | Is each vendor given a score?
- one | Who scores the vendors? | The event owner; Chosen evaluators; Both
- yn | Can more than one evaluator score the same vendor?
- yn | Do only vendors who pass the technical round go to the price round?
- yn | Can the buyer let a vendor who failed into the price round anyway?
- yn | Do vendors see their own score?
- yn | Can an evaluator see the prices?
- yn | Can a vendor change technical answers after submitting?
- yn | Can the buyer ask one vendor to submit again?
- yn | Is there a pass mark the buyer sets?
- yn | Can the price round start before the technical round is evaluated?
- yn | Can a technical round also ask vendors for prices?

## AUC · Auctions
match: auction|reverse auction|forward auction|dutch|knockout|english|rank|tick|decrement|auto extend|extension|price cap|tie|traffic light
- multi | Which auction types does Procol have? | Rank; Price; Rank and Price; Traffic Light; Knockout; Dutch; Book Building | => Rank; Price; Rank and Price; Traffic Light; Knockout; Dutch; Book Building
- yn | Is a "Japanese" auction the same as Knockout in Procol? | => Yes
- yn | In a reverse auction, must every new bid be lower than the vendor's last bid? | => Yes
- yn | Must a new bid beat the best bid of all vendors, not only the vendor's own?
- yn | Is there a smallest step by which a price must drop (tick size)? | => Yes
- yn | Can two vendors bid exactly the same price (tie bid)? | => Depends on the company
- one | When two vendors tie at the best price, what rank do they get? | Both rank 1; Both rank 2; The earlier bid is rank 1; It depends on the company
- yn | Does a bid in the last minutes add more time (auto extension)? | => Depends on the company
- one | How many times can the time be extended automatically? | Once; A set number; No limit
- yn | Does a vendor see their rank during the auction? | => Depends on the auction type
- yn | Does a vendor see the best price during the auction? | => Depends on the auction type
- yn | Can the buyer pause a live auction?
- yn | Can the buyer change the price cap after bids have come in?
- yn | Can a vendor take back a bid in an auction?
- yn | Can an RFQ be turned into an auction ("Convert to Auction")? | => Yes
- yn | Are the RFQ prices carried into the auction as starting prices?
- yn | Can "Convert to Auction" be used when vendor names are hidden? | => No
- yn | In a forward auction, must every new bid be higher? | => Yes
- yn | In a Dutch auction, does the first vendor who accepts the price win?
- yn | In a Knockout auction, is a vendor out when they do not accept a round's price?
- yn | Can an auction have more than one line item?
- yn | Is the vendor's first auction bid checked against the price cap?

## ACT · After publish: the event's settings menu
match: extend|withdraw|cancel event|recreate|reopen|amend|version|reject bid|settings menu|on hold|short close
- yn | Can the buyer give more bidding time ("Extend")? | => Yes
- yn | Can time be extended after the event has ended?
- yn | Can the end time be made earlier?
- yn | Do vendors get told when time is extended?
- yn | Can the buyer withdraw a live event? | => Depends on the company
- yn | Is a reason needed to withdraw? | => Yes
- yn | Can a withdrawn event be opened again?
- yn | Can an event be withdrawn after an award proposal is sent? | => No
- yn | Do vendors get told when an event is withdrawn?
- yn | Does amending a published event make a new version (for example .1)? | => Yes
- yn | Must vendors bid again on the new version?
- yn | Are the old bids kept on the new version?
- yn | Can the buyer reject one vendor's bid? | => Yes
- yn | Can a bid be rejected while bidding is still open? | => No
- yn | Can a vendor bid again after their bid was rejected? | => Only if the buyer ticks "Allow seller to bid again"
- yn | Can a bid that is already chosen for award be rejected? | => No
- yn | Can an ended event be opened again for bidding?
- yn | Can the event owner be changed to another user?
- yn | Does "Recreate Order" work on a withdrawn event?

## SUR · Buyer bids for a vendor (surrogate bid)
match: surrogate|add bid|bid on behalf|on behalf of
- yn | Can a buyer put in a bid for a vendor ("Add Bid")? | => Depends on the template
- yn | Does a bid for a vendor need an approval on some companies?
- yn | Can the buyer bid for a vendor who was not invited?
- yn | Can the buyer bid for a vendor after bidding has ended? | => Depends on the company
- yn | Can the buyer bid twice for the same vendor? | => No
- yn | Does the vendor see the bid the buyer made for them?
- yn | Can the vendor change a bid the buyer made for them?
- yn | Is a bid made by the buyer marked differently in the Responses list?
- yn | Can a counter offer be sent on a bid the buyer made? | => No
- yn | Must the buyer attach proof (email or file) for such a bid?
- yn | Do the template's limits (required columns, text length) apply to such a bid?

## CTR · Counter offers
match: counter offer|counter-offer|negotiat|bulk counter|revoke counter
- yn | Can the buyer send a counter offer while bidding is open? | => Yes
- yn | Can the buyer send a counter offer after bidding has ended? | => Yes
- yn | Can a counter offer be sent after the event is awarded?
- yn | Can the buyer send one counter offer to many vendors at once ("Bulk Counter Offer")? | => Yes
- yn | Does a bulk counter offer need more than one bid? | => Yes
- multi | What can a vendor do with a counter offer? | Accept; Reject; Send a new price back; Ignore it
- yn | Can a vendor revise their bid while a counter offer is waiting? | => No
- yn | Can the buyer take back a waiting counter offer ("Revoke Counter Offer")? | => Yes
- yn | Does an accepted counter offer become the vendor's new bid?
- yn | Can a counter price be higher than the vendor's bid?
- one | How many counter offers can one vendor get in one event? | 1; A set number; Any number
- yn | Does a counter offer run out after some time?
- yn | Can a second counter offer be sent while the first is still waiting?
- yn | Does the vendor get an email for a counter offer?
- yn | Do other vendors learn that a counter offer was sent? | => No
- yn | Does the rank change at once when a counter offer is accepted?

## TNC · Terms & Conditions
match: terms|t&c|tnc|clause|conditions|deviation
- yn | Does every event have Terms & Conditions?
- yn | Do default terms come from the template? | => Yes
- yn | Can the buyer change the terms for one event?
- yn | Can a vendor ask to change a clause (deviation)?
- yn | Must the vendor accept every clause when terms are set as mandatory? | => Yes
- yn | Can a vendor bid without accepting the terms when they are not mandatory?
- yn | Can the buyer change the terms after publish?
- yn | Must vendors accept again after the terms change?
- yn | Can terms have attachments?
- yn | Are the accepted terms copied onto the PO?
- yn | Does the buyer see which clause each vendor did not accept?
- one | How does a vendor accept mandatory terms? | A tick for each clause; One accept-all; Submit stays blocked until all are ticked
- yn | In a project, does the vendor see the terms of each round separately?

## QCS · Responses and Master QCS
match: responses|qcs|master qcs|comparison|compare|rank|l1|savings|landed|report
- yn | Can the buyer see prices while bidding is still open? | => Depends on the company
- yn | Is the vendor with the lowest total shown as L1? | => Yes
- one | What is the rank based on? | Basic price; Price with taxes; Price with taxes and freight (landed); It depends on the template
- yn | Is the rank worked out for each line item separately?
- yn | Is there also one rank for the whole event?
- yn | Do rejected bids show in Master QCS?
- yn | Do withdrawn (revoked) bids show in Master QCS?
- yn | Do vendors who did not bid show in Master QCS?
- yn | Is savings worked out as reference price minus final price? | => Yes
- yn | Can savings be negative?
- yn | Does Master QCS show every round of a project together?
- yn | Does Master QCS show the price before and after a counter offer?
- yn | Can Master QCS be downloaded as Excel? | => Yes
- yn | Does the download have the same numbers as the screen?
- yn | Does each company have its own Master QCS report layout? | => Yes
- yn | Does a bid in another currency get changed into rupees for the rank?
- one | How is a negative saving shown? | As a minus number; As zero; It is hidden
- yn | Does the vendor ever see the buyer's reference price?
- yn | Is the reference price required on some companies?

## AWD · Awarding
match: award|start awarding|create proposal|proposal|split|award quantity|winner|l1
- yn | Can the buyer award while bidding is still open?
- yn | Can the buyer award to a vendor who is not L1? | => Yes
- yn | Is a reason needed when the award is not to L1?
- yn | Can one line item be split between two vendors? | => Depends on the company
- yn | Can the awarded quantity be more than the event quantity?
- yn | Can the awarded quantity be less than the event quantity (partial award)? | => Depends on the company
- yn | Can some line items be left with no award?
- yn | Does an award go for approval before it is final? | => Depends on the company
- yn | Can an award proposal be changed after it is sent for approval?
- yn | Can an award be cancelled after it is approved?
- yn | After a rejected award, can the buyer make a new proposal? | => Yes
- yn | If a vendor changes price after the proposal, must the buyer award again? | => Yes
- yn | Does the winning vendor get an email?
- yn | Do the losing vendors get an email?
- yn | Can the same event be awarded twice in full?
- yn | Can the award price be typed by hand, different from the bid?
- yn | Can an event be closed with no award at all?

## APR · Approvals
match: approval|approver|approve|reject|workflow|in-principle|in principle|escalat|delegate|add response|remarks
- multi | What needs approval in Procol? | Purchase request; Publishing an event; A bid made for a vendor; Award; In-principle approval before award; Purchase order; Vendor onboarding; Contract
- yn | Does each team have its own approval workflows? | => Yes
- yn | Can a workflow pick approvers by rules (amount, unit, category)? | => Yes
- one | When several workflows match, what happens? | The first one is used; The user picks one; All of them run
- one | When no workflow matches, what happens? | No approval is needed; It is blocked; A default workflow runs
- yn | Must an approver type a remark to approve? | => Yes
- yn | Must an approver type a remark to reject? | => Yes
- one | When one approver rejects, what happens? | Everything stops; It goes back one step; It goes back to the maker
- yn | Can the maker send it again after a rejection?
- yn | Can an approver approve from the email, without signing in? | => Depends on the company
- yn | Can an approver give their turn to someone else (delegate)?
- yn | Is there a time limit for an approver, after which it moves up (escalation)?
- yn | Can the maker be an approver of their own request?
- yn | Can the same person appear twice in one workflow?
- yn | Can the maker take back a request that is waiting for approval?
- yn | Does a workflow change also change requests already waiting?
- yn | Can approvers at the same level approve in any order?
- yn | Does every approver see the full details (prices, vendors, form)?

## IPA · In-Principle Approval and price recovery (RFQ 2)
match: in-principle|in principle|price recovery|rfq 2|second rfq|recovered|approved value
- yn | Is In-Principle Approval switched on per company? | => Depends on the company
- yn | Is the In-Principle Approval button shown only after RFQ 1 bidding has ended and before any award? | => Yes
- yn | Is In-Principle Approval offered for projects with lots? | => No
- yn | Does RFQ 1 stay locked while the In-Principle Approval is waiting? | => Yes
- yn | Is the value to approve the lowest total, even when that vendor did not quote every line item?
- yn | When the last approver approves, is an RFQ 2 draft made by itself? | => Yes
- yn | Does a rejection close the whole project? | => No
- yn | Can the buyer award RFQ 1 after the In-Principle Approval is rejected, withdrawn or expired?
- yn | Can the buyer raise the In-Principle Approval again after a rejection? | => Yes
- yn | Is "Withdraw Approval" under the ⋮ button beside "Go back to project" on the approval page?
- yn | Can the buyer award while vendors are still quoting in RFQ 2?
- yn | While RFQ 2 bidding is open, can a buyer who is not a super admin see the quotes on Master QCS?
- yn | Does a counter offer ask the buyer for an Award Quantity?
- yn | Should RFQ 2 keep RFQ 1's Terms & Conditions?
- yn | Should RFQ 2 keep RFQ 1's savings setup?
- yn | Should RFQ 2 keep RFQ 1's attachments?
- yn | Does each vendor's RFQ 1 price come pre-filled in RFQ 2? | => Yes
- yn | Can RFQ 2 be turned into an auction from its draft (Event Type)? | => No
- yn | Can a live RFQ 2 be converted to an auction (Settings → Convert to Auction)? | => Yes
- yn | Is the price recovered shown on Master QCS and in its downloaded report? | => Yes
- yn | Can the project owner be changed (Change Owner) to someone in the owner's teams? | => Yes

## POR · Purchase orders
match: purchase order|\bpo\b|po form|po number|po list|create po
- one | How is a PO made after an award? | By itself; The buyer fills a PO form; From the ERP only
- yn | Does a PO need approval? | => Depends on the company
- one | Where does the PO number come from? | Procol makes it; The ERP (SAP) gives it; The buyer types it
- yn | Can two POs have the same PO number?
- yn | Is there one PO for each awarded vendor? | => Yes
- yn | Can one PO have lines from more than one event?
- yn | Can the price on a PO be different from the award?
- yn | Can the quantity on a PO be more than the award?
- yn | Must the vendor accept the PO?
- yn | Can a vendor reject a PO?
- yn | Can a PO be cancelled?
- yn | Can a PO be closed before full delivery (short close)?
- yn | Does the vendor get the PO as a PDF by email?
- yn | Do custom fields on the PO form change who must approve? | => Yes
- yn | Can a PO be made without any event (direct PO)?
- yn | Does the PR show as bought once the PO is made?

## POA · Changing a purchase order (PO amendment)
match: amend|amendment|po amendment|revised po|change po
- yn | Can a PO be changed after it is approved ("Amend")? | => Depends on the company
- multi | What can be changed in a PO amendment? | Quantity; Price; Delivery date; Add products; Remove products; Vendor; Terms
- yn | Does adding products to a PO start a new round of bidding? | => Yes
- yn | If the same vendor wins, is the old PO changed and not a new one made? | => Yes
- yn | If another vendor wins, is a new PO made? | => Yes
- yn | Are the old lines locked so vendors cannot change their price? | => Yes
- yn | Does a PO amendment need approval again?
- yn | Can a second amendment start while the first is still running? | => No
- yn | Does the vendor get told about the amendment?
- yn | Is the old version of the PO kept and viewable?
- yn | Can a PO be amended after goods have been received?

## CON · Contracts
match: contract|rate contract|agreement|validity|renew|e-sign|signature
- one | How is a contract made? | From an awarded event; By hand; Both
- yn | Does a contract need approval?
- yn | Does the vendor sign the contract inside Procol?
- yn | Does a contract have a start date and an end date? | => Yes
- yn | Can a PO be made straight from a contract (rate contract)?
- yn | Is a PO stopped when it goes over the contract's value or quantity?
- yn | Does anyone get a reminder before a contract ends?
- yn | Can a contract be renewed or extended?
- yn | Can a contract be ended early?
- yn | Can two live contracts exist for the same product and vendor?
- yn | Can a contract be changed after signing (amendment)?

## RCV · Delivery: ASN, GRN and quality check
match: asn|shipment|grn|goods receipt|receipt|quality check|\bqc\b|delivery|gate entry
- yn | Does the vendor create the shipment notice (ASN) on the vendor portal?
- yn | Can the ASN quantity be more than the PO quantity?
- yn | Can one PO have many ASNs (part deliveries)?
- yn | Can a GRN be made without an ASN?
- yn | Can the received quantity be more than the PO quantity?
- one | How much extra can be received over the PO quantity? | Nothing; A set percent; Any amount
- yn | Is a quality check needed before the GRN is final?
- yn | Can part of a delivery be rejected in the quality check?
- yn | Does a rejected quantity go back to the vendor as a return?
- yn | Can a GRN be cancelled or reversed?
- yn | Is the GRN sent to the ERP?
- yn | Does the vendor see the GRN and the quality result?

## INC · Invoices, credit and debit notes, disputes
match: invoice|credit note|debit note|dispute|payment|3-way|three way|match
- yn | Does the vendor upload the invoice on the vendor portal?
- yn | Can the buyer upload an invoice for the vendor?
- yn | Is an invoice checked against the PO and the GRN (3-way match)?
- yn | Can an invoice be for more than the received quantity?
- yn | Can an invoice price be different from the PO price?
- yn | Can two invoices of one vendor have the same invoice number?
- yn | Does an invoice need approval?
- yn | Can an invoice be raised before any GRN?
- yn | Can a vendor change an invoice after sending it?
- yn | Can the vendor raise a credit or debit note?
- yn | Can a vendor raise a dispute on a rejected invoice?
- yn | Is the payment status shown to the vendor?

## BUD · Budget
match: budget|cost center|gl code|spend limit
- yn | Is a budget checked when a PR is raised?
- yn | Is a budget checked when a PO is made?
- one | When the budget is not enough, what happens? | It is blocked; A warning only; It goes for an extra approval
- yn | Is the budget kept per cost center?
- yn | Is the budget kept per year?
- yn | Does a cancelled PO give the budget back?
- yn | Can a user see how much budget is left?

## MAI · Emails and notifications
match: email|mail|notification|reminder|alert|whatsapp|sms|bell
- multi | Which events send the vendor an email? | Invited; Event changed; Time extended; Event withdrawn; Counter offer; Bid rejected; Awarded; Not awarded; PO sent
- multi | Which events send the buyer an email? | A vendor bid; A vendor declined; A vendor asked a question; Approval is needed; Approval is done; Bidding ended
- yn | Does a vendor get a reminder before bidding ends?
- yn | Does Procol also send WhatsApp or SMS messages?
- yn | Does the email show the buyer's company name? | => Yes
- yn | For a company with several entities, does the email show the entity of the delivery location? | => Depends on the company
- yn | Can a user switch off some emails for themselves?
- yn | Does the bell icon show the same notifications as the emails?
- yn | Do emails go to every user of the vendor or only the main contact?
- yn | Can the buyer add people in CC on vendor emails?
- yn | Are emails sent for test companies on UAT to real vendors?

## RPT · Reports and downloads
match: report|download|export|excel|pdf|dashboard|analytics|audit
- multi | What can be downloaded from an event? | Master QCS as Excel; Master QCS as PDF; Bid history; Order Activity; Award note; The vendor list
- yn | Do downloads follow the user's rights (a Member sees only their events)?
- yn | Does a download show hidden vendor names when masking is on? | => No
- yn | Do list filters also apply to the download?
- yn | Are numbers in downloads written the Indian way (1,00,000)?
- yn | Do large reports come by email and not at once?
- yn | Is there a dashboard of savings and spend?
- yn | Can a user build their own report?

## ERP · ERP and SAP
match: erp|sap|integration|sync|push|pull|interface|idoc
- multi | What comes into Procol from the ERP? | Products; Vendors; Purchase requests; Purchase orders; GRN; Invoices; Budgets
- multi | What goes from Procol to the ERP? | Awards; Purchase orders; PO changes; Vendors; GRN; Invoices
- one | When the ERP refuses a PO, what does the user see? | An error with the reason; Nothing; A retry button
- yn | Can a failed push to the ERP be sent again by the user?
- yn | Is a PO number shown only after the ERP accepts it? | => Depends on the company
- yn | Can data that came from the ERP be changed in Procol?
- yn | Do all companies have an ERP link? | => No

## TST · How the team tests
match: test|priority|severity|bug|regression|uat|test data
- one | Where is testing done? | Only UAT; UAT and a QA sandbox; Also production (read only)
- yn | May spine create events on any UAT company the team names?
- yn | Must test events always carry "QA_Platform" in the title? | => Yes
- yn | Must test events invite only test vendors, never real ones? | => Yes
- yn | Should a new project version keep the Terms & Conditions, savings setup and attachments of the old one?
- yn | May QA create or switch on approval workflows on a client company that has real users (Amity University)? | => No — on 20 Nov 2026 a QA In-Principle workflow caught real Amity projects; all QA workflows there were switched off and must stay off
- yn | Should a test start from an approval that is waiting on a step whose time is already up ("Overdue")? | => No — an Overdue step changes what Approve and Reject do; use a step that is still in time
- yn | May spine switch a company setting for a test if it puts it back? | => Only after a yes for that one change
- one | A wrong message text (spelling, wording) is what priority? | Critical; High; Medium; Low
- one | A wrong number in Master QCS or a PO is what priority? | Critical; High; Medium; Low
- one | One company seeing another company's data is what priority? | Critical; High; Medium; Low
- one | A greyed-out button with no reason shown is what? | A bug; Fine; Depends on the case
- yn | Is a page that takes more than 10 seconds to open a bug?
- yn | Is it a bug when the screen allows something the document does not mention?
- yn | Should every negative case also check that nothing was saved?
- yn | Should every case that changes something also check the vendor's side?
- one | When the document and the screen disagree, which one is right? | The document; The screen; Ask the product person each time
- yn | Should spine test on a phone-size screen too?
- multi | Which browsers must be tested? | Chrome; Edge; Safari; Firefox

## PRM V2 · Action keys (from 15 Dec 2026)
Answered by the dev guide of 15 Dec, the backend branch of 16 Dec and spine's checks of 18 Dec on Jindal UAT. See product/sourcing-roles.md (V2 part).
- one | On a company with role-based permissions, what decides a sourcing action? | => The action key (group.action) the user's roles grant — direct roles plus roles of their active teams
- one | What does a blocked action answer? | => "You are not authorized to perform this action" (455) or 101; unlocking sealed bids answers 10; nothing changes
- one | Who skips the key checks? | => Only the company super admin; vendors are never checked; Procol staff: blocked per the guide (the 16 Dec code still lets them through — open question)
- one | Who can change roles on the Roles screen? | => Only the company super admin; nobody can change their own roles
- one | Can a role get a key of a module the company does not have? | => No — refused (422); removing a key always works
- one | Does ending submission early need only Event Update? | => No — every edit needs each key it touches: End Submission Time needs event.force_close, publish event.publish, withdraw event.withdraw
- one | Why are the home page, award form or approvals missing for a user? | => Their roles lack workspace.access (by seed only role_super_admin has it)
- one | Does a key replace visibility, ownership or the PR-assignee rule? | => No — a key adds a requirement; owner-only events, another plant, someone else's draft award and unassigned PRs stay blocked
- one | Is a button that shows but fails a bug on Jindal UAT? | => Not yet — button hiding is not deployed on UAT; the server decides
- one | Does Clara (AI assistant) follow the keys? | => No — it keeps its old behaviour (not a bug per the guide)

## PRM · Roles and permissions (10 Dec model — history)
Answered by the Jindal UAT run of 10 Dec 2026 (sourcing roles, PR #18808). See product/sourcing-roles.md.
- one | Admin role has Bid Create/Update but no Event Read — can an Admin user place a surrogate bid? | => Through the API yes; on the screen no (the event does not open); bid Excel and unlock refused
- one | Who decides sourcing on a roles-on company: roles or Member/Manager/Admin? | => Roles only; the user type makes no difference
- one | Does a role change need a new sign-in? | => No — the next call follows the new switches
- one | Who can discard a draft award? | => Only the user who made it, and only with Proposal Delete (super admins / Procol staff skip checks)
- one | Can a user with Proposal Create act on someone else's draft award? | => No — the draft is not found for them; sheet upload refused
- one | Does submitting an award need PO Create to make the PO? | => No — with no approval flow the submit selects the award and generates the PO at once
- one | Who can change an event's owner? | => The owner (or super admin) with Ownership transfer Create; the new owner must be in the owner's team
- one | Who can open an event page on Jindal? | => The owner, approvers, chat-assigned or shared users, super admins — whatever the role (owner-only setting)
- one | Can a user with PR Update but no PR Read assign a PR? | => Yes by API; the PR page is hidden
- one | Who can write PR assignment rules? | => Super admin / Procol only; reading the rules needs only PR Read
- one | Does Approval flows Delete cover removing a step? | => It should (guide); on this build Update alone removes a step (bug PRM-B05)
- one | Is the P2P "Purchase Order" page covered by roles? | => No — it follows team rules (open question 9)
