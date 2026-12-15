# Screen: products (/products)

Captured 2026-12-02 on company 47053. 15 controls, 14 with a known effect, 0 test cases written from it.

## How to reach the products screen

Plan steps: go_to {"screen":"path","path":"/products"}. Path: `/products`.

## What each control on products does

- **Ask Clara** (button): Opens the Clara assistant. Affects: Nothing in the product catalog until an action is taken in the assistant.. Leads to: Clara assistant drawer or dialog. Check: Click Ask Clara and verify that the Clara assistant opens.
- **Create Product** (button): Starts the product creation flow. Affects: Begins creating a new product record.. Leads to: Product creation screen or dialog. Check: Click Create Product and verify that a product creation form appears.
- **Show More** (button): Loads or reveals additional products in the list. Affects: Expands the set of product records displayed on this screen.. Leads to: Stays here. Check: Click Show More and verify that additional product rows appear.
- **Search** (field): Accepts text used to search the product list. Affects: Filters the displayed product records based on the entered search text.. Leads to: Stays here. Check: Enter a product name and verify that the displayed rows are filtered.
- **Item Name** (select): Opens a selector for choosing the product field used by the search. Affects: Changes which product attribute the search is applied to.. Leads to: Stays here with the selector open. Check: Open the selector and verify that a different search field can be selected.
- **Item Name** (column): Displays the Item Name column and may sort the product list when clicked. Affects: Changes only the displayed ordering if sorting is supported.. Leads to: Stays here. Check: Click the Item Name header and verify whether the rows reorder by item name.
- **Product Code** (column): Displays the Product Code column and may sort the product list when clicked. Affects: Changes only the displayed ordering if sorting is supported.. Leads to: Stays here. Check: Click the Product Code header and verify whether the rows reorder by product code.
- **Description** (column): Displays the Description column and may sort the product list when clicked. Affects: Changes only the displayed ordering if sorting is supported.. Leads to: Stays here. Check: Click the Description header and verify whether the rows reorder by description.
- **Category** (column): Displays the Category column and may sort the product list when clicked. Affects: Changes only the displayed ordering if sorting is supported.. Leads to: Stays here. Check: Click the Category header and verify whether the rows reorder by category.
- **Creation Date** (column): Displays the Creation Date column and may sort the product list when clicked. Affects: Changes only the displayed ordering if sorting is supported.. Leads to: Stays here. Check: Click the Creation Date header and verify whether the rows reorder by creation date.
- **Sub Category** (column): Displays the Sub Category column and may sort the product list when clicked. Affects: Changes only the displayed ordering if sorting is supported.. Leads to: Stays here. Check: Click the Sub Category header and verify whether the rows reorder by subcategory.
- **Status** (column): Displays the Status column and may sort the product list when clicked. Affects: Changes only the displayed ordering if sorting is supported.. Leads to: Stays here. Check: Click the Status header and verify whether the rows reorder by status.
- **Created by** (column): Displays the Created by column and may sort the product list when clicked. Affects: Changes only the displayed ordering if sorting is supported.. Leads to: Stays here. Check: Click the Created by header and verify whether the rows reorder by creator.
- **Integration Status** (column): Displays the Integration Status column and may sort the product list when clicked. Affects: Changes only the displayed ordering if sorting is supported.. Leads to: Stays here. Check: Click the Integration Status header and verify whether the rows reorder by integration status.

Not yet described: "Email".

## Test cases written from the products screen
