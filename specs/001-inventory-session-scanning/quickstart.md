# Quickstart and Validation Guide

This guide runs the Firlix web/API/database stack locally and describes the Coolify deployment checks. It does not contain production credentials. The operator password hash, session signing key, database password, and production proxy CIDR must be supplied by the deployer.

## Prerequisites

- Docker Engine or Docker Desktop with Docker Compose v2.
- `uv` and Python 3.13 for the backend CLI and backend tests.
- Node.js 24 LTS and npm for frontend development and tests.
- For the browser journey: the Python Playwright extra and its Chromium browser.

## Configure a local environment

1. From the repository root, copy `.env.example` to `.env`; keep `.env` untracked.
2. Generate an Argon2id password hash interactively. The utility reads the password twice without echoing it and prints only the hash:

   ```sh
   cd backend
   uv run python -m app.core.auth hash-password
   cd ..
   ```

   Put the printed hash in `OPERATOR_PASSWORD_HASH` in `.env`, enclosed in literal single quotes (for example, `OPERATOR_PASSWORD_HASH='$argon2id$…'`). Compose treats `$` as interpolation syntax in unquoted and double-quoted `.env` values, which corrupts an Argon2id hash. Do not store the clear-text password in `.env.example`, source control, or frontend configuration.
3. Set local URLs and `ENVIRONMENT=development` in `.env`:

   ```text
   PUBLIC_FRONTEND_URL=http://localhost:8080
   PUBLIC_API_URL=http://localhost:8000
   ```

4. Set `SESSION_SIGNING_KEY` to a fresh value from `openssl rand -hex 32`. Generate `POSTGRES_PASSWORD` with `openssl rand -hex 24`; the hexadecimal alphabet is URL-safe for the Compose-generated PostgreSQL URL. Set a database name and username. `TRUSTED_PROXY_CIDRS` may remain empty for local development.

The example operator name and placeholder strings are not usable passwords or production credentials. Compose refuses to start if required values are missing.

## Start the local stack

From the repository root:

```sh
docker compose config --quiet
docker compose up --build -d
docker compose ps
```

Open `http://localhost:8080` and sign in. The frontend is bound to loopback port 8080 and the API to loopback port 8000 for local cross-origin testing. PostgreSQL has no host-published port. Compose waits for PostgreSQL health, applies Alembic migrations before starting FastAPI, and stores data in the named `postgres_data` volume.

The frontend receives `PUBLIC_API_URL` at container start through an uncached, public `/config.js`; the URL is not baked into Vite assets. Never place credentials or other secrets in that runtime config.

## Automated checks

### Backend

```sh
cd backend
uv sync --extra test
uv run pytest
```

The suite covers configuration/authentication and session behavior, scan resolution and persistence, catalog CRUD and imports, and session export. It uses isolated SQLite fixtures; production storage and the Alembic migration target PostgreSQL.

### Frontend

```sh
cd frontend
npm ci
npm test -- --run
npm run build
```

The frontend pins direct npm dependency versions and includes `package-lock.json`; use `npm ci` for reproducible installs.

### Cross-service Playwright journey

Start the local Compose stack first. Install Playwright and Chromium, then provide the configured operator username and the matching clear-text password only in the local shell environment (not in the repository):

```sh
cd backend
uv sync --extra test --extra e2e
uv run --extra test --extra e2e python -m playwright install chromium
FIRLIX_FRONTEND_URL=http://localhost:8080 \
E2E_OPERATOR_USERNAME="$OPERATOR_USERNAME" \
E2E_OPERATOR_PASSWORD="$E2E_OPERATOR_PASSWORD" \
uv run --extra test --extra e2e pytest ../tests/e2e/test_inventory_workflow.py
```

The journey logs in, creates a session and supplier, imports `docs/Bullyworld.txt`, scans a known and an unknown EAN, verifies the selected sound feedback, reviews and exports the session, signs out, and resumes it. The supplied file is UTF-16LE with a BOM; the parser accepts it as well as UTF-8 (including BOM) files.

### Compose persistence smoke check

With the stack configuration in `.env`, export `E2E_OPERATOR_USERNAME`, `E2E_OPERATOR_PASSWORD`, `PUBLIC_FRONTEND_URL`, and `PUBLIC_API_URL` in the shell, then run:

```sh
./tests/e2e/compose_smoke.sh
```

The script checks Compose configuration, starts the stack, authenticates and creates a session, restarts only the API, and verifies that the session remains available. Its teardown runs `docker compose down` without `-v`, so the named database volume is retained.

## Coolify deployment checks

1. Create a Git-backed Docker Compose application using the repository-root `compose.yaml`. Route `firlix.killer-co.com` to `web` and `api.firlix.killer-co.com` to `api` on their internal container ports. Keep PostgreSQL private; do not publish a database port.
2. Configure runtime variables/secrets in Coolify: `ENVIRONMENT=production`, `PUBLIC_FRONTEND_URL=https://firlix.killer-co.com`, `PUBLIC_API_URL=https://api.firlix.killer-co.com`, the operator username and Argon2id hash, a fresh session signing key, PostgreSQL credentials, and `TRUSTED_PROXY_CIDRS` for the actual Coolify proxy address/network. Production settings require HTTPS public origins and an explicit trusted proxy range; do not use a wildcard origin or trust forwarded headers from arbitrary clients.
3. Point both DNS names at the Coolify host and let Coolify manage HTTPS certificates and ingress. Configure an off-host PostgreSQL backup and verify a restore before using live inventory data; the Compose volume is persistence, not a disaster-recovery backup.
4. Check readiness without exposing secrets:

   ```sh
   curl -fsS https://api.firlix.killer-co.com/api/v1/health/ready
   ```

   Confirm the response reports `ready`. Verify the frontend loads the API URL from `/config.js` and can log in with credentialed requests.
5. Verify CORS from the browser network panel or an OPTIONS request: the exact configured frontend origin must receive `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`; a different origin must not receive an allow-origin header. Cookie-authenticated writes also require the exact frontend `Origin` and `X-CSRF-Token`.
6. Confirm Coolify forwards the HTTPS scheme and public API host only through the configured proxy CIDR. The application validates the API host and uses forwarded protocol/client headers only when the direct peer is in `TRUSTED_PROXY_CIDRS`.

## Expected outcomes and operational limits

- One Compose command starts the web, API, and database services; the database is health-gated and volume-backed.
- No authenticated route reveals session or catalog data before operator login; logout revokes the server-side login session.
- A database-unavailable scan produces a visible not-saved response and is neither persisted nor queued.
- A 1,000-row mixed-validity import produces an outcome for each row; scan totals and CSV exports use stored scan-time prices.
- A Coolify domain/TLS/proxy check requires the deployment environment and cannot be fully verified from local tests.
- Do not run `docker compose down -v` unless intentionally deleting local PostgreSQL data.

## Final validation record (2026-12-19)

- `docker compose config --quiet`: passed with disposable test-only values. The generated Argon2id hash was enclosed in literal single quotes in `.env`; unquoted hashes trigger Compose `$` interpolation and are corrupted.
- Backend: `uv run --extra test pytest` — **58 passed**. The run emitted non-failing Starlette deprecation and Pydantic alias-metadata warnings.
- Frontend: `npm ci`, `npm test -- --run` (**26 passed**), and `npm run build` (including TypeScript typecheck) passed in a temporary Node 24 container because Node/npm are not installed on the host.
- Cross-service Playwright journey: **1 passed** against the root Compose stack, covering login, session creation, catalog import, matched/unmatched scans and sound feedback, session review/export, logout, and resume. The sound selector now targets the named combobox and the supplier-file selector uses an exact label to avoid matching the containing region.
- `tests/e2e/compose_smoke.sh`: passed; the created session remained available after restarting the API. Dedicated project-scoped test volumes were retained as designed.
- **ISSUE-001 (fixed):** authentication lookup now uses a separate SQLAlchemy session from endpoint operations, so service `Session.begin()` boundaries work. Logout reloads its login-session record in the operation session. See `tasks.md` under “Functional issues found during final validation.”
- **ISSUE-002 (fixed in docs):** Compose interpolates `$` in unquoted Argon2id hashes. The `.env` instructions and example now require single quotes around generated hashes.
- Coolify TLS, proxy, and production-origin/CORS checks were not run because they require the deployment environment.
