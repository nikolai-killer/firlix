# Supplier overview and detail navigation

Status: resolved

## Problem Statement

Operators currently choose a supplier from a single dropdown on the Catalog page. This hides the full supplier roster and makes supplier management feel like one selected form rather than a workspace where operators can browse, open, add, and remove suppliers.

## Solution

Replace the supplier dropdown as the Catalog landing view with a priority-ordered supplier overview. Each row shows the supplier name and priority, opens an addressable supplier detail page when selected, and has a delete action on the right. The detail page retains the current supplier editor, catalog item management, and import workflow. Add supplier opens the existing creation form in a modal; after successful creation, the modal closes and the new supplier's detail page opens.

Supplier detail URLs must support direct navigation, refresh, and browser Back/Forward after authentication. An empty overview provides a helpful message and an Add supplier action.

Supplier deletion remains permanent and keeps its current data consequences. The confirmation must explain that the supplier, its catalog items, matched scan history, and the matched scans' contributions to session summaries will be removed. Not-found and ambiguous scan attempts remain recorded.

## User Stories

1. As an operator, I want the Catalog landing view to show all suppliers, so that I can browse the supplier roster without opening a dropdown.
2. As an operator, I want suppliers ordered by priority with lower numeric values first, so that the highest-priority suppliers appear first.
3. As an operator, I want to see each supplier's priority beside its name, so that I can understand the ordering at a glance.
4. As an operator, I want to open a supplier by selecting its row, so that I can manage that supplier's details and catalog.
5. As an operator, I want the supplier detail page to have its own URL, so that I can open a supplier directly.
6. As an operator, I want a direct supplier URL to restore the detail page after refresh and authentication, so that the page remains addressable.
7. As an operator, I want browser Back and Forward to move between the supplier overview and detail pages, so that navigation behaves predictably.
8. As an operator, I want the supplier detail page to retain supplier editing, so that I can update the supplier's existing information.
9. As an operator, I want the supplier detail page to retain catalog-item management, so that I can add, edit, search, and remove the supplier's catalog items as I do today.
10. As an operator, I want the supplier detail page to retain the import workflow, so that I can continue importing the supplier's catalog in the same place.
11. As an operator, I want an Add supplier action above the overview list, so that I can create a supplier without searching for a separate workflow.
12. As an operator, I want Add supplier to open the existing supplier form in a modal, so that I can create a supplier without leaving the overview.
13. As an operator, I want the creation form to retain its current fields and validation, so that supplier setup continues to collect valid supplier information.
14. As an operator, I want to cancel supplier creation without creating a record, so that I can close the modal without unintended changes.
15. As an operator, I want successful supplier creation to close the modal and open the new supplier's detail page, so that I can continue setting up its catalog.
16. As an operator, I want to see a helpful empty state and an Add supplier action when no suppliers exist, so that I know how to begin.
17. As an operator, I want to delete a supplier from its overview row, so that I can remove an unwanted supplier directly from the roster.
18. As an operator, I want to delete a supplier from its detail page as well, so that the action remains available while I am managing that supplier.
19. As an operator, I want a confirmation before deletion that names the supplier and explains the related data that will be removed, so that I can make an informed decision.
20. As an operator, I want cancelling deletion to leave the supplier and its data unchanged, so that I can safely dismiss the confirmation.
21. As an operator, I want confirmed deletion to permanently remove the supplier and its catalog items, so that unwanted supplier data is no longer available.
22. As an operator, I want matched scan history associated with a deleted supplier's catalog items removed from session summaries, so that those summaries reflect the remaining matched scans.
23. As an operator, I want not-found and ambiguous scan attempts to remain recorded after supplier deletion, so that unresolved attempts are not mistaken for matched items.
24. As an operator, I want successful deletion from either page to return me to or keep me on the supplier overview, so that I can continue managing the remaining suppliers.
25. As an operator, I want deletion failures to be reported without falsely removing the supplier from the visible list, so that I can tell whether the action succeeded.
26. As an operator, I want German and English supplier labels, validation messages, confirmation text, and status messages to stay in parity, so that the workflow remains usable in either locale.
27. As an operator, I want supplier selectors outside the Catalog workflow to remain unchanged, so that this overview redesign does not alter unrelated workflows.

