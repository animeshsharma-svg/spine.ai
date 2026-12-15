# Screen: orders (/orders)

Captured 2026-12-14 on company 198678. 8 controls, 0 with a known effect, 0 test cases written from it.

## How to reach the orders screen

Plan steps: open_purchase_requisitions → pr_tab {"tab":"Open"} → select_pr {"items":2} → purchase_items → choose_stages {"stages":["rfq"]} → expect_pr_items → select_template → fill_sheet → expect_template_selected {"name":"Buy Template"} → expect_table {"rows":2} → set_title → invite_vendor {"vendors":["QA_Platform Vendor 1","QA_Platform Vendor 2"]} → add_line_items {"count":1}. Path: `/orders`.

## What each control on orders does

## Test cases written from the orders screen
