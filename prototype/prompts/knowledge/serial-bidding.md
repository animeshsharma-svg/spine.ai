---
name: serial-bidding
title: Serial bidding (items open one after another) and RFQ to auction
setting: enable_serial_bidding_rfq_to_auction
match: serial|sequential|one (item|lot) at a time|convert(ed)? to (an )?auction|rfq[- ]to[- ]auction
---
**What it is.** In an auction made from an RFQ ("Convert to Auction"), the line items can open for bidding
one after another, each for its own time window, instead of all together.

**The flows.** RFQ ends with quotes → "Convert to Auction" → choose serial bidding and the time per item →
publish → vendors bid on the item that is live ("Live Bidding", "Upcoming Bidding", "Ended Bidding" in
the portal) → a late bid extends the live item and shifts the later ones → the auction ends → evaluation →
award.

**Rules worth a case each.** Serial is offered only for rank, price or traffic-light auctions where the
buyer may award different items to different vendors. A bid on an item whose window is not open is
refused. Extending or reopening shifts every later item and the end of the auction. Rescheduling is
possible only before the start. Awarding is blocked while any item is live ("Some events are currently
live, you cannot start awarding!").

**What tends to go wrong here.** An award proposal submitted while an item is still live; a counter offer
on one item marking the vendor's other items rejected; a bid the buyer enters for a vendor skipping the
window check; a team's draft losing the serial choice.

**Ask first.** Which company has it on? Are there test vendors there (some companies have none)? Don't
wait for the RFQ to end by itself: may I end the submission time from Settings?
