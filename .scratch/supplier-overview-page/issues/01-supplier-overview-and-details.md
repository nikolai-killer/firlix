# 01: Build the supplier overview and addressable details

**What to build:** Operators can browse suppliers from the Catalog landing view, open a supplier's existing management experience, and return to the overview with normal browser navigation.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] The Catalog landing view lists all suppliers in ascending numeric priority order, with each supplier's name and priority visible.
- [x] Selecting a supplier opens its detail view, which retains supplier editing, catalog-item management, and the import workflow.
- [x] Each supplier detail view has an addressable URL that supports direct navigation, refresh after authentication, and browser Back and Forward between overview and detail.
- [x] The Catalog navigation button opens the overview from Supplier details, and malformed catalog paths or missing-supplier URLs fall back to the overview automatically.
- [x] Supplier selectors outside the Catalog workflow remain unchanged.
- [x] German and English labels and user-facing errors remain in parity.
- [x] An authenticated-app integration test verifies overview ordering, detail navigation, direct URL restoration, refresh, and browser history using the existing API-mocking setup.
