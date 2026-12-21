# Tester answers — what people told spine.ai while it explored a page

Each section is one answer, with the question it answered and the page. The memory loads this file as lessons on the next `npm run rag:build`; explore sessions also read it directly.

### Lesson: about “Verify the empty list state” failing at expect_count
stop
Where: explore session exp-mvpbyold, page /purchase-requisitions/reorder-multiple, 2026-10-26.

### Lesson: about “New chat opens a blank chat” failing at click
stop
Where: explore session exp-mw0d8e0e, page /purchase-orders-qc, 2026-11-03.

### Lesson: Submit PO needs every mandatory field (Aanya, 16 Dec 2026)
A Purchase Order is submitted only when ALL mandatory fields are filled — every * field in the header
(including those under Show More) and on every line item. Fill them all (fill_required + each line) before
pressing Submit PO; a refused Submit while a * field is empty is expected, not a bug. Also: New saves a Draft at
once with the next number, so "leave without saving leaves nothing" is not a Procol rule.
Where: guided session "Create, Submit and Release a Purchase Order", KFIN 34020, /purchase-order-flexi, 2026-12-16.

### Lesson: KFIN PO — Download is not Submit; line * columns run off to the right (16 Dec 2026)
The icon right of Submit PO is Download ("Error in downloading file"). When the blue Submit PO seems to do nothing, a
mandatory field is still empty — usually a PO Line Item column off to the right (Delivery Date, Plant, Delivery Address,
GL Account …) or a header field such as Payment Terms. Scroll the line table right, fill every * column, then submit.
Where: guided session s-mxpyicmzcvn1, KFIN 34020, PO/2026/99, 2026-12-16.

### Lesson: KFIN Document Match — the alert icon is vendor-side only (Aanya, 19 Dec 2026)
On the BUYER screen a Mismatched invoice shows a red "Mismatched" tag, a "Mismatch Found" banner and "Re-match with PO",
and NO alert icon next to "Matching Status" — that is the expected behaviour, not a bug. The alert icon and its drawer
are on the VENDOR portal (Internal Procol Vendor → KFIN → Invoice tab). So DM_003 is a vendor case: its Role/Portal
cells ("Buyer", "Buyer portal") are wrong, its vendor steps are right.
Where: KFIN 34020 sheet kfin-document-match-testcases-v5, DM_003, 2026-12-19.
