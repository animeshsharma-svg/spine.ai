---
name: procol-journey
title: How work moves through Procol
always: true
---
Procol is a sourcing product. A **buyer** company runs events; **vendors** quote in their own portal.

The journey, in order, and the words Procol uses:
1. **Intake / Purchase Requisitions** — a request for material, a service or an asset arrives (typed in,
   or pushed from an ERP). The buyer picks lines and presses "Purchase Items" to start an event from them.
   The event carries the lines' product, quantity and delivery location; they are locked to the request.
2. **Create Event** — from Events, "Create Event". A company either opens the single-stage screen directly
   (one RFQ or auction) or a menu to build a project with stages (RFI, technical, RFQ, auction).
   On the create screen: event type, pricing template, line items (product, "Quantity Requested",
   "Delivery location"), Participants ("Invite Vendor" adds every vendor mapped to the products; a vendor
   can also be added by name), schedule, Terms & Conditions, then "Publish Event".
3. **Live** — vendors quote in the vendor portal. The buyer can enter a quote for a vendor on Participants
   ("Add Bid", a surrogate bid). Settings menu: extend or end the submission time, reschedule, withdraw.
4. **Responses** — the buyer sees each vendor's quote; can send a counter offer, reject a bid, convert an
   RFQ to an auction. Vendors accept or decline a counter offer in their portal.
5. **Evaluation / Master QCS** — the comparison of all quotes with ranks (L1 is the best price).
   "Start Awarding" opens the award proposal.
6. **Award proposal and approval** — the buyer allots quantities to vendors and submits; if an approval
   workflow matches, approvers approve or reject (a reason is needed to reject).
7. **Purchase Orders** — an approved award becomes a purchase order; it can later be amended.

States an event passes through: draft, upcoming, live, evaluation (bidding ended), awarding in progress,
awarded, withdrawn. Procol hides or greys an action that does not fit the state; a greyed action shows a
tooltip saying why.

Things that are true across Procol and worth a case when a feature touches them:
- Most features are switched on per company. With the switch off the action is not shown at all.
- A vendor never sees another vendor's price or name. An uninvited vendor sees nothing of the event.
- An action that changes money or sends something to vendors writes a line in Order Activity.
- Lists are paged: something ticked on page 1 and something on page 2 often behaves differently.
- A refusal comes with a message; a refusal with no message, or a greyed action with no tooltip, is a bug.
- Emails go out a little later than the action and are rendered when sent, not when triggered.
