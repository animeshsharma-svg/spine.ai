---
name: purchase-order
title: Make a Purchase Order (Purchase Order → New), submit it and release it
match: purchase order|\bpo\b|submit po|release po|line items?
---
**The path, in order (KFIN on UAT, Aanya 16 Dec 2026).**
1. **Purchase Order** in the side menu (the flexi list "Purchase Order", not "Purchase Orders") → **+ New**.
   Procol saves a **Draft** at once with the next number (e.g. PO/2026/95). There is no "unsaved" state: leaving
   the screen keeps the draft. That is how Procol works — a working tip, not something to test.
2. **Header details**: fill every field marked * — Company Code, Purchasing Organization, the vendor
   (pick the one the ask names, e.g. GP PARSIK SAHAKARI BANK LIMITED), and the rest under **Show More (19)**,
   where more mandatory fields are. Pick values offered in each dropdown; make up plain test values for text.
3. **Line items**: on the **PO Line Item** tab press **+ New** once per line, and fill every column marked *
   on each line (Item Name, Item Description, Item Category, quantity, unit price, and the rest).
4. **Submit PO** works only when ALL mandatory fields — header and every line — are filled (Aanya, 16 Dec 2026:
   "it will be submitted only when all mandatory fields are filled"). Never press Submit PO earlier and never
   call a refused Submit a bug while a * field is empty: fill it and submit again. After it: status Submitted.
5. **Release** the submitted PO → status Released.

**How to read the screen (a working tip, not something to test).** Each value box on the PO is announced as "Empty" to screen readers even when it shows a
value; read the text shown in the box (the PO number PO/2026/95 sits in a box labelled "Empty").

**Learned on the 16 Dec run (PO/2026/99, about 100 moves).**
- The header's * fields on KFIN include **Payment Terms** (e.g. "0001 - Pay immediately w/o deduction") — a dropdown value, safe to pick.
- Each line's * columns run far to the right: **Delivery Date**, **Plant** (e.g. 1001 - ISD-Telangana), **Delivery Address**,
  **GL Account** (e.g. 1000000 - Lease…) and more; scroll the PO Line Item table to the right to see them all.
- The icon right of **Submit PO** is **Download** ("Error in downloading file" if pressed) — never press it to submit.
- When Submit PO seems to do nothing, a * field is still empty: hover **Submit PO** — a pop-over lists them
  ("Tax Code is required", once per line). Each line needs a **Tax Code** (a column off to the right).
  The Tax Code dropdown lists descriptions only, not codes: typing "BA" finds nothing. Search by
  words such as "CGST & 0" and pick "0 % CGST & 0 % SGST" (any listed code is fine for a test PO).
  Never open "Fields" (column settings) to reach it — scroll the line table right instead.
- A PO line opens as **PO Line Item Details** (every field on one page — easier than the wide table). Clicking a
  value turns it into a box showing "Enter field": that box is OPEN — type the value and press Enter; clicking it
  again does nothing (16 Dec run went round in circles on Unit Price).

**What tends to go wrong here.**
- Pressing Submit PO before every * field is filled (header + lines) — the app refuses; that is expected.
- Testing guessed rules the ask never gave (leave without saving, negative prices, past dates) instead of the path.
- Pressing New just to look: every New is a new draft PO left behind.

## Invoices (KFIN Document Match, 16 Dec 2026)
- After sign-in the app opens on Home (dashboards). Invoices are NOT on Home: they are on the Invoice page
  (side menu → Invoice, path /invoice-flexi). A plan that opens an invoice starts with go_to that page — or,
  when the invoice's own page is known, go_to its /flexi_record/... path — never with a click on the invoice
  number from Home.
- On the Invoice list a row opens with the ↗ icon on the row (hover), not by clicking a value (values edit).
