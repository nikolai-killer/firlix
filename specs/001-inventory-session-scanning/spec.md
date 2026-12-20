# Feature Specification: Inventory Session Scanning

**Feature Branch**: `main`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: Implement Firlix, an inventory app for single-operator login, barcode scanning, named and resumable sessions, supplier item imports and management, alphabetical session review, CSV export, company discount and priority handling, and selectable not-found sounds.

## Clarifications

### Session 2026-12-19

- Q: If the database is temporarily unavailable when the scanner submits an EAN, what should Firlix do with that scan? → A: Stop processing; clearly show that the EAN was not saved and ask the operator to rescan when service returns.
- Q: If an item’s price changes while a session is in progress, how should the session summary present scans made at the old and new prices? → A: Keep one row per item; show “Varies” for unit price when scan prices differ and calculate the total from each scan’s recorded price.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign in and open a named session (Priority: P1)

The store operator signs in with the one configured account, then starts a newly named inventory session or resumes a previous one. The selected session is the context for scans and remains available after leaving the application.

**Why this priority**: Authentication protects the inventory data, and a named persistent session is required before scans can be attributed, reviewed, or resumed.

**Independent Test**: Configure the single operator credential pair, sign in, create a named session, record a scan, leave and return, then resume that session and confirm its previous data is present. Verify rejected credentials and missing configuration do not grant access.

**Acceptance Scenarios**:

1. **Given** valid configured credentials, **When** the operator submits them, **Then** access is granted and the operator can choose to create a session or resume a previous session.
2. **Given** invalid credentials or missing/invalid credential configuration, **When** an access attempt is made, **Then** access is denied and session or inventory data is not exposed.
3. **Given** the operator creates a session, **When** they enter a nonblank session name and confirm, **Then** a new session is created and becomes the current session.
4. **Given** a previously saved session, **When** the operator selects it to resume, **Then** the existing session data and totals are restored and new scans are added to that session.
5. **Given** the session name is blank or whitespace only, **When** the operator tries to create the session, **Then** the session is not created and a clear validation message is shown.

---

### User Story 2 - Scan and review session items (Priority: P1)

While a session is active, the operator scans EAN codes using a keyboard-emulating scanner. Each completed code is looked up, recorded, and reflected in the recent scan activity and the session's product counts and totals. The operator can review the session as an alphabetically ordered product list.

**Why this priority**: Fast and accurate barcode capture is the core inventory workflow and the main reason to use the application.

**Independent Test**: Use a session and a catalog containing known and unknown EANs. Scan known items, repeat a code, scan an unknown code, and verify ordering, company selection, counts, prices, feedback, persistence, and alphabetical review.

**Acceptance Scenarios**:

1. **Given** an active session and an EAN matching one catalog item, **When** the scanner enters the code followed by Enter, **Then** the scan is recorded once and the product, article number, EAN, company, unit price, count, and summed price are visible.
2. **Given** an active session with existing scans, **When** another code is scanned, **Then** the recent activity is ordered newest scan first and the newest scan appears at the top.
3. **Given** an item already scanned in the current session, **When** its EAN is scanned again, **Then** its count increases by one and its summed price is recalculated without creating a separate product summary row.
4. **Given** the same EAN is offered by multiple companies, **When** it is scanned, **Then** the item from the company with the lowest numeric priority value is selected.
5. **Given** multiple matching companies share the lowest priority, **When** the EAN is scanned, **Then** the application reports the ambiguous match and does not silently choose a company or add a priced item.
6. **Given** a code does not match an item, **When** it is scanned, **Then** the code is recorded as an unmatched scan, the selected not-found sound plays, and matched-item counts and prices remain unchanged.
7. **Given** the operator has selected a not-found sound, **When** they change the selection, **Then** the new selection is used for subsequent unmatched codes.
8. **Given** a session contains matched items, **When** the operator opens its all-items view, **Then** one summary row per distinct matched item is shown in alphabetical article-description order with company, count, unit price, and summed price.
9. **Given** a scanner sends several codes in quick succession, **When** each code is terminated by Enter, **Then** every non-empty code is processed once and in scan order.
10. **Given** the database is unavailable, **When** the scanner submits an EAN, **Then** the code is not recorded or queued, the operator is clearly told it was not saved, and they are asked to rescan after service returns.
11. **Given** an item is scanned at different prices in one session because its catalog price or company discount changes, **When** the session summary is displayed, **Then** the item remains one row, its unit price is shown as “Varies,” and its summed price uses the recorded price for each scan.

