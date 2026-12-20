# Browser-to-API Contract

This is the HTTP contract between the React client at `https://firlix.killer-co.com` and FastAPI at `https://api.firlix.killer-co.com`. Both origins are configurable at runtime as `PUBLIC_FRONTEND_URL` and `PUBLIC_API_URL`. Coolify routes each domain to its respective Compose service. The frontend obtains the public API URL from runtime-generated client configuration and calls routes below, which include the `/api/v1` prefix. No secrets are placed in client configuration.

## Common Rules

- Except for login and health checks, every route requires the one operator's authenticated session cookie.
- Login issues an opaque host-only cookie for the API host with `HttpOnly`, `Secure` in production, `SameSite=Lax`, and `Path=/` attributes. The frontend sends it using credentialed requests. CORS permits only the exact `PUBLIC_FRONTEND_URL` origin with credentials; wildcard origins are forbidden. Logout revokes the server-side login session. Mutating requests include a valid CSRF token in `X-CSRF-Token`.
- EANs and article numbers are JSON strings, never numbers, so leading zeroes are preserved.
- Money values are decimal strings with exactly two fractional digits, for example `"5.64"`; the literal `"Varies"` is used for a summary unit price when scans used different prices.
- Timestamps are ISO 8601 with timezone information.
- Errors use a consistent JSON envelope: `{ "code": "...", "message": "...", "details": ... }`. Validation details may include row numbers or field names but never secrets.
- A `503 Service Unavailable` from a scan means that scan was not persisted, was not counted, and was not queued. The client presents the EAN and asks the operator to rescan after service returns.

## Authentication and Health

| Method and path | Purpose | Important behavior |
|---|---|---|
| `POST /api/v1/auth/login` | Authenticate the single configured operator | JSON body `{ "username": "...", "password": "..." }`; invalid credentials return `401`; success sets the session cookie and returns a CSRF token |
| `GET /api/v1/auth/session` | Restore login state after reload | Returns authenticated state and a CSRF token, or an unauthenticated state |
| `POST /api/v1/auth/logout` | Revoke the current login session | Requires CSRF token; clears the cookie |
| `GET /api/v1/health/live` | Process liveness check | No private information |
| `GET /api/v1/health/ready` | Readiness check | Reports unavailable when PostgreSQL is not ready; no credentials or connection details |

## Inventory Sessions and Scans

| Method and path | Purpose | Important behavior |
|---|---|---|
| `GET /api/v1/sessions` | List prior sessions | Includes session ID, name, creation time, and summary counts; authenticated only |
| `POST /api/v1/sessions` | Create a session | JSON body `{ "name": "..." }`; rejects blank names |
| `GET /api/v1/sessions/{sessionId}` | Read session metadata and totals | Used for review/resume |
| `POST /api/v1/sessions/{sessionId}/scans` | Submit one Enter-terminated EAN | JSON body `{ "requestId": "uuid", "ean": "..." }`; processes each distinct request once and returns `matched`, `not_found`, or `ambiguous`; database failure returns 503 without queuing |
| `GET /api/v1/sessions/{sessionId}/scans` | Read scan activity | Newest first; each physical accepted/unmatched/ambiguous attempt is represented once |
| `GET /api/v1/sessions/{sessionId}/items` | Read per-item session summaries | Alphabetical by description; includes company, count, unit price or `Varies`, and summed price calculated from scan-time snapshots |
| `GET /api/v1/sessions/{sessionId}/export.csv` | Download the selected session summary | Semicolon-delimited UTF-8 CSV, one row per matched catalog item, alphabetically sorted; empty sessions still return headers |

A successful scan response identifies the persisted scan record and, if matched, its scan-time item/company/price details and updated item summary. An unmatched or ambiguous response is still a persisted scan attempt but does not change matched-item counts or prices. A repeated `requestId` returns the original result rather than adding another event.

## Company Catalog and Imports

| Method and path | Purpose | Important behavior |
|---|---|---|
| `GET /api/v1/companies` | List companies | Includes discount, priority, active state, and catalog item count |
| `POST /api/v1/companies` | Create a company | Requires nonblank name, discount from 0 through 100, and finite numeric priority |
| `PATCH /api/v1/companies/{companyId}` | Edit company terms/details | New discount and priority affect future scans only |
| `DELETE /api/v1/companies/{companyId}` | Remove a company from future use | Deactivates rather than erases history-bearing catalog identities |
| `GET /api/v1/companies/{companyId}/items` | List company items | Excludes inactive items unless explicitly requested for management |
| `POST /api/v1/companies/{companyId}/items` | Add an item | Enforces unique article number and EAN within the company |
| `PATCH /api/v1/items/{itemId}` | Edit an item | Changes future lookups; prior scan snapshots stay unchanged |
| `DELETE /api/v1/items/{itemId}` | Remove an item from future lookup | Deactivates it; scan history remains available |
| `POST /api/v1/companies/{companyId}/imports/preview` | Upload and validate an import file | Multipart file; returns every row with line number, parsed values, valid/rejected state, and reasons; writes no catalog changes |
| `POST /api/v1/companies/{companyId}/imports/commit` | Apply previewed rows | JSON body contains the valid rows from the preview; server revalidates, upserts by company/article number, reports row conflicts, and commits valid rows transactionally |

Import preview accepts the required semicolon-delimited headers `Artikelnummer`, `Artikelbezeichnung`, `EAN`, and `Netto`. Invalid field widths, missing or repeated headers, invalid decimal-dot prices, empty required fields, and duplicate same-company EANs are reported by row. A systemic database failure rolls back the commit.

## Operator Preference

| Method and path | Purpose | Important behavior |
|---|---|---|
| `GET /api/v1/preferences/not-found-sound` | Read selected failure sound | Returns one supplied sound identifier |
| `PUT /api/v1/preferences/not-found-sound` | Change selected failure sound | Accepts only the identifiers for assets shipped in `docs/fail_sounds/`; selection persists for later scans |

## Routing and Error Checks

- Coolify routes `firlix.killer-co.com` to the static web service and `api.firlix.killer-co.com` to FastAPI. The frontend and API use separate HTTPS origins; there is no path-based service routing or API prefix stripping to configure.
- PostgreSQL has no public route and the web/API containers have no direct public host ports; Coolify is the only public ingress. Trust forwarded headers only from the Coolify proxy network and allow only the host configured by `PUBLIC_API_URL`.
- Local development uses separate loopback origins (for example `http://localhost:8080` for the web and `http://localhost:8000` for the API); include the exact local frontend origin in local CORS configuration. Production CORS allows only `PUBLIC_FRONTEND_URL` and credentials.
- `401` means login is required/invalid, `403` means CSRF or access policy failed, `404` means the requested resource is absent, `422` means request validation failed, and `503` means the database is unavailable. Priority ties are returned as a persisted `ambiguous` scan result, not as a silently chosen product.
