# Screen: purchase-items-menu (/purchase-requisitions)

Captured 2026-12-02 on company 47053. 49 controls, 29 with a known effect, 0 test cases written from it.

## How to reach the purchase-items-menu screen

Plan steps: open_purchase_requisitions → pr_tab {"tab":"Open"} → select_pr → click {"role":"button","name":"Purchase Items"}. Path: `/purchase-requisitions`.

## What each control on purchase-items-menu does

- **Ask Clara** (button): It opens the Clara assistant. Affects: nothing. Leads to: Clara assistant panel. Check: Click Ask Clara and verify that the assistant panel appears.
- **Learn More** (button): It opens information about the purchase-items area. Affects: nothing. Leads to: information dialog or help screen. Check: Click Learn More and verify that explanatory content appears.
- **Search Shift+F** (button): It opens search for purchase requisitions or items. Affects: nothing until a search is submitted. Leads to: search field or search panel. Check: Click Search and verify that a search input becomes available.
- **Upload PRs** (button): It starts the flow for uploading purchase requisitions. Affects: potentially creates purchase-requisition records from the uploaded file. Leads to: upload dialog or screen. Check: Click Upload PRs and verify that an upload interface appears.
- **Actions** (button): It opens available actions for purchase items. Affects: nothing until an action is selected. Leads to: actions menu. Check: Click Actions and verify that an action menu opens.
- **Purchase Items 1** (button): It opens or selects the Purchase Items section. Affects: the current navigation context. Leads to: purchase-items list. Check: Click Purchase Items and verify that the purchase-items list is displayed.
- **D DURRU RAJASEKHER** (button): It opens the purchase-item or requisition associated with D DURRU RAJASEKHER. Affects: the selected record becomes the current item context. Leads to: purchase-item or requisition details. Check: Click the button and verify that details for D DURRU RAJASEKHER are shown.
- **L Lalitha B** (button): It opens the purchase-item or requisition associated with L Lalitha B. Affects: the selected record becomes the current item context. Leads to: purchase-item or requisition details. Check: Click the button and verify that details for L Lalitha B are shown.
- **Decrease Value** (button, disabled): It cannot be clicked because it is disabled. Affects: nothing. Leads to: stays here. Check: Verify that Decrease Value is disabled and that clicking it does not change the screen.
- **Previous page** (button, disabled): It cannot move to a previous page because it is disabled. Affects: nothing. Leads to: stays here. Check: Verify that Previous page is disabled and that the current page does not change.
- **Next page** (button): It moves the purchase-items table to the next page. Affects: the visible page of purchase-item records. Leads to: the next table page. Check: Click Next page and verify that the displayed records change to the next page.
- **Open 235** (tab): It selects the Open purchase-items view. Affects: the list filter so only open items are shown. Leads to: purchase-items list filtered to Open. Check: Verify that Open is selected and the table shows open items.
- **In Progress 1684** (tab): It selects the In Progress purchase-items view. Affects: the list filter so in-progress items are shown. Leads to: purchase-items list filtered to In Progress. Check: Click In Progress and verify that the tab becomes selected and the list updates.
- **Completed 539** (tab): It selects the Completed purchase-items view. Affects: the list filter so completed items are shown. Leads to: purchase-items list filtered to Completed. Check: Click Completed and verify that the tab becomes selected and the list updates.
- **Rejected 14** (tab): It selects the Rejected purchase-items view. Affects: the list filter so rejected items are shown. Leads to: purchase-items list filtered to Rejected. Check: Click Rejected and verify that the tab becomes selected and the list updates.
- **Deleted 38** (tab): It selects the Deleted purchase-items view. Affects: the list filter so deleted items are shown. Leads to: purchase-items list filtered to Deleted. Check: Click Deleted and verify that the tab becomes selected and the list updates.
- **Start New Project** (menuitem): It starts creation of a new project. Affects: a new project or sourcing-event draft may be created. Leads to: new-project creation screen or dialog. Check: Select Start New Project and verify that the new-project flow opens.
- **Purchase Contract** (menuitem): It starts the purchase-contract flow. Affects: a purchase-contract draft may be created. Leads to: purchase-contract creation screen or dialog. Check: Select Purchase Contract and verify that the purchase-contract flow opens.
- **50 / page** (select): It changes the number of records displayed per table page. Affects: table pagination and the number of visible purchase-item records. Leads to: stays here with the selected page size. Check: Change the selector and verify that the table displays the selected number of rows when available.
- **PR NO** (column): It sorts the table by PR number. Affects: the ordering of visible purchase-item records. Leads to: stays here with the PR NO sort applied. Check: Click PR NO and verify that the rows reorder by purchase-requisition number.
- **Item Type** (column): It sorts the table by item type. Affects: the ordering of visible purchase-item records. Leads to: stays here with the Item Type sort applied. Check: Click Item Type and verify that the rows reorder by item type.
- **Contract** (column): It sorts the table by contract. Affects: the ordering of visible purchase-item records. Leads to: stays here with the Contract sort applied. Check: Click Contract and verify that the rows reorder by contract value or status.
- **Item Number** (column): It sorts the table by item number. Affects: the ordering of visible purchase-item records. Leads to: stays here with the Item Number sort applied. Check: Click Item Number and verify that the rows reorder by item number.
- **Item** (column): It sorts the table by item. Affects: the ordering of visible purchase-item records. Leads to: stays here with the Item sort applied. Check: Click Item and verify that the rows reorder by item name.
- **Material** (column): It sorts the table by material. Affects: the ordering of visible purchase-item records. Leads to: stays here with the Material sort applied. Check: Click Material and verify that the rows reorder by material.
- **Location** (column): It sorts the table by location. Affects: the ordering of visible purchase-item records. Leads to: stays here with the Location sort applied. Check: Click Location and verify that the rows reorder by location.
- **Assignee** (column): It sorts the table by assignee. Affects: the ordering of visible purchase-item records. Leads to: stays here with the Assignee sort applied. Check: Click Assignee and verify that the rows reorder by assignee.
- **Material Category Name** (column): It sorts the table by material category name. Affects: the ordering of visible purchase-item records. Leads to: stays here with the Material Category Name sort applied. Check: Click Material Category Name and verify that the rows reorder by category name.
- **Stage** (column): It sorts the table by stage. Affects: the ordering of visible purchase-item records. Leads to: stays here with the Stage sort applied. Check: Click Stage and verify that the rows reorder by stage.

Not yet described: "Increase Value", "Integrated at", "Qty Requested", "Qty Open", "UOM", "Long Text", "Plant", "Purchase Group", "Material Subcategory Name", "Requisitioner", "Delivery Date", "Release Date", "WBS ELEMENT", "Reason for Deletion", "Deleted By", "Qty Deleted", "Status", "Mail Id", "Vendor Name", "Changed On".

## Test cases written from the purchase-items-menu screen
