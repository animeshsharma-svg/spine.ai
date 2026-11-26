---
name: in-principle-approval
title: In-Principle Approval and price recovery (RFQ 2)
setting: in_principle_approval_price_recovery
match: in[- ]?principle|price recovery|rfq ?2\b|\bipa\b
---
**What it is.** After an RFQ ends with quotes, and before awarding, the buyer presses
"In-Principle Approval" on Master QCS and sends the result to senior people. While it is pending the RFQ is
frozen and awarding is blocked. When every approver approves, Procol makes a second round, "RFQ 2", in
draft, with the same line items and only the vendors who quoted; the first RFQ shows "Locked". When the
buyer publishes RFQ 2 each vendor's first quote is copied in as the starting quote, the price is
negotiated down, and Master QCS shows how much was recovered. The award is then made from RFQ 2.

**The flows, in order.** Set up an approval workflow of the type "In-Principle Approval" → raise the
approval from Master QCS (pick the workflow, add a note) → the approver approves, or rejects with a
reason → RFQ 2 appears in draft → publish RFQ 2 → vendors revise → Master QCS shows the recovery →
award from RFQ 2. Side flows: the buyer withdraws a pending approval; an approval expires; RFQ 2 is
withdrawn or handed to another owner.

**Rules worth a case each.**
- The button is offered only when: the feature is on, the project is active, the event is an RFQ, bidding
  has ended, there is at least one valid quote, nothing is awarded or being awarded, no approval is
  already pending or done, and the buyer has the right. Each refusal has its own reason.
- Projects with lots are refused ("Not available for lot-based projects yet").
- The value sent for approval is the total, with tax, of the best vendor; a tie goes to whoever quoted first.
- Only workflows whose condition matches the project are offered; the team's own come before the
  company's. If none matches: "No approval workflow is configured for In-Principle Approval".
- A rejection needs a reason. After a rejection the project stays active and a new approval can be raised.
- RFQ 2 invites only vendors who quoted; a vendor added later starts with no quote.
- If RFQ 2 is withdrawn or deleted, the first RFQ unlocks and can be awarded.

**What tends to go wrong here.** Approvers not told (no email, no notification); the approval page opening
for a user who is not an approver; "Start Awarding" usable while RFQ 2 is live; a raw reason code shown
inside a message; the wrong quantity carried into RFQ 2 when the first award was partial.

**Ask first.**
- Which company has it switched on? (It is a setting only a Procol employee can change.)
- Who are the approvers I may use? Approvals must go to test users only, never to a real manager.
- Are there workflows or approved projects on this company that belong to someone else and must not be touched?
- Emails to approvers cannot be read from here: write those checks for a person, or leave them out?
