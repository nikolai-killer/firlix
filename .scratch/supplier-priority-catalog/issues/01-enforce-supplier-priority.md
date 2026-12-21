# 01: Enforce supplier priority and scan precedence

**What to build:** Operators can set a clear supplier precedence that controls how future scans resolve shared EANs, while previously recorded scan results remain unchanged.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The first supplier defaults to priority `1`; each subsequent supplier defaults to the next whole number above the current maximum, and operators can override the default when creating or editing a supplier.
- [x] Priorities must be positive, distinct, and have no more than two decimal places. Invalid or duplicate values are rejected, and the persisted data rules prevent duplicates even when concurrent requests try to use the same value.
- [x] When multiple suppliers contain the scanned EAN, a new scan resolves to the catalog item belonging to the supplier with the lowest priority number.
- [x] Changing priority affects future scans only; existing matched scan results retain their original recorded details.
- [x] German and English priority labels and validation messages are in parity, and tests cover defaults, invalid values, uniqueness, and scan resolution.
- [x] Implementation does not reset the database.

## Comments

Implemented and integrated initially in `f864898` (`feat: enforce supplier priority rules`), with review hardening in `02bf375` (`fix: supplier priority cleanup`) for next-priority defaults, exact decimal validation, inactive-state removal, and a forward Alembic migration. Final full backend tests (77), frontend tests (63), and frontend typecheck passed.