---

### User Story 3 - Import and manage the supplier catalog (Priority: P2)

The operator creates or selects a company, sets its discount and priority, and imports its semicolon-delimited item file. The operator can review import results and manage companies and item records for future scans.

**Why this priority**: A reliable catalog is required for lookups, and company-level terms determine which product and price are used when EANs overlap.

**Independent Test**: Create a company with a discount and priority, import a valid and a malformed sample file, verify accepted and rejected rows, then edit or remove a catalog item and confirm later lookups use the updated catalog.

**Acceptance Scenarios**:

1. **Given** the operator is importing item data, **When** they have not specified a company, **Then** the import cannot proceed.
2. **Given** a company has been specified, **When** a file with the required `Artikelnummer;Artikelbezeichnung;EAN;Netto` columns is selected, **Then** the application previews importable rows and reports invalid rows before applying the import.
3. **Given** an import contains both valid and invalid rows, **When** the operator confirms the import, **Then** valid rows are applied, invalid rows are skipped, and the result identifies each rejected row and reason.
4. **Given** an imported company and its items, **When** the operator edits or deletes a company or item, **Then** the catalog reflects the change for future scans and existing session records remain unchanged.
5. **Given** an imported item has an EAN already used by another company, **When** the import is applied, **Then** both company records may be retained and future scans resolve by company priority.
6. **Given** one company already has an item with an EAN, **When** an import would create a second item with the same EAN for that company, **Then** the conflicting row is rejected and reported rather than creating an ambiguous company match.

---

### User Story 4 - Reopen, review, and export a session (Priority: P2)

The operator can return to a previous session, review its saved scan activity or alphabetically ordered item summary, and download a CSV summary for that session.

**Why this priority**: Session history makes inventory work recoverable and the export supports reporting and downstream record keeping.

**Independent Test**: Create a session with several matched items, repeat an item, and include an unmatched code. Leave and resume the session, compare the displayed history and totals, then export and verify the CSV contains the session's matched item summaries and totals.

**Acceptance Scenarios**:

1. **Given** one or more saved sessions, **When** the operator opens the session chooser, **Then** each session can be distinguished by its name and creation date and selected for review or continuation.
2. **Given** a resumed session, **When** its history is opened, **Then** saved scan activity, product counts, and totals are restored in the same ordering and values as before leaving.
3. **Given** a session with matched items, **When** the operator exports that session, **Then** a CSV file is downloaded containing one row per distinct matched item, sorted alphabetically by article description, with company, article number, description, EAN, unit price (or “Varies” when scan-time prices differ), count, and summed price calculated from each scan's recorded price.
4. **Given** an export has been requested for one session, **When** the file is opened, **Then** it includes only that session's data and all exported counts and totals agree with the session view.

## Edge Cases

