---
description: "Actionable task list for Inventory Session Scanning"
---

# Tasks: Inventory Session Scanning

**Input**: Design documents from `specs/001-inventory-session-scanning/`

**Prerequisites**: `plan.md`, `spec.md`, `data-model.md`, `contracts/api.md`, `research.md`, and `quickstart.md`

**Tests**: Included because the specification, constitution, implementation plan, and quickstart require focused verification of critical behavior and cross-service boundaries.

**Organization**: Tasks are grouped by the four prioritized user stories so that each story can be implemented and validated as an increment.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: The task can run in parallel with other marked tasks in its phase because it uses distinct files and has no unfinished-task dependency.
- **[Story]**: User-story label for story-phase tasks; setup, foundational, and polish tasks have no story label.
- All task descriptions identify the files to create or modify.

## Path Conventions

- Backend: `backend/app/`, `backend/alembic/`, `backend/tests/`
- Frontend: `frontend/src/`
- Deployment: repository-root `compose.yaml`, `.env.example`, and `.gitignore`
- Cross-service browser checks: `tests/e2e/`

---

## Phase 1: Setup

**Purpose**: Establish the root deployment and frontend/backend project skeletons from the implementation plan.

- [X] T001 Create the root `compose.yaml` with `web`, `api`, and private `db` services, PostgreSQL 17 named-volume persistence, database health-gated API startup, migration-before-serving startup, and loopback-only local web/API ports; add safe required-variable examples to `.env.example` and ignore populated `.env` files in `.gitignore`.
- [X] T002 [P] Initialize the FastAPI project, pinned runtime dependencies, Docker build, Alembic configuration, and application package in `backend/pyproject.toml`, `backend/Dockerfile`, `backend/alembic.ini`, and `backend/app/main.py`.
- [X] T003 [P] Initialize the React/TypeScript/Vite project, pinned npm dependencies, static-web Docker build, and test scripts in `frontend/package.json`, `frontend/package-lock.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/Dockerfile`, and `frontend/index.html`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Implement configuration, persistence, common API boundaries, and test support required by every story.

- [X] T004 Implement typed runtime settings loading and validation in `backend/app/core/config.py` for the database URL, operator username/password hash, session signing key, and public frontend/API URLs; require explicit production values, reject malformed or missing authentication settings, and never supply a default credential. Canonical configuration fields: `data-model.md` — `Operator Configuration.OPERATOR_USERNAME`, `Operator Configuration.OPERATOR_PASSWORD_HASH`, `Operator Configuration.SESSION_SIGNING_KEY`, `Operator Configuration.PUBLIC_FRONTEND_URL`, and `Operator Configuration.PUBLIC_API_URL`.
- [X] T005 Implement SQLAlchemy engine/session lifecycle, transaction helpers, PostgreSQL readiness, and Alembic environment wiring in `backend/app/db/engine.py`, `backend/app/db/readiness.py`, `backend/app/db/__init__.py`, and `backend/alembic/env.py`.
- [X] T006 Implement the shared FastAPI router, health endpoints, consistent error envelope, exact-origin credentialed CORS, configured API-host validation, trusted Coolify proxy handling, and startup migration/readiness lifecycle in `backend/app/api/router.py`, `backend/app/api/health.py`, `backend/app/core/errors.py`, `backend/app/core/security_boundary.py`, and `backend/app/main.py`.
- [X] T007 [P] Create shared backend and frontend test fixtures, database override/cleanup support, and frontend test setup in `backend/tests/conftest.py`, `backend/tests/factories.py`, and `frontend/src/test/setup.ts`.
- [X] T008 Implement SQLAlchemy entities and the initial PostgreSQL migration, including field types, nullability, checks, foreign keys, indexes, unique constraints, and singleton preference constraint, in `backend/app/models/auth.py`, `backend/app/models/catalog.py`, `backend/app/models/inventory.py`, `backend/app/models/preferences.py`, `backend/app/models/__init__.py`, and `backend/alembic/versions/0001_initial_schema.py`. Use the canonical field definitions in `data-model.md`: `Login Session.id`, `Login Session.token_hash`, `Login Session.issued_at`, `Login Session.expires_at`, `Login Session.revoked_at`; `Company.id`, `Company.name`, `Company.discount_percent`, `Company.priority`, `Company.is_active`, `Company.created_at`, `Company.updated_at`; `Catalog Item.id`, `Catalog Item.company_id`, `Catalog Item.article_number`, `Catalog Item.description`, `Catalog Item.ean`, `Catalog Item.netto_price`, `Catalog Item.is_active`, `Catalog Item.created_at`, `Catalog Item.updated_at`; `Inventory Session.id`, `Inventory Session.name`, `Inventory Session.created_at`, `Inventory Session.updated_at`; `Scan Record.id`, `Scan Record.session_id`, `Scan Record.client_request_id`, `Scan Record.scanned_ean`, `Scan Record.scanned_at`, `Scan Record.status`, `Scan Record.catalog_item_id`, `Scan Record.company_name_at_scan`, `Scan Record.article_number_at_scan`, `Scan Record.description_at_scan`, `Scan Record.ean_at_scan`, `Scan Record.netto_price_at_scan`, `Scan Record.discount_percent_at_scan`, `Scan Record.unit_price_at_scan`; and `Not-Found Sound Preference.id`, `Not-Found Sound Preference.sound_key`, `Not-Found Sound Preference.updated_at`.

