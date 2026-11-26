# What one action also changes elsewhere

Most bugs found on Procol were not on the screen where the tester clicked. The click worked. Something
**else** went wrong because of it: a Purchase Order took the wrong quantity after a partial award, a Price
Cap stopped counting a live bid after another bid was rejected, a vendor's other line items were marked
rejected after a counter offer on one.

This file is that lesson, one row per pattern, written after reading the bugs the team has found. The
platform uses it in three places:

1. **The plan.** After reading a requirement it says which other parts of Procol the feature can change.
2. **The test cases.** For each row that fits, it writes one case: do the action, then open the other
   place and check it. These cases sit under "What else this can change".
3. **Learning.** When a run finds a new bug, the platform asks itself "which action, and which other
   place?" and keeps the answer (in `data/learned/side-effects.json`, on this machine only) for next time.

How to add a row: four lines. `when` is what the person does, in the words on Procol's screens. `check`
is the other place to open. `should` is what must be true there. `words` are the words that tell the
platform a requirement is about this action (a regular expression, lower case). Put the action's own
words first: a row is only considered when one of its first two words is in the requirement.

A row is a thing to check. It does not say a bug is there today.

## Awarding

- when: The buyer awards only part of a line item's quantity
  check: Purchase Order
  should: The Purchase Order carries the awarded quantity and the amount for that quantity. The rest of the line stays open on the Purchase Request.
  words: award|partial|awarded quantity|split

- when: The buyer awards the same line item to two vendors
  check: Order Allocation on the award screen
  should: The two awards together are never more than the line item's quantity, whether or not a quantity was typed for each vendor.
  words: award|split|two vendors|allocation

- when: The buyer types 0 or a negative Award Quantity
  check: Proposal Value and the approval
  should: The quantity is refused with a message. An award never skips its approval because its value came out as zero or less.
  words: award quantity|awarded quantity|approval|proposal value

- when: The buyer presses Submit on an award twice
  check: Approvals
  should: One proposal and one approval request exist, and the second press gets a clear message.
  words: award|proposal|submit|approval

- when: The buyer starts awarding while bidding is still open
  check: The vendor's bid screen
  should: Either awarding is not offered until bidding ends, or the vendor can no longer change the bid. The header shows the same state on both sides.
  words: award|start awarding|live|bidding open|serial|auction

- when: The buyer awards when two vendors have the same price
  check: Master QCS ranks and the award report
  should: Both vendors keep the same rank everywhere, and the report counts both as the lowest bidder.
  words: tie|tied|same price|rank|l1

- when: The buyer opens awarding while Master QCS is open in another tab
  check: Master QCS
  should: The ranks and the status shown agree with each other after it refreshes.
  words: master qcs|award|rank|evaluation

- when: An award is withdrawn while its approval is pending
  check: Approvals > Pending on me (the approver)
  should: The approver has nothing left to approve for the withdrawn award.
  words: withdraw|award|approval|pending

## Rejecting

- when: The buyer rejects a vendor's bid
  check: Price Cap on the line item (auction)
  should: A Price Cap below another vendor's live bid is still refused. Rejecting one bid never removes another vendor's equal price from the check.
  words: reject|price cap|auction|bid

- when: The buyer rejects a participant
  check: Responses and ranks of the other vendors
  should: Every other vendor's bid, rank and price stay as they were. The rejected vendor cannot bid again unless re-bidding was allowed.
  words: participant|reject vendor|reject

- when: The buyer rejects a bid and the vendor's earlier bid becomes current again
  check: Responses and Price Cap
  should: The earlier bid counts everywhere a live bid counts: rank, lowest price, Price Cap.
  words: reject|revise|revised bid|price cap

## Counter offers

- when: The buyer sends a counter offer on one line item
  check: The vendor's other line items (vendor portal and the email)
  should: The other line items stay as they were. None is shown as rejected or struck through.
  words: counter[- ]?offer|negotiat

- when: The vendor accepts a counter offer
  check: Responses, Master QCS, savings and the Overall Ranking
  should: The accepted price is the vendor's price in every one of them, and the final ranking ranks all vendors on their latest price.
  words: counter[- ]?offer|accept|negotiat|ranking|savings

- when: The buyer changes the quantity in a counter offer
  check: The vendor's bid after accepting
  should: A quantity of 0 is refused. An accepted quantity is the bid's quantity afterwards.
  words: counter[- ]?offer|quantity

- when: The RFQ ends while a counter offer is pending
  check: Send Counter Offer (buyer) and Accept (vendor)
  should: Neither side can act on it after the end. The buyer cannot send a new one after the end either.
  words: counter[- ]?offer|expire|end time|closed

## RFQ to auction, serial bidding

- when: An RFQ is converted to an auction
  check: Price Cap and ranks in the auction
  should: The quotes carried over from the RFQ count as live bids: a Price Cap below them is refused and they hold their ranks.
  words: convert|rfq to auction|auction|price cap|carried

- when: "Allow tie bid" is set to No
  check: A vendor's first bid in the auction
  should: A first bid equal to another vendor's price is refused, the same as a revised bid.
  words: tie bid|allow tie|auction|same price

- when: A teammate opens a saved auction draft that has Enable Serial Bidding ticked
  check: The draft screen and the published auction
  should: The tick is still there, and the auction publishes as a serial one.
  words: serial bidding|enable serial|draft|team

- when: An item is reopened in a serial auction
  check: Withdraw and the emails
  should: Withdraw still works, and "withdrawn" emails go out once, only when it really was withdrawn.
  words: serial|reopen|withdraw

## Versions, numbers, timing

- when: The buyer creates a new version of an event
  check: The old version and the event number
  should: The old version's rounds are closed, and only one event carries the new version number.
  words: new version|create new version|amend|version

