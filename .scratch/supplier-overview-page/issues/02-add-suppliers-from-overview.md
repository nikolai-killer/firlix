# 02: Add suppliers from the overview

**What to build:** Operators can start supplier creation from the overview, cancel without making changes, or create a supplier and continue directly to its details.

**Blocked by:** 01 — Build the supplier overview and addressable details

**Status:** ready-for-agent

- [ ] An Add supplier action appears above the overview list and is also available in the empty state.
- [ ] Activating the action opens the existing supplier creation form in a modal, retaining its current fields and validation.
- [ ] Cancelling or dismissing the modal without saving creates no supplier.
- [ ] Successful creation closes the modal and opens the new supplier's detail view.
- [ ] German and English form labels, validation messages, and status messages remain in parity.
- [ ] An authenticated-app integration test verifies opening and cancelling the modal, successful creation, and navigation to the created supplier's details.
