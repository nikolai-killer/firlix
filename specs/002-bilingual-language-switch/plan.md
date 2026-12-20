# Implementation Plan: Bilingual Language Switch

**Branch**: `002-bilingual-language-switch` | **Date**: 2026-12-20 | **Spec**: [spec.md](./spec.md)

## Summary

Add complete German and English interface support to the existing React inventory application. German is the default at the start of every new visit; a top-right switch changes the active language and keeps it for in-app navigation during that visit. Use an in-memory React locale context, typed translation catalogs, and localized display formatting without storing a language preference or changing business data and import/export formats. Pass the active locale to the FastAPI service so user-visible API errors and import-row reasons are localized as well.

## Technical Context

**Language/Version**: TypeScript 5.8.3 and React 19.1.1 (frontend); Python >=3.13,<3.14 (API)

**Primary Dependencies**: React 19.1.1, React DOM 19.1.1, Vite 6.4.6, FastAPI 0.115.12; no new runtime dependency is planned.

**Storage**: No language preference storage. The active locale exists in frontend memory for the current application visit. Existing PostgreSQL storage for inventory and the not-found sound preference is unchanged.

**Testing**: Vitest 5.1.2 with React Testing Library 16.3.0; pytest 8.3.5 for API localization; existing Playwright 1.51.0 live-stack journey for end-to-end validation.

**Target Platform**: Browser-based single-page application served by the existing Nginx web container; FastAPI API and PostgreSQL remain on the existing Docker Compose deployment.

**Project Type**: Full-stack web application (React/TypeScript frontend and Python/FastAPI backend).

**Performance Goals**: Changing languages updates the current view without navigation, data loss, or a reload. The specification sets no numeric latency target; avoid a network round-trip for client-owned interface text.

**Constraints**: Support German and English only; start each new visit in German; retain the selection only across in-app navigation during that visit. Provide the switch in the top-right area on sign-in, loading, failure, and authenticated views. Preserve accessible operation and responsive layout. Do not alter stored inventory values or established import/export file structures.

**Scale/Scope**: One configured operator, two locales, and the existing sign-in, scan, session, catalog, import, export, and settings surfaces. Localize frontend copy and user-visible API errors; add no service, database entity, or persisted preference.

## Constitution Check

| Principle / constraint | Gate | Result |
|---|---|---|
| I. Inventory-Centered Product | Localization does not change toy/book inventory scope or workflows. | PASS |
| II. Inventory Integrity | Locale changes affect presentation only; inventory values and scan records remain unchanged. | PASS |
| III. Single-Operator Access | Authentication and the single configured credential pair are unchanged. | PASS |
| IV. Proportionate Verification | Add focused German/English UI, API-message, and default-language tests; update the existing browser journey. | PASS |
| V. Simple Deployment | Reuse the existing Compose services; add no runtime service or database migration. | PASS |
| VI. German-First Localization | Cover user-facing interface and API messages in German and English; default to German on each new visit. | PASS |

**Post-design recheck**: PASS. The design adds no persistent language preference, database migration, or deployment service; all localized API messages use the active request locale, and focused tests verify both languages and the German default.

## Project Structure

### Documentation (this feature)

```text
specs/002-bilingual-language-switch/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/
    └── language-and-error-messages.md
```

### Source Code (repository root)

```text
frontend/
├── index.html                         # Initial document language
└── src/
    ├── App.tsx                        # Locale provider boundary
    ├── app/
    │   ├── AppShell.tsx               # Authenticated top bar and switch
    │   └── AuthenticatedApp.tsx       # Auth/loading/failure/workspace copy
    ├── components/                    # Shared language switch and UI primitives
    ├── i18n/                          # New locale context, catalogs, and formatters
    ├── features/
    │   ├── auth/                      # Sign-in copy and control placement
    │   ├── catalog/                   # Catalog and import copy
    │   ├── scanning/                  # Scanner and feedback copy
    │   ├── sessions/                  # Session, review, and summary copy
    │   └── settings/                  # Sound-setting copy
    ├── styles/tokens.css              # Responsive top-right control layout
    └── **/*.test.tsx                  # Existing component tests plus locale cases
backend/
├── app/core/errors.py                 # Localized API error responses
├── app/api/v1/                        # Locale-aware API request handling
├── app/services/                      # Localized validation/import reasons
└── tests/                              # API localization coverage

tests/e2e/test_inventory_workflow.py   # Assert German default, then exercise English UI
```

**Structure Decision**: Keep the existing full-stack monorepo and place locale state/catalogs in the frontend. Extend the existing FastAPI error presentation boundary to honor the current request locale; do not add a backend language preference or database migration. Existing colocated Vitest tests, backend pytest suites, and the live-stack Playwright test provide the validation structure.
