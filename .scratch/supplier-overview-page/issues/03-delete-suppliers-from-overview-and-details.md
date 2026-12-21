# 03: Delete suppliers from the overview and details

**What to build:** Operators can permanently delete a supplier from either its overview row or detail page after reviewing a confirmation that clearly explains the associated data loss.

**Blocked by:** 01 — Build the supplier overview and addressable details

**Status:** resolved

- [x] A delete action is available on the right side of each overview row and on the supplier detail page; using it does not also open the detail view.
- [x] The confirmation names the supplier and explains that its catalog items, matched scan history, and those scans' contributions to session summaries will be removed.
- [x] Cancelling the confirmation leaves the supplier and its related data unchanged.
- [x] Confirming deletion permanently removes the supplier, its catalog items, and matched scan records associated with those items.
- [x] Not-found and ambiguous scan attempts remain recorded after supplier deletion.
- [x] After successful deletion, the operator remains on the overview if deletion started there, or returns to the overview if it started on detail.
- [x] If deletion fails, the supplier remains visible and the operator receives a clear error.
- [x] German and English confirmation, status, and error messages remain in parity.
- [x] Frontend integration coverage verifies confirmation and cancellation from both entry points and the resulting navigation.
- [x] Backend API integration coverage verifies the deletion effects, including removal of matched history and retention of not-found and ambiguous attempts.

## Answer

Implemented supplier deletion controls on the overview and detail views using the existing permanent-delete API. Confirmation disclosure is localized in German and English and explains removal of supplier data and matched session-summary contributions while stating that not-found and ambiguous attempts remain recorded. Cancellation leaves the view and supplier unchanged; success removes matched records, retains unresolved attempts, and returns to or stays on the overview. Failure keeps the supplier visible and reports the error. Added authenticated-app frontend integration coverage and supplier-delete API integration coverage.
