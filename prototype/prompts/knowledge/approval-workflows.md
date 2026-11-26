---
name: approval-workflows
title: Approval workflows and who a request goes to
match: approval workflow|approval routing|approver|approval request|trigger setting|\bnfa\b
---
**What it is.** A company sets up workflows per kind of approval (award, purchase order, event creation,
In-Principle Approval). Each workflow has a condition (value, number of bidders, delivery location,
category, form fields) and steps with approvers and a time limit. When a buyer submits, Procol offers the
workflows whose condition matches; team workflows come before company ones.

**The flows.** Create a workflow with a condition → submit something that matches → pick the workflow
(when more than one matches a list is shown) → each approver in turn opens Approvals, adds a remark and
approves or rejects → the request moves on or ends.

**Rules worth a case each.** A condition on a field the item does not have never matches. No match means
the buyer is told and cannot submit (or goes ahead without approval, as the document says). A rejection
needs a remark. The initiator can withdraw a pending request. An expired step follows the document's rule.
An approver sees what they are approving (the value, the details the condition used).

**What tends to go wrong here.** Saving an empty row reports success; a condition value that looks right
but never matches; the first workflow pre-ticked so the buyer sends to the wrong one; a workflow visible
to admins only; the approver's page showing an error on opening.

**Ask first.** Which approvers may I use (test users only)? Which existing workflows are someone else's?
Saving a team's workflow page saves all of that team's workflows: is there a team that is mine to edit?
