# 02: Build the supplier overview and details

**What to build:** Operators can find suppliers in precedence order, open a supplier's details to manage it, and add a supplier then continue setting it up.

**Blocked by:** 01: Enforce supplier priority and scan precedence

**Status:** resolved

- [x] The Catalog landing view lists all suppliers in ascending numeric priority order.
- [x] Selecting a supplier opens its details, where the existing supplier editor, catalog item management, and import tools remain available.
- [x] An add-supplier action creates a supplier and opens that supplier's details after successful creation.
- [x] German and English catalog labels and validation messages are in parity.
- [x] Supplier imports retain their existing file format, and the session-summary CSV retains its fixed German columns and ordering.
- [x] UI tests verify priority ordering, overview-to-detail navigation, create-and-open behavior, and continued access to existing management workflows.

## Comments

Implemented and integrated in `3dc1d50` (`feat: supplier priority catalog`). Catalog UI tests, frontend typecheck, and catalog-import integration tests passed.