**Checkpoint**: Root Compose structure, runtime configuration, API boundary, database foundation, schema migration, and test harness are ready before story implementation.

---

## Phase 3: User Story 1 - Sign in and open a named session (Priority: P1) 🎯 MVP

**Goal**: Authenticate the single configured operator, create named persistent inventory sessions, and list/reopen sessions.

**Independent Test**: With explicitly configured test credentials and a test database, verify valid and invalid login behavior, fail-closed missing configuration, nonblank session creation, persisted session listing, and selection of an existing session after logout/login.

### Tests for User Story 1

- [X] T009 [P] [US1] Add API integration tests for valid/invalid login, fail-closed auth configuration, cookie/session restoration, CSRF-protected logout, and session create/list/read validation in `backend/tests/integration/test_auth_sessions.py`.
- [X] T010 [P] [US1] Add frontend interaction tests for sign-in errors, authenticated-route guarding, blank session-name feedback, and create/resume session selection in `frontend/src/features/auth/AuthPage.test.tsx` and `frontend/src/features/sessions/SessionChooser.test.tsx`.

### Implementation for User Story 1

- [X] T011 [US1] Implement Argon2id credential verification, login-attempt rate limiting, opaque random server-side login sessions, token-hash persistence, secure host-only cookie issuance, CSRF token validation, session restoration, and logout revocation in `backend/app/core/auth.py`, `backend/app/services/auth.py`, `backend/app/api/v1/auth.py`, and `backend/app/schemas/auth.py`.
- [X] T012 [US1] Implement inventory-session create/list/read services and authenticated API routes; trim names and reject blank names while returning creation timestamps and summary counts in `backend/app/services/sessions.py`, `backend/app/api/v1/session_routes.py`, and `backend/app/schemas/sessions.py`.
- [X] T013 [US1] Implement the authentication guard, sign-in form, and session chooser with create/resume actions and accessible validation feedback in `frontend/src/app/AuthenticatedApp.tsx`, `frontend/src/features/auth/AuthPage.tsx`, `frontend/src/features/sessions/SessionChooser.tsx`, and `frontend/src/features/sessions/sessionApi.ts`.

**Checkpoint**: The operator can authenticate, create a named session, and reopen a persisted session without exposing private data while unauthenticated.

---

## Phase 4: User Story 2 - Scan and review session items (Priority: P1)

**Goal**: Capture every Enter-terminated EAN once, resolve it by company priority, preserve scan-time values, show activity and summaries, and play the selected unmatched-scan sound.

**Independent Test**: Use an authenticated test session and seeded catalog fixtures to scan known, repeated, unknown, ambiguous, and differently priced items; verify scan order, idempotency, summaries, sound selection, and explicit not-saved behavior during database failure.

### Tests for User Story 2

- [X] T014 [P] [US2] Add unit and API/database integration tests for exact EAN lookup, lowest-priority selection, tied priority ambiguity, idempotent request IDs, immutable scan snapshots, derived counts/totals/“Varies”, ordering, and no persistence or queue on database failure in `backend/tests/unit/test_scan_resolution.py` and `backend/tests/integration/test_scans.py`.
- [X] T015 [P] [US2] Add frontend tests for Enter-based serial scanner submissions, preserved leading zeroes, rapid scan ordering, visible 503 rescan feedback, newest-first activity, alphabetical item summaries, and sound selection/playback in `frontend/src/features/scanning/Scanner.test.tsx` and `frontend/src/features/sessions/ItemSummary.test.tsx`.

