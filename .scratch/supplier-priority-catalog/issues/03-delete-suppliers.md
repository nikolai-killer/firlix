# 03: Delete suppliers with clear consequences

**What to build:** Operators can permanently remove an unwanted supplier with a confirmation that clearly explains which catalog and matched-scan data will also be removed.

**Blocked by:** 02: Build the supplier overview and details

**Status:** ready-for-agent

- [ ] The supplier overview offers a delete action with a confirmation that explains the supplier, its catalog items, matched scan history, and corresponding session-summary counts will be removed.
- [ ] Confirming deletion permanently removes the supplier, its catalog items, and matched scan records associated with those items; cancelling leaves them unchanged.
- [ ] Not-found and ambiguous scan attempts remain recorded after supplier deletion.
- [ ] The deleted supplier is removed from the overview, and the interface provides a sensible selection state afterward.
- [ ] Supplier removal is permanent; suppliers are not retained as inactive records.
- [ ] German and English confirmation and status copy are in parity. Session-summary exports retain their fixed format and reflect the remaining matched scans.
- [ ] UI and API tests cover confirmation, deletion effects, and retained not-found and ambiguous attempts.
