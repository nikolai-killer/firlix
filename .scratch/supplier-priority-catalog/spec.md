# Supplier catalog and priority management

## Problem Statement

Operators currently lack a clear, priority-ordered overview for managing the suppliers that provide catalog items. They need to find a supplier, open its details, edit its information and catalog, or delete it. When the same EAN appears under multiple suppliers, scans should resolve to the supplier with the highest precedence.

## Solution

Show suppliers in ascending priority order on the Catalog overview. Operators can add a supplier, open its detail page, or delete it. Supplier details retain the existing supplier editor, catalog item list, and import tools.

Each supplier has a distinct positive priority with up to two decimal places. A lower value wins when an EAN matches items from multiple suppliers. Suppliers and catalog items have no inactive state: deletion removes them and their matched scan history. Changing priority affects future scans only.

## User Stories

1. As an operator, I want to see all suppliers on the Catalog overview, so that I can choose which supplier to manage.
2. As an operator, I want suppliers ordered by priority, with lower values first, so that the preferred suppliers are easy to find.
3. As an operator, I want to open a supplier’s details from the overview, so that I can manage that supplier and its catalog.
4. As an operator, I want supplier details to retain the existing editing capabilities, so that I can update supplier information without losing current workflows.
5. As an operator, I want the supplier detail page to include its catalog item list and import tools, so that I can manage its catalog in one place.
6. As an operator, I want to add a supplier from the overview and arrive at its details after creation, so that I can continue setting it up.
7. As an operator, I want the first supplier to default to priority `1`, so that the initial precedence is predictable.
8. As an operator, I want each new supplier to default to the next whole-number priority above the current maximum, so that adding a supplier does not reorder existing suppliers.
9. As an operator, I want to change a supplier’s priority using a decimal value with up to two decimal places, so that I can place it between other suppliers without renumbering them.
10. As an operator, I want priority values to be positive and distinct, so that each supplier has an unambiguous place in the order.
11. As an operator, I want invalid priorities—zero, negative values, duplicate values, or more than two decimal places—to be rejected, so that the ordering remains valid.
12. As an operator, I want a scan matching the same EAN in multiple suppliers to select the lowest-priority-number supplier, so that the preferred supplier is used consistently.
13. As an operator, I want a priority change to affect future scans only, so that recorded scan results are not retroactively reassigned.
14. As an operator, I want to delete a supplier from the overview, so that I can remove a supplier I no longer use.
15. As an operator, I want a clear confirmation before deleting a supplier, so that I understand that its catalog items and matched scan history will also be removed.
16. As an operator, I want to delete a catalog item rather than mark it inactive, so that removed items are no longer retained as inactive catalog records.
17. As an operator, I want clear confirmation before deleting a catalog item, so that I understand its matched scan history will also be removed.
18. As an operator, I want not-found and ambiguous scan attempts to remain explicit when a supplier is deleted, so that those attempts are not mistaken for matched items.
19. As an operator, I want German and English catalog labels and validation messages to stay in parity, so that the workflow works consistently in either locale.
20. As an operator, I want the session-summary CSV format to remain unchanged, so that existing exports keep their established format.

## Implementation Decisions

- Use **Supplier / Lieferant** consistently in user-facing catalog copy. Retain `Company` as the backend/API implementation name.
- Make the supplier overview the Catalog landing view. Sort suppliers by ascending numeric priority.
- Provide an **Add supplier** action on the overview. After successful creation, open the new supplier’s detail view.
- Selecting a supplier opens a detail view with the existing supplier editor, item management, and import workflow.
- Keep priority editable as a decimal field in supplier creation and editing. Do not add drag-and-drop ordering.
- Priorities must be positive, distinct, and limited to two decimal places. Start at `1`; for subsequent suppliers, default to the next whole number above the highest current priority.
- Enforce priority validity and uniqueness in both API behavior and database constraints. The current implementation permits ties, so update that behavior.
- Resolve a scanned EAN to the matching catalog item with the lowest supplier priority. Existing scan resolution already prefers the lowest numeric priority; unique ranks make the preferred match unambiguous.
- Priority edits affect future scan resolution only; existing matched records retain their scan-time details.
- Remove supplier-level and catalog-item-level inactive states. Deletion is physical rather than soft deactivation.
- Supplier deletion retains the current history behavior: delete the supplier, its catalog items, and matched scan records associated with those items. Leave not-found and ambiguous scan records, which have no catalog-item relationship, intact.
- Catalog item deletion also removes matched scan records associated with that item.
- Deletion confirmations must disclose that matched scan history and corresponding session-summary counts will be removed.
- Preserve the supplier-import format and the fixed German session-summary CSV format.
- No production data needs to be preserved. The operator plans to reset the local database; implementation must not perform that reset.

## Testing Decisions

- Tests should verify externally observable behavior at the highest existing seams, rather than component internals or implementation details.
- Use Catalog-page UI tests to verify priority ordering, overview-to-detail navigation, create-and-open behavior, supplier editing, delete confirmation, and removal from the list.
- Use backend API/integration tests to verify priority defaults, positivity, two-decimal precision, uniqueness, supplier and item deletion effects, and retained not-found/ambiguous scan records.
- Use scan-resolution tests to verify that the lowest-priority supplier wins for a shared EAN, and that editing priority does not alter previously recorded scan results.
- Extend the existing Catalog-page, catalog-import, and scan-resolution test coverage rather than introducing a new test framework or seam.

## Out of Scope

- Maintaining stock-on-hand quantities.
- Changing the supplier-import file format.
- Changing the session-summary CSV columns or ordering.
- Drag-and-drop supplier ordering.
- Preserving matched scan history after deleting a supplier or catalog item.
- Retroactively re-resolving existing scan attempts after a priority change.

## Further Notes

- The current scan resolver already prefers the lowest priority, but equal-priority best matches can currently be ambiguous. Distinct priority enforcement changes the data invariant and should be reflected in tests.
- The current company deletion service removes matched scan records; this spec preserves that behavior. The operator may reconsider it later.