## Implementation Decisions

- Use **Supplier / Lieferant** as the domain and user-facing term. Retain `Company` only where it is an existing code or API name.
- Replace the supplier dropdown on the Catalog landing view with an overview list; do not change supplier selectors outside this workflow.
- Sort suppliers by ascending numeric priority (lower number first), and display the numeric priority in each row.
- Make the supplier row open that supplier's detail view. Keep the row's delete control independently operable so it does not also open the detail view.
- Give each supplier detail view an addressable URL. Preserve and restore its supplier identity through refresh and authentication, and support browser Back and Forward between overview and detail.
- Retain the current detail capabilities: supplier editing, catalog-item management, and supplier import.
- Place Add supplier above the list. It opens the existing supplier creation form in a modal with its current fields and validation. Cancel creates nothing; successful creation closes the modal and opens the new supplier's detail view.
- Show a useful empty state with the same Add supplier action when the supplier list is empty.
- Keep supplier deletion available from both the overview and detail page, using a confirmation dialog before the existing permanent deletion operation.
- The confirmation discloses removal of the supplier, its catalog items, matched scan history, and corresponding contributions to session summaries. Not-found and ambiguous scan attempts remain recorded.
- After confirmed deletion, show the supplier overview. When deletion starts there, remain on it with the deleted row removed; when deletion starts on detail, navigate back to the overview.
- Preserve existing supplier priority semantics, creation defaults, and scan-resolution behavior. Priority changes continue to affect future scans only; existing matched scans retain their recorded details.
- Use the existing supplier, catalog-item, and deletion API behavior; no new supplier data model or database schema is required for this UI workflow.
- Preserve the supplier-import format and the fixed German session-summary CSV format, independent of interface locale.

## Testing Decisions

- Tests should verify externally observable behavior—rendered supplier order and values, navigation, URLs, form and dialog behavior, API effects, and resulting records—not component internals or state implementation.
- Use an authenticated-app integration test as the primary frontend seam. With the existing authentication and mocked-fetch setup, exercise Catalog entry, the overview, supplier detail URLs across refresh and browser history, create-modal completion, and deletion from both entry points.
- Use an API integration test at the existing supplier-deletion endpoint seam to verify permanent supplier and item removal, removal of associated matched scan records and their session-summary contributions, and retention of not-found and ambiguous scan attempts. Existing item-deletion integration coverage provides the closest fixture and assertion prior art; supplier-level deletion currently lacks equivalent backend integration coverage.
- Existing Catalog-page UI tests provide prior art for priority ordering, supplier creation, editing, delete confirmation, cancellation, and visible list state. Continue using the project's existing React Testing Library/Vitest and backend TestClient/SQLite test setups; do not introduce a new test framework.
- Existing scan-resolution tests remain the regression coverage for lower-number priority precedence and scan-time snapshots; do not expand or change scan-resolution behavior as part of this feature.

## Out of Scope

- Changing supplier priority rules, defaults, validation, uniqueness, or scan-resolution semantics.
- Changing existing catalog-item fields or the supplier creation form's business fields.
- Adding stock-on-hand quantities or stock-editing workflows.
- Changing the supplier-import file format.
- Changing the session-summary CSV format, columns, ordering, or locale behavior.
- Changing supplier selectors or navigation in workflows outside Catalog.
- Drag-and-drop supplier ordering, inactive suppliers, or soft deletion.
- Preserving matched scan history after supplier or catalog-item deletion.

## Further Notes

- This spec covers the Catalog navigation and presentation workflow; it does not reopen the resolved supplier-priority or supplier-deletion decisions recorded in earlier work.
- The current UI keeps the selected supplier locally on the Catalog page and has no nested supplier route. The addressable detail URL and refresh restoration are new navigation behavior; the existing supplier and item APIs are sufficient for the supplier data operations.
- The Catalog navigation button opens the overview even from Supplier details. Malformed catalog paths and detail URLs for missing suppliers fall back to `/catalog`, replacing the invalid history entry rather than adding a new one.