- when: Two people create an event, a Purchase Order or an intake request at the same moment
  check: The number each one got
  should: Each gets its own number. No two share one.
  words: numbering|same moment|sequence|create event|po number|purchase order number

- when: The buyer edits a round's start and end time
  check: The round's status and "Event Closed At" on the reports
  should: An end before the start is refused. A round past its end shows as closed, with its closing time on the report.
  words: schedule|end time|extend|round|closed at|submission time

- when: The buyer withdraws an event
  check: The vendor portal, emails and pending approvals
  should: Vendors can no longer bid, the email goes out once, and nothing is left waiting for approval.
  words: withdraw

## Purchase Orders

- when: A Purchase Order is raised from an award on a Purchase Request
  check: The Purchase Request line's open and closed quantity
  should: The line closes by exactly the ordered quantity, once. Saving the Purchase Order again does not close more.
  words: purchase order|po |purchase request|pr |open quantity|intake

- when: The Purchase Order quantity follows a partial award
  check: The Purchase Order line amount and total
  should: Amount is quantity × price for the awarded quantity, and the total follows.
  words: purchase order|po |amount|partial|award

- when: The ERP answers with an error while a Purchase Order is sent
  check: The Purchase Order's status and number
  should: The Purchase Order is not shown as generated, and its number is never the error text.
  words: erp|integration|sap|purchase order number|po number

- when: The buyer filters the Purchase Order list by Location, Product or Amount
  check: The count and the pages
  should: The count equals the rows shown, and every Purchase Order that matches is in the list.
  words: purchase order list|po list|filter

- when: A Purchase Order is created from a contract
  check: The contract's dates and the Purchase Request's open quantity
  should: An expired contract cannot be ordered from, and the order cannot exceed the open quantity.
  words: contract

## Bids from the vendor

- when: The vendor types an unusual value (GST above 100, a discount above 100, many decimals, a very large price)
  check: Totals on Responses and Master QCS
  should: The value is refused or the totals stay sensible. A total is never negative.
  words: gst|discount|tax|landed|bid|total

- when: The vendor revises a bid
  check: Responses, the rank and the bid history
  should: One bid is current, the rank is worked out again for everyone, and the history has a line for the change.
  words: revise|revision|rebid|resubmit

- when: The vendor declines or withdraws a bid
  check: The vendor's bid screen and the buyer's Responses
  should: The vendor cannot bid afterwards unless allowed again, and the buyer sees the decline.
  words: decline|withdraw bid|regret

- when: The event needs a bid fee before bidding
  check: The vendor's bid screen before paying
  should: The vendor cannot place a bid until the fee is paid.
  words: bid fee|mandatory fee|payment|emd

- when: The buyer enters a bid for a vendor (surrogate bid)
  check: Counter offer and the vendor's own bid screen
  should: The rules for a surrogate bid hold everywhere: no counter offer on it, and the vendor sees it as theirs.
  words: surrogate|on behalf

## Approvals

- when: An approver acts on a step that is already overdue
  check: The Approvals list, the drawer and the email
  should: All three show the same result. A rejected step is stored as rejected.
  words: overdue|tat|approval|approver|reject

- when: An approver approves
  check: Approvals > Pending on me
  should: The item leaves the list at once, and the requester is told.
  words: approv|pending on me|in-principle

- when: An approval rule goes by value
  check: A request whose value is at the edge of the rule (0, the exact limit)
  should: It still goes to an approver. No value slips through with no rule matching.
  words: approval workflow|approval rule|approval routing|value|condition

- when: A request is sent for approval
  check: The approver's email and notification
  should: The approver gets them, with the right values in the email.
  words: approv|email|notification

## Settings

- when: "Lock Vendors Addition in Event Creation" is On
  check: Publish Event and Terms & Conditions on the create screen
  should: The buyer can still publish an event that already has its vendors, or the screen says clearly why not.
  words: lock vendors|vendor addition|publish|create event

- when: Masking is on for an event
  check: Responses, Master QCS, the reports and the emails
  should: Names and prices are masked in every one of them, for everyone who should not see them.
  words: mask

- when: The company's Default Event Type is changed
  check: Create Event
  should: The create screen opens with that type, and choosing another type keeps the choice until Save.
  words: default event type|event type|create event

- when: A setting that switches a feature on is turned Off
  check: Events created while it was On
  should: They still open and can be finished. Only new ones lose the feature.
  words: setting|switch|enable|disable|configuration

## Products, reports, Purchase Requests

- when: Products are uploaded in bulk
  check: The Products list and product search
  should: A product code already in use is refused as it is on the form, and each uploaded product is found by typing its name.
  words: bulk upload|product code|item code|product

- when: A price or an award changes
  check: The Master QCS download and the award report
  should: The downloaded file shows the same prices, quantities, awarded amount and units as the screen.
  words: master qcs|report|download|nfa|pdf|price trend

- when: A Purchase Request is assigned or reassigned
  check: The Assignee filter and the notification
  should: The filter finds it under the new person on every page of the list, and the new person is told.
  words: assign|assignee|purchase request|pr 

- when: A Purchase Request becomes an event and then a Purchase Order
  check: The Purchase Request's status and open quantity at each stage
  should: The status moves forward one step at a time and the open quantity goes down only by what was ordered.
  words: purchase request|pr to|intake|pr-based

- when: A template is updated
  check: Terms & Conditions and custom fields on events made from it
  should: The Terms & Conditions and the fields are still there after the update.
  words: template|terms|custom field

- when: An event has line items from more than one entity
  check: The emails to vendors
  should: The email names the right entity for the event.
  words: entity|multi-entity|plant|email
