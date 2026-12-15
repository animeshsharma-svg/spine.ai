# Screen: product-bulk-upload (/product/bulk-upload)

Captured 2026-12-02 on company 47053. 11 controls, 9 with a known effect, 0 test cases written from it.

## How to reach the product-bulk-upload screen

Plan steps: go_to {"screen":"path","path":"/products"} → go_to {"screen":"path","path":"/products/add"} → go_to {"screen":"path","path":"/product/bulk-upload"}. Path: `/product/bulk-upload`.

## What each control on product-bulk-upload does

- **Ask Clara** (button): Clicking it opens the Clara assistant. Affects: Nothing in the upload records is changed.. Leads to: Clara assistant panel or dialog. Check: Click Ask Clara and verify that the Clara interface appears.
- **NEW UPLOAD** (button): Clicking it starts a new product upload. Affects: Starts a new upload flow without changing an existing upload record.. Leads to: Product upload screen or dialog. Check: Click NEW UPLOAD and verify that the product upload flow opens.
- **Products** (link): Clicking it navigates to the Products area. Affects: Nothing in the upload records is changed.. Leads to: Products screen. Check: Click Products and verify that the Products screen opens.
- **#** (column): It displays the row number for each upload record. Affects: Nothing in the event or upload data is changed.. Leads to: stays here. Check: Verify that each table row has a number in the # column.
- **Status** (column): It displays the status of each upload record. Affects: Nothing in the event or upload data is changed.. Leads to: stays here. Check: Verify that each upload row shows a value under Status.
- **Total Entries** (column): It displays the total number of entries in each upload. Affects: Nothing in the event or upload data is changed.. Leads to: stays here. Check: Verify that each upload row shows a total entry count.
- **Completed Entries** (column): It displays the number of entries completed in each upload. Affects: Nothing in the event or upload data is changed.. Leads to: stays here. Check: Verify that each upload row shows a completed entry count.
- **Failed Entries** (column): It displays the number of entries that failed in each upload. Affects: Nothing in the event or upload data is changed.. Leads to: stays here. Check: Verify that each upload row shows a failed entry count.
- **Uploaded on** (column): It displays when each upload was submitted. Affects: Nothing in the event or upload data is changed.. Leads to: stays here. Check: Verify that each upload row shows an upload date or timestamp.

Not yet described: "Download Excel", "Error Product Sheet".

## Test cases written from the product-bulk-upload screen