- Empty or whitespace-only scanner input is ignored and does not create a scan record or change totals.
- A scanner sends a code with surrounding whitespace: surrounding whitespace is trimmed while leading zeroes and the remaining EAN characters are preserved for exact lookup.
- A product lookup has no matching EAN: the attempt is retained as unmatched activity, does not contribute to matched item counts or prices, and uses the currently selected failure sound.
- Several matching company records tie at the lowest numeric priority: the scan is reported as ambiguous and is not silently priced or counted as a matched item.
- An import file has a missing or unexpected required header, malformed rows, invalid numeric prices, empty required values, duplicate rows, or no data rows: the operator receives a useful file- or row-level error and invalid data is not silently imported.
- A company discount is outside 0–100%, or its priority is missing or not numeric: the value is rejected with a clear correction message.
- A company or item is edited or deleted after it has been scanned: saved session records retain the company, item description, EAN, and applied price from the time of the scan. If one item's scans therefore have different unit prices, its single summary row shows “Varies” as the unit price and totals the recorded scan-time prices.
- A CSV file is requested for an empty session: a valid file with the expected headers and no item rows is produced.
- The operator signs out or leaves while a session is in progress: already accepted scans remain saved and can be resumed.
- The database is unavailable when a code is scanned: the code is not queued or counted, the operator is told it was not saved, and must rescan after service returns.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST support exactly one configured operator username/password pair and MUST require successful authentication before exposing session or catalog data.
- **FR-002**: The system MUST deny access when credentials are incorrect or the required credential configuration is missing or invalid; it MUST NOT provide a built-in default credential.
- **FR-003**: The system MUST allow the authenticated operator to create a session with a nonblank name and to select a previous session to review or continue.
- **FR-004**: The system MUST persist each session and its scan history so that sessions can be reconstructed and continued after the operator leaves or signs out.
- **FR-005**: The system MUST accept EAN input from a keyboard-emulating scanner when the code is terminated by Enter, without requiring a mouse action for each scan.
- **FR-006**: The system MUST ignore empty scan input, preserve leading zeroes, and perform exact EAN lookup after trimming surrounding whitespace.
- **FR-007**: When the database is available, the system MUST record each non-empty scan attempt with its time, entered EAN, resolution result, and—when matched—the selected item, company, and applied unit price.
- **FR-008**: The system MUST display recent scan activity in descending scan-time order, with the newest scan first.
- **FR-009**: The system MUST display one summary row per matched catalog item containing company, item identification, count, unit price, and summed price; if the item's scan-time unit prices differ within the session, the unit price MUST display as “Varies” and the summed price MUST be the sum of each scan's recorded price. Summaries MUST be ordered by the most recent scan of each item in the main results view and alphabetically by article description in the all-items view.
- **FR-010**: The system MUST select the matching company record with the lowest numeric priority value when an EAN is present for more than one company.
- **FR-011**: The system MUST report rather than silently resolve a tie for the lowest matching priority, and MUST NOT add an ambiguous scan to a matched item's count or price.
- **FR-012**: The system MUST let the operator select among the not-found sound files supplied in `docs/fail_sounds/` and MUST play the selected sound for an unmatched EAN. The selection MUST apply to later scans.
- **FR-013**: The system MUST require a company name, discount percentage, and numeric priority before importing items for that company.
- **FR-014**: The system MUST import semicolon-delimited item data with the required columns `Artikelnummer`, `Artikelbezeichnung`, `EAN`, and `Netto`, including the format represented by `docs/Bullyworld.txt`.
- **FR-015**: The system MUST validate imported data and show a preview or result that identifies accepted and rejected rows and explains each rejection before or as the import is applied.
- **FR-016**: The system MUST allow the operator to create, view, edit, and delete company records and item records, and MUST prevent duplicate EANs within one company while allowing the same EAN across different companies.
- **FR-017**: The system MUST apply a company's discount percentage to the item's imported `Netto` price to determine the discounted net unit price used in scans and totals.
- **FR-018**: The system MUST preserve scan-time item, company, and applied-price details in existing sessions when catalog records or company terms later change.
- **FR-019**: The system MUST allow the operator to export one selected session as a CSV containing one row per distinct matched item, sorted alphabetically by article description, with company, article number, description, EAN, unit price (shown as “Varies” when scan-time prices differ), count, and summed price calculated from each scan's recorded price.
- **FR-020**: The system MUST ensure exported session counts and amounts match the selected session's displayed item summary; unmatched scan attempts MUST NOT contribute to matched item quantities or prices.
- **FR-021**: The interface MUST follow the product direction and accessible interaction guidance in `docs/design-system.md`, including the specified restrained light visual style, keyboard access, visible focus, labeled controls, clear feedback, and responsive layouts.
- **FR-022**: If the database is unavailable when an EAN is submitted, the system MUST NOT record, queue, or count the scan; it MUST clearly tell the operator the code was not saved and require a rescan after service returns.