### Implementation for User Story 2

- [X] T016 [US2] Implement transactional scan resolution, client-request idempotency, scan-time company/item/price snapshots, Decimal discount calculation with cent rounding, and session summary aggregation from recorded scan prices in `backend/app/services/scanning.py` and `backend/app/services/session_summaries.py`; use `data-model.md` canonical definitions for `Scan Record.client_request_id`, `Scan Record.scanned_ean`, `Scan Record.status`, `Scan Record.unit_price_at_scan`, `Company.discount_percent`, `Company.priority`, `Catalog Item.ean`, and `Catalog Item.netto_price`.
- [X] T017 [US2] Implement authenticated scan submission, recent-activity, and alphabetical item-summary API routes with the contract response/error shapes and a 503 response that makes no scan record when persistence is unavailable in `backend/app/api/v1/scan_routes.py`, `backend/app/api/v1/item_summary_routes.py`, and `backend/app/schemas/scans.py`.
- [X] T018 [US2] Implement persistent not-found sound preference read/update endpoints restricted to supplied sound identifiers in `backend/app/services/preferences.py`, `backend/app/api/v1/preferences.py`, and `backend/app/schemas/preferences.py`.
- [X] T019 [US2] Implement the focused scanner input, serial request handling, scan feedback, recent activity, item summary, and sound preference control in `frontend/src/features/scanning/Scanner.tsx`, `frontend/src/features/scanning/scanApi.ts`, `frontend/src/features/sessions/RecentScans.tsx`, `frontend/src/features/sessions/ItemSummary.tsx`, and `frontend/src/features/settings/NotFoundSoundSetting.tsx`.
- [X] T020 [US2] Implement an allowlisted sound registry and playback helper using the supplied audio files in `docs/fail_sounds/` from `frontend/src/features/scanning/soundPlayer.ts` and `frontend/src/features/scanning/soundOptions.ts`; play only after an unmatched scan result and apply preference changes to subsequent scans.

**Checkpoint**: With an active session and catalog data, scans persist exactly once, unmatched/ambiguous results do not alter matched totals, and the operator can review accurate activity and item summaries.

---

## Phase 5: User Story 3 - Import and manage the supplier catalog (Priority: P2)

**Goal**: Manage company terms and item records, preview/import the supplied German semicolon-delimited format, and report every rejected row.

**Independent Test**: Create a company, preview and commit a valid/malformed mixed file, verify every row outcome and discount/priority validation, edit/deactivate records, and confirm uniqueness rules and future lookup changes.

### Tests for User Story 3

- [X] T021 [P] [US3] Add unit tests for UTF-8/BOM semicolon CSV parsing, exact required headers, row widths, empty fields, Decimal prices, duplicate rows, same-company EAN conflicts, and 1,000-row outcome completeness in `backend/tests/unit/test_import_parser.py`.
- [X] T022 [P] [US3] Add API/database integration tests for company and item CRUD, discount/priority validation, preview without writes, transactional valid-row commit, upsert rules, conflict reporting, and deactivation preserving session history in `backend/tests/integration/test_catalog_imports.py`.
- [X] T023 [P] [US3] Add frontend tests for company selection/terms, import preview and per-row errors, commit results, and item/company management feedback in `frontend/src/features/catalog/CatalogPage.test.tsx` and `frontend/src/features/catalog/ImportPanel.test.tsx`.

### Implementation for User Story 3

- [X] T024 [US3] Implement robust semicolon CSV parsing and row validation for the required German headers, preserving article numbers/EANs as strings and prices as Decimal, with preview results identifying each accepted/rejected line in `backend/app/services/import_parser.py` and `backend/app/schemas/imports.py`.
- [X] T025 [US3] Implement company/item list, create, update, and deactivate services and routes; enforce finite priority, 0–100 discount, within-company article/EAN uniqueness, and immutable historical scan snapshots in `backend/app/services/catalog.py`, `backend/app/api/v1/company_routes.py`, `backend/app/api/v1/item_routes.py`, and `backend/app/schemas/catalog.py`.
- [X] T026 [US3] Implement authenticated import preview and commit routes that revalidate rows, upsert by company/article number, reject same-company EAN conflicts, apply valid rows in one transaction, and roll back on systemic database failure in `backend/app/services/imports.py` and `backend/app/api/v1/import_routes.py`.
- [X] T027 [US3] Implement responsive company/item management and import preview/commit workflows with row-level outcomes and correction feedback in `frontend/src/features/catalog/CatalogPage.tsx`, `frontend/src/features/catalog/CompanyForm.tsx`, `frontend/src/features/catalog/ItemTable.tsx`, and `frontend/src/features/catalog/ImportPanel.tsx`.

