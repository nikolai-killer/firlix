# 04: Delete catalog items with clear consequences

**What to build:** Operators can permanently remove an unwanted catalog item, including its matched scan history, rather than retaining it as an inactive item.

**Blocked by:** 02: Build the supplier overview and details

**Status:** resolved

- [x] The catalog item list offers a delete action with confirmation that explains the item and its matched scan history—and corresponding session-summary counts—will be removed.
- [x] Confirming deletion permanently removes the catalog item and its associated matched scan records; cancelling leaves them unchanged.
- [x] Not-found and ambiguous scan attempts remain unaffected, and the deleted item is no longer available for future scan matching.
- [x] Catalog items are not retained as inactive records, and the item disappears from the supplier's catalog after deletion.
- [x] German and English confirmation, validation, and status copy are in parity. Session-summary exports retain their fixed format and reflect the remaining matched scans.
- [x] UI and API tests cover confirmation, deletion effects, and unchanged not-found and ambiguous attempts.

## Comments

Implemented and integrated in `b7c6830` (`feat: supplier priority catalog`). Backend catalog/scan integration tests and Catalog page/item-table tests passed. Review follow-up `02bf375` removes the remaining inactive-state plumbing.
