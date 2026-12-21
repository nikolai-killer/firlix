# 03: Delete suppliers from the overview and details

**What to build:** Operators can permanently delete a supplier from either its overview row or detail page after reviewing a confirmation that clearly explains the associated data loss.

**Blocked by:** 01 — Build the supplier overview and addressable details

**Status:** ready-for-agent

- [ ] A delete action is available on the right side of each overview row and on the supplier detail page; using it does not also open the detail view.
- [ ] The confirmation names the supplier and explains that its catalog items, matched scan history, and those scans' contributions to session summaries will be removed.
- [ ] Cancelling the confirmation leaves the supplier and its related data unchanged.
- [ ] Confirming deletion permanently removes the supplier, its catalog items, and matched scan records associated with those items.
- [ ] Not-found and ambiguous scan attempts remain recorded after supplier deletion.
- [ ] After successful deletion, the operator remains on the overview if deletion started there, or returns to the overview if it started on detail.
- [ ] If deletion fails, the supplier remains visible and the operator receives a clear error.
- [ ] German and English confirmation, status, and error messages remain in parity.
- [ ] Frontend integration coverage verifies confirmation and cancellation from both entry points and the resulting navigation.
- [ ] Backend API integration coverage verifies the deletion effects, including removal of matched history and retention of not-found and ambiguous attempts.
