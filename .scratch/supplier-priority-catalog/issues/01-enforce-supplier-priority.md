# 01: Enforce supplier priority and scan precedence

**What to build:** Operators can set a clear supplier precedence that controls how future scans resolve shared EANs, while previously recorded scan results remain unchanged.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The first supplier defaults to priority `1`; each subsequent supplier defaults to the next whole number above the current maximum, and operators can override the default when creating or editing a supplier.
- [ ] Priorities must be positive, distinct, and have no more than two decimal places. Invalid or duplicate values are rejected, and the persisted data rules prevent duplicates even when concurrent requests try to use the same value.
- [ ] When multiple suppliers contain the scanned EAN, a new scan resolves to the catalog item belonging to the supplier with the lowest priority number.
- [ ] Changing priority affects future scans only; existing matched scan results retain their original recorded details.
- [ ] German and English priority labels and validation messages are in parity, and tests cover defaults, invalid values, uniqueness, and scan resolution.
- [ ] Implementation does not reset the database.
