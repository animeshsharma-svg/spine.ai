---
name: counter-offer
title: Counter offers on a vendor's bid
setting: counter_offer_modification_enabled
match: counter[- ]?offer|negotiat|best offer
---
**What it is.** On Responses (or Master QCS) the buyer sends a vendor a lower price, per line item or on
the total. The vendor sees it in the portal and accepts or declines before the RFQ ends. An accepted
counter price becomes the vendor's current bid, with a line in the bid history. The buyer can revoke a
pending one. A pending one expires when the RFQ ends.

**The flows.** Buyer sends → vendor accepts (price changes everywhere: Responses, Master QCS, savings) /
vendor declines (price stays) / buyer revokes / it expires at the end of the RFQ.

**Rules worth a case each.** The counter price must be lower than the current bid and above zero; equal or
higher is refused with a message. While one is pending the vendor cannot revise and the buyer cannot send
a second. Never offered on a bid the buyer entered for the vendor (a surrogate bid), on a rejected vendor,
or on an auction round. Hidden when the company does not allow counter offers. Every send, accept,
decline, revoke and expiry is written in Order Activity.

**What tends to go wrong here.** A counter offer on one line marking the vendor's other lines as rejected;
the accepted price not reaching the savings figures; the vendor still able to revise while one is pending.

**Ask first.** Buyer's side only, or the vendor's portal too? Emails to the vendor cannot be read from
here: for a person, or left out?
