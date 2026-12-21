# 03: Delete suppliers with clear consequences

**What to build:** Operators can permanently remove an unwanted supplier with a confirmation that clearly explains which catalog and matched-scan data will also be removed.

**Blocked by:** 02: Build the supplier overview and details

**Status:** resolved

- [x] The supplier overview offers a delete action with a confirmation that explains the supplier, its catalog items, matched scan history, and corresponding session-summary counts will be removed.
- [x] Confirming deletion permanently removes the supplier, its catalog items, and matched scan records associated with those items; cancelling leaves them unchanged.
- [x] Not-found and ambiguous scan attempts remain recorded after supplier deletion.
- [x] The deleted supplier is removed from the overview, and the interface provides a sensible selection state afterward.
- [x] Supplier removal is permanent; suppliers are not retained as inactive records.
- [x] German and English confirmation and status copy are in parity. Session-summary exports retain their fixed format and reflect the remaining matched scans.
- [x] UI and API tests cover confirmation, deletion effects, and retained not-found and ambiguous attempts.

## Comments

Implemented and integrated in `4777c8b` (`test: cover supplier deletion consequences`). Backend integration tests passed (`13 passed` across catalog imports, scans, and session export); Catalog page tests passed (`6 passed`). Review follow-up `02bf375` removes the remaining inactive-state plumbing.