### Key Entities *(include if feature involves data)*

- **Operator Credential**: The sole configured username/password pair that grants access to the application.
- **Company**: A supplier or source of an item catalog, with a name, discount percentage, and numeric priority.
- **Catalog Item**: A company's item with article number, article description, EAN, and imported net price; a company may not have multiple items with the same EAN.
- **Inventory Session**: A named, persistent collection of scan attempts, identified separately from its display name and available for resumption.
- **Scan Record**: A timestamped EAN attempt associated with a session, recording whether it matched and, if matched, the item/company and price applied at scan time.
- **Session Item Summary**: A derived per-item count and summed price for matched scans in one session, ordered by recent activity or alphabetically according to the selected view; it displays “Varies” when the item's scan-time unit prices differ.
- **Not-Found Sound Preference**: The operator's selected sound from the supplied failure sounds, applied to future unmatched EAN scans.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For an available catalog lookup, at least 95% of scans show their matched item or a clear lookup result within 2 seconds after the scanner sends Enter.
- **SC-002**: In a test of 100 valid scans, all 100 are recorded exactly once, displayed in newest-first activity order, and reflected in the correct item counts and summed prices.
- **SC-003**: In a test with duplicate EANs across companies, every non-tied lookup selects the company with the lowest numeric priority, and every lowest-priority tie is reported without a silent selection.
- **SC-004**: After leaving and resuming a session, 100% of its recorded scan attempts and matched-item totals are restored with the same values.
- **SC-005**: For a 1,000-row import containing valid and invalid records, every row is either imported or identified with a rejection reason, with no invalid row silently accepted.
- **SC-006**: Every exported session CSV matches the selected session's matched-item counts and summed prices, with no records from other sessions.
- **SC-007**: An operator can create a session, scan a known item, locate it in the alphabetized session view, and export the session without assistance in a usability test.

## Assumptions

- The app is for one store operator; exactly one account is configured outside ordinary catalog/session use. Credential values are explicitly configured and are not embedded as production defaults, consistent with the project constitution.
- A company's discount is a percentage from 0% through 100% applied to the imported net price. The resulting unit price is rounded to the nearest cent before multiplying by the scan count; prices are denominated in EUR.
- A numerically smaller priority value means higher precedence (for example, 0.5 wins over 1.0). Equal lowest values are treated as ambiguous rather than resolved arbitrarily.
- For repeated imports, a row with the same company and article number updates that catalog item; conflicting duplicate EANs within one company are rejected. The same EAN across different companies is allowed.
- The input file is UTF-8, semicolon-delimited, with the required German column names. The supplied `docs/Bullyworld.txt` is the representative import format; the content of that untracked example file is reference data and is not modified by this specification.
- Main recent activity records individual scan attempts newest first; product summaries aggregate successful matches. Unmatched attempts remain visible in activity but do not contribute to item counts or amounts.
- Session CSV export is a semicolon-delimited UTF-8 CSV for spreadsheet compatibility in the German-language context, containing the aggregated matched-item rows specified above. It is scoped to one selected session; unmatched attempts remain in session history but are not item-summary rows in the export.
- A catalog edit affects future scans only. Existing scan records keep the company, product details, and price determined at scan time.
- No automatic session expiry is assumed; a session remains available for review or continuation unless removed by an explicit future policy.
- The experience follows `docs/design-system.md` and uses the supplied `docs/fail_sounds/` assets. Stock-on-hand tracking, multi-user accounts, and direct scanner hardware integration are outside this feature; scanners provide keyboard input.