**Checkpoint**: The operator can maintain company/catalog data and import mixed-validity supplier files without silent data loss or invalid catalog records.

---

## Phase 6: User Story 4 - Reopen, review, and export a session (Priority: P2)

**Goal**: Review saved session history and download a session-scoped CSV whose rows and totals match the visible summary.

**Independent Test**: Resume a seeded session containing matched, repeated, variable-price, and unmatched scans; verify history and summary restoration and compare the downloaded semicolon CSV with the session summary, including the empty-session header case.

### Tests for User Story 4

- [X] T028 [P] [US4] Add API integration tests for session-scoped history/summary restoration, alphabetical CSV output, semicolon quoting, fixed two-decimal amounts, “Varies” unit prices, spreadsheet-formula escaping, and empty-session headers in `backend/tests/integration/test_session_export.py`.
- [X] T029 [P] [US4] Add frontend tests for opening saved session history, viewing the all-items summary, and initiating the selected session's CSV download in `frontend/src/features/sessions/SessionReview.test.tsx`.

### Implementation for User Story 4

- [X] T030 [US4] Implement session-scoped CSV generation from the same derived aggregation used by the item view, including UTF-8 semicolon formatting, formula-triggering text-cell escaping, stable monetary formatting, and headers for empty sessions in `backend/app/services/session_export.py` and `backend/app/api/v1/export_routes.py`.
- [X] T031 [US4] Implement saved-session history/review navigation and a session-specific CSV download action, preserving the current session context and showing clear export errors in `frontend/src/features/sessions/SessionReview.tsx`, `frontend/src/features/sessions/sessionApi.ts`, and `frontend/src/features/sessions/SessionChooser.tsx`.

**Checkpoint**: A resumed session's activity, counts, prices, and export are consistent and scoped only to that session.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Verify the complete deployment and user journey, apply the documented product direction, and finalize runnable instructions.

- [X] T032 [P] Implement the authenticated cross-service Playwright journey covering login, session creation, catalog import, sequential scans, review, sound feedback, export, and resume in `tests/e2e/test_inventory_workflow.py`.
- [X] T033 [P] Add a Compose smoke-check script that validates Compose configuration, starts the root stack, waits for API readiness, verifies PostgreSQL persistence across API restart, and tears down without deleting the named volume in `tests/e2e/compose_smoke.sh`.
- [X] T034 Apply the restrained responsive visual system, accessible labels/focus/live feedback, and keyboard interaction guidance from `docs/design-system.md` to `frontend/src/app/AppShell.tsx`, `frontend/src/components/Button.tsx`, `frontend/src/components/FormField.tsx`, and `frontend/src/styles/tokens.css`.
- [X] T035 Update `specs/001-inventory-session-scanning/quickstart.md` with the implemented password-hash utility, exact local configuration, Compose startup, backend/frontend test commands, Playwright command, and Coolify readiness/CORS verification steps.
- [X] T036 Run the documented Compose configuration check, backend/frontend test suites, cross-service browser workflow, and smoke-check script; record any environment-dependent Coolify checks that cannot run locally in `specs/001-inventory-session-scanning/quickstart.md`. **Completed 2026-12-19:** Compose config, 58 backend tests, 26 frontend tests plus typecheck/build, the full browser journey, and the persistence smoke check passed. Disambiguated the sound-setting and supplier-file browser locators. Coolify deployment checks are recorded as environment-dependent in the quickstart.

### Functional issues found during final validation

- **ISSUE-001 — Authenticated scanning and not-found sound preferences failed in the live stack; fixed.** Authentication now uses a dedicated database session, separate from the endpoint operation session, so service transaction boundaries remain available. Logout now passes the authenticated session ID and reloads it in the operation session rather than attaching an ORM object from the auth session. A regression test exercises real cookie authentication, preference read/update, and a persisted scan.
- **ISSUE-002 — Compose interpolation corrupted unquoted Argon2id hashes from `.env`; fixed in setup documentation.** Generated hashes contain `$`, which Compose interpreted as variable syntax. `quickstart.md` and `.env.example` now direct operators to wrap the hash in literal single quotes; the live-stack login verified the corrected configuration.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001–T003 establish the deployment and application skeletons. T002 and T003 can run in parallel after the root deployment contract is understood.
- **Foundational (Phase 2)**: Depends on Setup. T004–T008 provide configuration, persistence, API boundaries, complete schema, and test support; all user stories depend on this phase.
- **User Stories (Phase 3+)**: Begin after the foundation. Follow the listed priority order for delivery; US1 and US3 implementation can proceed in parallel after the foundation, while US2 can be developed/tested with seeded session/catalog fixtures.
- **Polish (Phase 7)**: Depends on the desired user stories being implemented; the full browser journey requires US1, US2, and US3, and session export verification requires US4.

