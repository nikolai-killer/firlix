---
description: "Implementation tasks for the bilingual language switch"
---

# Tasks: Bilingual Language Switch

**Input**: Design documents from `specs/002-bilingual-language-switch/`

**Prerequisites**: `plan.md`, `spec.md`, `data-model.md`, `research.md`, `contracts/language-and-error-messages.md`

**Tests**: Focused frontend, backend, and end-to-end test tasks are included because `plan.md` and the project constitution require localization verification in both languages.

**Organization**: Tasks are grouped by user story. Shared locale infrastructure is established before either story.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Add the typed bilingual presentation resources used throughout the existing application.

- [X] T001 Create typed German and English message catalogs with matching keys, interpolation types, and `de-DE`/`en-GB` display formatters in `frontend/src/i18n/catalogs.ts` and `frontend/src/i18n/formatters.ts`; follow `data-model.md` — `Active Language Selection.code` and `Active Language Selection.formatting locale`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Establish one visit-scoped locale source shared by every frontend view and API request.

- [X] T002 Implement the in-memory locale provider and translation hook in `frontend/src/i18n/LocaleContext.tsx`, wrap `AuthenticatedApp` in `frontend/src/App.tsx`, and set the initial document language in `frontend/index.html`; initialize to German and do not persist the selection, following `data-model.md` — `Active Language Selection.Default`, `Active Language Selection.Lifetime`, and `Active Language Selection.Persistence`.
- [X] T003 Send the current locale on every JSON and blob request and use localized frontend fallbacks for network/API configuration failures in `frontend/src/api/client.ts` and `frontend/src/i18n/localeRuntime.ts`.
- [X] T004 Add request-locale resolution with German fallback for missing or unsupported values in `backend/app/core/localization.py` and connect it to request error handling in `backend/app/core/errors.py` without changing response fields or machine codes.

**Checkpoint**: The app has a German-first visit-scoped locale source, a typed catalog, and a locale-aware API boundary; user-story work can proceed.

---

## Phase 3: User Story 1 — Use the application in German by default (Priority: P1) 🎯 MVP

**Goal**: Show complete German application-generated copy on sign-in and the primary inventory views, while maintaining equivalent English catalog entries and localized API messages.

**Independent Test**: Start with a fresh application visit and verify German is active on sign-in and all primary inventory views, including navigation, labels, validation, API errors, import-row reasons, status messages, and help text. Verify both catalogs resolve every visible message key and the business data/import-export structures remain unchanged.

### Tests for User Story 1

- [X] T005 [P] [US1] Add tests for German initial locale, matching German/English catalog keys, interpolation, and locale-aware date/number formatting in `frontend/src/i18n/LocaleContext.test.tsx`.
- [X] T006 [P] [US1] Add API error localization tests for German, English, missing locale, and unsupported locale responses in `backend/tests/unit/test_error_localization.py`.
- [X] T007 [P] [US1] Add import preview/commit tests that verify localized row reasons while preserving imported values and response structure in `backend/tests/integration/test_catalog_imports.py`.
- [X] T008 [P] [US1] Update existing locale-sensitive test expectations to assert German by default or explicitly select English in `frontend/src/App.test.tsx`, `frontend/src/features/auth/AuthPage.test.tsx`, `frontend/src/features/catalog/CatalogPage.test.tsx`, `frontend/src/features/catalog/ImportPanel.test.tsx`, `frontend/src/features/scanning/Scanner.test.tsx`, `frontend/src/features/sessions/ItemSummary.test.tsx`, `frontend/src/features/sessions/RecentScans.test.tsx`, `frontend/src/features/sessions/SessionChooser.test.tsx`, `frontend/src/features/sessions/SessionReview.test.tsx`, `frontend/src/features/settings/NotFoundSoundSetting.test.tsx`, and `frontend/src/api/client.test.ts`.

### Implementation for User Story 1

- [X] T009 [P] [US1] Replace hard-coded application-generated copy with translation keys for sign-in, auth checking/failure, and the authenticated shell, including navigation, session labels, and scan-page headings in `frontend/src/features/auth/AuthPage.tsx`, `frontend/src/app/AuthenticatedApp.tsx`, and `frontend/src/app/AppShell.tsx`.
- [X] T010 [P] [US1] Localize catalog, supplier, item, and import interface labels, validation, help, status, and error copy in `frontend/src/features/catalog/CatalogPage.tsx`, `frontend/src/features/catalog/CompanyForm.tsx`, `frontend/src/features/catalog/ImportPanel.tsx`, and `frontend/src/features/catalog/ItemTable.tsx`.
- [X] T011 [P] [US1] Localize scanning, session, summary, and sound-setting interface copy and use the active-locale formatters for displayed dates and numbers in `frontend/src/features/scanning/Scanner.tsx`, `frontend/src/features/scanning/soundOptions.ts`, `frontend/src/features/sessions/ItemSummary.tsx`, `frontend/src/features/sessions/RecentScans.tsx`, `frontend/src/features/sessions/SessionChooser.tsx`, `frontend/src/features/sessions/SessionReview.tsx`, and `frontend/src/features/settings/NotFoundSoundSetting.tsx`.
- [X] T012 [US1] Localize all user-visible backend errors, request-validation messages, import parsing/preview/commit reasons, and domain-error messages using the request locale in `backend/app/core/errors.py`, `backend/app/core/auth.py`, `backend/app/api/v1/auth.py`, `backend/app/services/auth.py`, `backend/app/services/catalog.py`, `backend/app/services/import_parser.py`, `backend/app/services/imports.py`, `backend/app/services/preferences.py`, `backend/app/services/scanning.py`, `backend/app/services/session_summaries.py`, and `backend/app/services/sessions.py`; preserve response codes, data, and file formats.

