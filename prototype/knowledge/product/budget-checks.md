# Budget checks in Procol — every place a price is held against a budget

Read from procol-backend origin/main a6aedb7046 (read-only; no model). The intake check has its own page
(budget-check-on-intake.md); this page lists all four, what each needs, when it runs and what it answers.

## 1 · Intake request: "Under budget" / "Over budget"
- Needs: the intake form's **Department**, **Category** (a spend category holding *budget allocated for the period*
  and *spent budget*) and **Total cost**. No total cost → no budget check.
- Runs: when the intake request is raised. Result: "Under budget" or "Over budget", which can change the approval route.
- Details: budget-check-on-intake.md.

## 2 · Bid above the PR's reference price: the budget tolerance (error 889)
- Needs two company settings: **Budget Tolerance Limit** (`budget_tolerance_limit`, a percentage; empty = no check)
  and **Bid Tolerance reference key** (`bid_tolerance_reference_key`, which reference price of the PR line to use).
  The event's line must come from a PR line that carries that reference price (the PR line's *reference prices*,
  each with a reference key and a reference price). No PR line, no reference price, a reference price of 0, or a
  bid price of 0 → no check.
- Rule: allowed price = reference price + reference price × tolerance % ÷ 100. A bid price **above** the allowed price
  is refused; equal to it is allowed.
- Runs twice:
  - when the buyer **closes / selects a bid** (the company's settings are read) → "Bid price exceeds the budget tolerance limit";
  - when an **award proposal** is sent (the event stage's own settings are read) →
    "Bid price of <vendor> for <line> exceeds the budget tolerance limit".
- Note for testers: the two moments read the setting from different places (company vs the event's stage), so a case
  that changes the company setting after the event was made may see the two disagree.

## 3 · Award proposal against the client's ERP budget (errors 871–874)
- Only for a client whose customer record has a **budget configuration** (an ERP budget API), only for an event made
  **from a PR**, and not when the PR matches the configuration's *skip PR conditions*.
- What is checked: per PR line, awarded price × quantity is added up per **WBS element** (the PR line's
  `wbsElement`) and compared with the budget the ERP returns for that WBS element.
- Answers when the award proposal is sent:
  - "No items found for budget validation" (871) — no line could be read;
  - "Budget API authentication failed" (872);
  - "Budget API request failed" (873);
  - per line, joined: "Allocated budget (X) exceeds available budget (Y) for WBS element W", or
    "No budget information available for WBS element W" (874).

## 4 · PO from a contract (PR to PO) against the ERP budget
- Same customer budget configuration, when a PO is made from a contract with request type *pr_to_po*.
- Per item: price × requested quantity against the WBS element's available budget.
- Refused with "Budget validation failed" and the per-line errors above, or "Authentication for Budget API failed".

## What a case needs to meet each check
| Check | Set-up | Refusal to expect |
|---|---|---|
| Intake | intake template with Department, Category, Total cost; a category with a budget | "Over budget" shown, approval route changes |
| Bid tolerance | both settings filled; event made from a PR whose line has the reference price | "Bid price exceeds the budget tolerance limit" |
| ERP budget on award | a client with a budget API; event from a PR with WBS elements | "Allocated budget (…) exceeds available budget (…) for WBS element …" |
| ERP budget on PO | the same, PO from a contract (PR to PO) | "Budget validation failed" |

PROCOL DEMO has no ERP budget configuration (customer record checked with SELECT on 30 Nov 2026), so checks 3 and 4
can be written as cases but only run on a client that has one; of the test companies, M3M NOIDA (43569) has one.
