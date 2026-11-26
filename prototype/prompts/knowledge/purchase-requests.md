---
name: purchase-requests
title: Intake and purchase requests into events
match: intake|purchase requ|\bpr\b|requisition|purchase items|assignee|re-?order
---
**What it is.** Requests for material, services or assets arrive as purchase requisitions with lines
(product, quantity, plant or delivery location, account assignment). The buyer ticks open lines and
presses "Purchase Items" to start an event; the lines' product, quantity and location come along and are
locked. Lines can be assigned to a buyer, put on hold, rejected, sent back or closed.

**The flows.** A request arrives with its fields → it shows in the list for the people who may see it →
the buyer assigns it / ticks lines → "Purchase Items" → the event is created with the right lines and
quantities → after the award the request shows how much is ordered and how much is left.

**Rules worth a case each.** Who can see a request depends on team, category and location. Material,
service and bill-of-quantities lines cannot always be bought together; the refusal has a message. A line
already in an event cannot be bought again beyond its open quantity. Quantities on the event match the
request and cannot be raised above it.

**What tends to go wrong here.** Lines ticked on two pages of the list disabling the action; a message
written for one case shown for every empty result; an assignee offered who cannot see the request.

**Ask first.** Notifications to another buyer can be read only as that buyer: is there a second test
user? Are there open request lines I may use up, or should I be given some?