**Checkpoint**: With no language switch yet, a fresh visit shows German throughout; both catalogs and server-provided messages are ready in German and English, and inventory data remains unchanged.

---

## Phase 4: User Story 2 — Switch the interface language (Priority: P1)

**Goal**: Let the operator change between Deutsch and English from every application state, without losing form values, the current view, or active session context; keep the choice only for the current visit.

**Independent Test**: From sign-in and an authenticated inventory view, operate the switch by keyboard and select each language. Confirm the current view, entered values, and session remain intact, English remains selected across in-app navigation, the document language updates, and a fresh visit starts in German.

### Tests for User Story 2

- [X] T013 [P] [US2] Add component tests for the switch's accessible name, keyboard operation, and selected-state indication in `frontend/src/components/LanguageSwitch.test.tsx`.
- [X] T014 [P] [US2] Extend the live-stack journey to verify German on a fresh visit, switch to English, retain form/session context while switching and navigating, and return to German in a fresh visit in `tests/e2e/test_inventory_workflow.py`.

### Implementation for User Story 2

- [X] T015 [P] [US2] Implement a reusable Deutsch/English switch with accessible selected-state semantics and responsive top-right styling in `frontend/src/components/LanguageSwitch.tsx` and `frontend/src/styles/tokens.css`.
- [X] T016 [US2] Place and wire the shared switch to the root locale provider on sign-in, checking/failure, and authenticated views in `frontend/src/features/auth/AuthPage.tsx`, `frontend/src/app/AuthenticatedApp.tsx`, and `frontend/src/app/AppShell.tsx`; keep the view mounted during locale changes so local form and session state is preserved.

**Checkpoint**: Operators can change the language on every view, continue their current work, and rely on German as the default for each new visit.

---

## Phase 5: Polish & Cross-Cutting Validation

**Purpose**: Validate the integrated feature against the documented verification workflow.

- [ ] T017 Run the frontend tests/build, backend unit/integration tests, and configured live-stack journey documented in `specs/002-bilingual-language-switch/quickstart.md`; resolve any localization, responsive-layout, or data-preservation failures in the affected source and test files.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 establishes shared typed catalogs and formatters.
- **Foundational (Phase 2)**: T002–T004 depend on T001 and block both user stories.
- **User Story 1 (Phase 3)**: Depends on Phase 2; delivers the German-first bilingual experience and localized API messages.
- **User Story 2 (Phase 4)**: Depends on Phase 2 and the bilingual screens/messages from User Story 1; adds the visible language control and verifies in-visit switching.
- **Polish (Phase 5)**: Depends on the desired user stories being complete.

### User Story Dependencies

- **User Story 1 (P1)**: Starts after Phase 2; no dependency on another story. It is the MVP scope.
- **User Story 2 (P1)**: Starts after User Story 1 because changing the selected locale must switch already-localized views and API messages.

### Within Each User Story

- Story test tasks precede their implementation tasks.
- Frontend view groups in US1 can be implemented in parallel after the catalogs and locale provider are ready; backend message localization is independent of those frontend groups.
- US2 switch component work can proceed in parallel with its isolated component and end-to-end tests; mounting the switch depends on the component and completed bilingual views.

### Parallel Opportunities

- **US1 tests**: T005, T006, T007, and T008 target separate test modules and can be prepared in parallel.
- **US1 implementation**: T009, T010, T011, and T012 target separate view/service areas and can be implemented in parallel after the shared foundations.
- **US2 tests**: T013 and T014 target separate files and can be prepared in parallel.
- **US2 implementation**: T015 can run in parallel with test authoring; T016 follows T015.

---

## Parallel Example: User Story 1

```text
After Phase 2 completes, parallelize:
Task T009: Localize sign-in, auth status, and application shell in frontend auth/app files
Task T010: Localize catalog and import views in frontend/src/features/catalog/
Task T011: Localize scan, session, and settings views in frontend/src/features/
Task T012: Localize backend API and import messages in backend/app/
```

## Parallel Example: User Story 2

```text
Parallelize the independent checks and switch component:
Task T013: Test switch accessibility and selected state in frontend/src/components/LanguageSwitch.test.tsx
Task T014: Extend language-switch journey in tests/e2e/test_inventory_workflow.py
Task T015: Implement reusable switch and responsive styling in frontend/src/components/LanguageSwitch.tsx and frontend/src/styles/tokens.css
Then complete T016 to mount the switch across all app states.
```

## Implementation Strategy

### MVP First (User Story 1)

1. Complete Phase 1 and Phase 2 to establish typed catalogs, German-first visit state, and locale-aware API requests.
2. Complete User Story 1 to localize every sign-in and primary inventory surface and API-generated message.
3. Run the focused frontend/backend checks and verify the independent-test criteria for US1.
4. Stop for an MVP review: the application is German-first and its interface copy is available in both supported languages.

### Incremental Delivery

1. Deliver US1 as the German-first bilingual foundation.
2. Add US2's switch and verify that switching preserves work and remains active during the current visit.
3. Complete the live-stack and responsive validation before release.

### Notes

- `[P]` marks tasks that touch independent files and can be completed concurrently after their prerequisites.
- `[US1]` and `[US2]` map tasks to the user stories in `spec.md`.
- Locale changes must affect presentation only; preserve user-entered values, inventory records, scan history, and import/export structures.
