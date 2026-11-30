# Budget check on an intake request — how Procol decides "Under budget" / "Over budget"

Read from procol-backend origin/main a6aedb7046 (app/models/intake_request.rb, app/models/workflow.rb) and
procol-client-dashboard origin/main d96307ab75 (src/views/intakeRequestCreation). Read-only; no model.

## What the requester fills (the "budget reference")
- The intake form (the company's intake template) carries three fields the budget check reads:
  - **Department** — a dropdown whose key is `department`.
  - **Category** — a dropdown whose key is `category`; its choice points to a spend-category record (a Flexi record)
    that holds the budget: *budget allocated for the period* and *spent budget*.
  - **Total cost** — a price/amount field whose key is `total_cost`.
- Without a total cost the request gets no budget check at all (no budget details are shown).

## What Procol works out
- Balance = budget allocated for the period − spent budget (of the chosen spend category).
- Status: total cost ≤ balance → **Under budget**; otherwise → **Over budget**.
- The requester sees, before sending: the spend category's name (or "Budget"), the balance, the request's total, and
  the status — in the approval-flow drawer of the intake creation screen.

## How it changes approvals
- For approval routing the request carries `budget` = total cost − balance and `budget_type` = `under_budget` /
  `over_budget`. An intake approval workflow can use either in its trigger rule, so an over-budget request can go to
  a different (usually longer) approval chain. Team workflows are tried first, then company workflows.

## What a tester checks (one check per case)
- A request under budget shows "Under budget" with the right balance; one rupee over shows "Over budget".
- Total exactly equal to the balance is "Under budget".
- The over-budget request goes to the workflow whose rule is written for over budget; the under-budget one does not.
- A request with no total cost shows no budget details.
- Changing the Category changes the balance shown; the balance is the period's allocation minus what was spent.
- Configs needed: the Budget module (MOD-23) with a spend category that has an allocation; an intake template with
  Department, Category and Total cost fields; an intake approval workflow with a budget rule.
