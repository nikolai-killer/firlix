# Implementation Plan: Inventory Session Scanning

**Branch**: `001-inventory-session-scanning` (feature identifier; current Git branch: `main`) | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

## Summary

Build a browser-based, single-operator inventory scanner with a React and TypeScript interface, a FastAPI JSON API, and PostgreSQL persistence. The user selected this stack. A root `compose.yaml` will start the static web service, API, and database together. Coolify will provide HTTPS routing for the configurable frontend URL `https://firlix.killer-co.com` and the separate API URL `https://api.firlix.killer-co.com`. The API is publicly reachable only through its Coolify-managed domain; PostgreSQL remains private. Because frontend and API are different origins, the browser uses credentialed CORS restricted to the exact frontend origin, with runtime-configured public URLs rather than hardcoded or secret build-time values.

## Technical Context

**Language/Version**: TypeScript 5.x on Node.js 24 LTS; Python 3.13

**Primary Dependencies**: React with Vite; FastAPI and Pydantic; SQLAlchemy 2 and Alembic; psycopg; `pwdlib` with Argon2; PostgreSQL 17; pytest, Vitest/React Testing Library, and a focused Playwright end-to-end check

**Storage**: PostgreSQL 17 in a named Docker volume; immutable scan-time item/company/price snapshots preserve session history

**Testing**: pytest unit and API/database integration tests; Vitest/React Testing Library for scanner and view interactions; one cross-service browser flow; Docker Compose configuration and health/readiness smoke checks

**Target Platform**: Linux containers managed by Coolify; current desktop and tablet browsers, including keyboard-wedge EAN scanners

**Project Type**: Browser web application with a React SPA, FastAPI service, and relational database

**Performance Goals**: Meet the specification's scan-result target (95% within 2 seconds for available catalog lookups), process rapid sequential scans without dropping or reordering them, and validate a 1,000-row mixed-validity import with a result for every row.

**Constraints**: All application services MUST be defined in one repository-root `compose.yaml`; deployment MUST start them together and persist database data. Coolify is the only public ingress and TLS terminator. `PUBLIC_FRONTEND_URL` and `PUBLIC_API_URL` are separate runtime settings for `https://firlix.killer-co.com` and `https://api.firlix.killer-co.com`; the API MUST allow credentialed browser requests only from the exact configured frontend origin. These public URLs are not secrets and MUST NOT be hardcoded into frontend build assets. The API MUST fail a scan visibly and without queuing it when database persistence is unavailable. Authentication MUST use one explicit configured operator credential, with no repository or production default secret. Import/export uses the specified semicolon-delimited German columns and EUR prices.

**Scale/Scope**: One configured operator and a small-store catalog; test at least 1,000 imported rows and 100 sequential valid scans. No multi-user, stock-on-hand adjustment, offline queue, scanner hardware API, or horizontal-scaling requirement.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Initial Gate

- **I. Inventory-Centered Product — PASS**: Catalog and session workflows remain category-neutral and support the store's book and toy products.
- **II. Inventory Integrity — PASS**: Successful scans are persisted as individual events; summaries derive counts and money from those events and immutable scan-time prices. Invalid, ambiguous, or unpersisted scans do not alter matched totals.
- **III. Single-Operator Access — PASS**: Exactly one explicitly configured credential pair is supported. Missing or malformed credentials fail closed; no signup, extra account, or committed default is introduced.
- **IV. Proportionate Verification — PASS**: Tests target authentication, price/priority resolution, scan persistence, imports, exports, and deployment boundaries without an arbitrary coverage quota.
- **V. Simple Deployment — PASS**: A single root Compose file starts all application services, waits for database readiness, applies migrations, and uses documented configuration and persistent storage. Coolify's platform-managed ingress is external deployment infrastructure, not a separately assembled application service.

### Post-Design Gate

- **I. Inventory-Centered Product — PASS**: The data model is not restricted to a product category and keeps inventory session counts distinct from stock-on-hand adjustments.
- **II. Inventory Integrity — PASS**: Scan-event snapshots, database constraints, transactional imports, deterministic priority resolution, and derived totals preserve accepted records and prevent silent conflicts.
- **III. Single-Operator Access — PASS**: The API has one configured operator, Argon2id password verification, revocable server-side login sessions, and secure cookie handling; there is no user table or registration path.
- **IV. Proportionate Verification — PASS**: Focused unit, API/database, browser-interaction, and Compose smoke checks cover material failure paths.
- **V. Simple Deployment — PASS**: `compose.yaml` includes web, API, and PostgreSQL services, a health-gated startup dependency, migrations, and a persistent database volume; one `docker compose up --build` command starts the stack.

## Project Structure

### Documentation (this feature)

```text
specs/001-inventory-session-scanning/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── api.md
└── tasks.md                 # Created by /speckit-tasks, not this command
```

### Source Code (repository root)

```text
compose.yaml                 # Root application deployment
.env.example                 # Safe configuration template; no secrets
.gitignore                   # Ignore local environment files

frontend/
├── Dockerfile               # Build React assets and serve static files
├── package.json
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── app/                 # Routes, authentication guard, app shell
    ├── api/                 # Runtime-configured API origin, credentialed client, and response types
    ├── features/
    │   ├── auth/
    │   ├── sessions/
    │   ├── scanning/
    │   ├── catalog/
    │   └── settings/
    ├── components/
    └── test/

backend/
├── Dockerfile
├── pyproject.toml
├── alembic.ini
├── alembic/                 # Versioned PostgreSQL migrations
├── app/
│   ├── main.py
│   ├── api/                 # Versioned HTTP routes
│   ├── core/                # Configuration, auth, proxy trust
│   ├── db/                  # Engine, transactions, readiness
│   ├── models/
│   ├── schemas/
│   └── services/            # Scan resolution, import, summaries, export
└── tests/
    ├── unit/
    └── integration/

tests/e2e/                   # Focused browser workflow across services
```

**Structure Decision**: Use a small frontend/API split because the operator-facing React scanner workflow and the data/auth API have distinct responsibilities. The `web`, `api`, and `db` services are all declared in root `compose.yaml` and share a private Compose network. Coolify routes `firlix.killer-co.com` to the static web service and `api.firlix.killer-co.com` to FastAPI; no path-prefix rewrite is required. The web client obtains `PUBLIC_API_URL` from runtime-generated public configuration and sends credentialed requests to the API. FastAPI allows only the configured `PUBLIC_FRONTEND_URL` origin, with credentials and CSRF protection. PostgreSQL has no public route; web and API have no directly published public host ports and are reached through Coolify only. Coolify handles public HTTPS and domain routing; the application does not run a competing Caddy or Traefik edge proxy. Both public URLs are runtime-configurable, with `https://firlix.killer-co.com` and `https://api.firlix.killer-co.com` as initial examples.