### User Story Dependencies

- **US1 (P1)**: Depends only on the foundational phase. It is the MVP authentication and named-session increment.
- **US2 (P1)**: Depends on the foundational schema and session context. Its independent tests use seeded catalog/session fixtures; end-to-end operator use also needs US1 and catalog data from US3.
- **US3 (P2)**: Depends only on the foundational phase and can be implemented independently of the scan UI; it supplies operator-managed catalog data for integrated scanning.
- **US4 (P2)**: Depends on persisted sessions and scan summaries from US1/US2; it can use seeded data for independent export tests.

### Within Each User Story

- Story tests are created before their implementation tasks and should demonstrate the required behavior.
- Database models/schema are provided in the foundational phase; story-specific services precede routes or UI integration.
- UI tasks consume the documented `contracts/api.md` request/response shapes.
- Complete the checkpoint's independent test before moving to integrated end-to-end verification.

### Parallel Opportunities

- T002 and T003 can run in parallel after T001 establishes the root deployment contract.
- T007 can run independently of database schema implementation; T008 follows the database foundation in T005.
- Story test tasks marked `[P]` use separate files and can be implemented concurrently.
- After the foundation, US1 and US3 can be implemented by separate contributors. US2 service/UI work can also proceed against seeded fixtures and the shared contract; US4 tests can be prepared against fixtures while scan implementation is underway.
- US1, US2, and US3 frontend/backend tasks marked `[P]` can run concurrently only where they do not modify the same files; keep session route/UI integration assigned to one task owner at a time.

---

## Parallel Example: User Story 1

```text
Task: T009 backend auth/session API integration tests in backend/tests/integration/test_auth_sessions.py
Task: T010 frontend auth/session chooser interaction tests in frontend/src/features/auth/AuthPage.test.tsx and frontend/src/features/sessions/SessionChooser.test.tsx
```

## Parallel Example: User Story 3

```text
Task: T021 import parser unit tests in backend/tests/unit/test_import_parser.py
Task: T022 catalog/import API integration tests in backend/tests/integration/test_catalog_imports.py
Task: T023 catalog/import UI interaction tests in frontend/src/features/catalog/CatalogPage.test.tsx and frontend/src/features/catalog/ImportPanel.test.tsx
```

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Setup and Foundational phases.
2. Complete US1 authentication and named persistent sessions.
3. Validate login denial/fail-closed configuration and create/resume behavior independently.
4. Stop at the US1 checkpoint for an MVP authentication/session shell; scanning becomes usable after US2 and catalog data is supplied or imported through US3.

### Incremental Delivery

1. Complete Setup + Foundational → deployable service skeleton and schema.
2. Add US1 → authenticate and create/resume sessions.
3. Add US2 → scan, resolve, and review inventory events using seeded catalog data.
4. Add US3 → operator-managed supplier catalog and imports for complete scanner workflow.
5. Add US4 → session review and CSV export.
6. Complete Polish checks and verify the complete workflow and deployment boundary.

### Parallel Team Strategy

1. Complete root setup and the shared database/API foundation together.
2. After the foundation, assign US1 and US3 to separate contributors; develop US2 against the contract and seeded fixtures.
3. Add US4 once the summary contract is stable, then run the integrated browser and Compose checks.

## Notes

- `[P]` marks work on separate files without dependencies on incomplete tasks.
- Story labels map directly to the priorities and scenarios in `spec.md`.
- The database schema task cites the canonical `data-model.md` fields; business logic must preserve those definitions rather than duplicating or weakening field constraints.
- Keep scan persistence atomic, make database-unavailable scans visibly not saved and never queued, and derive UI/export totals from scan-time price snapshots.
- No multi-user authentication, stock-on-hand adjustments, offline queue, public PostgreSQL route, or competing public proxy is introduced.
