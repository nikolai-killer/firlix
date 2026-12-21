# 04: Delete catalog items with clear consequences

**What to build:** Operators can permanently remove an unwanted catalog item, including its matched scan history, rather than retaining it as an inactive item.

**Blocked by:** 02: Build the supplier overview and details

**Status:** ready-for-agent

- [ ] The catalog item list offers a delete action with confirmation that explains the item and its matched scan history—and corresponding session-summary counts—will be removed.
- [ ] Confirming deletion permanently removes the catalog item and its associated matched scan records; cancelling leaves them unchanged.
- [ ] Not-found and ambiguous scan attempts remain unaffected, and the deleted item is no longer available for future scan matching.
- [ ] Catalog items are not retained as inactive records, and the item disappears from the supplier's catalog after deletion.
- [ ] German and English confirmation, validation, and status copy are in parity. Session-summary exports retain their fixed format and reflect the remaining matched scans.
- [ ] UI and API tests cover confirmation, deletion effects, and unchanged not-found and ambiguous attempts.
