# Planning Research: Inventory Session Scanning

## Decisions

### Application stack and versions

- **Decision**: Use a React + TypeScript SPA built with Vite, a Python 3.13 FastAPI API, and PostgreSQL 17. Use Node.js 24 LTS for the frontend build, SQLAlchemy 2 with Alembic migrations, and Pydantic request/response schemas.
- **Rationale**: The user selected React, FastAPI, and PostgreSQL after being asked to choose. This split keeps the scanner-focused interface independent from the data/auth API and gives the API a clear boundary for scan, import, session, and export behavior. The project has no existing application stack to preserve. Pinning major runtime/database versions and locking frontend/Python dependencies makes container builds repeatable.
- **Alternatives considered**: Django with PostgreSQL would reduce the number of application components and provide integrated admin/forms; Next.js with PostgreSQL would consolidate the JavaScript stack. Neither was selected because the user chose React + FastAPI + PostgreSQL.

### Compose deployment and Coolify ingress

- **Decision**: Define `web`, `api`, and `db` in one root `compose.yaml`, connected on a private Compose network. Persist PostgreSQL in a named volume and pin its major image version. Do not publish the database or API ports directly to the host; Coolify alone exposes the web and API services through configured domains.
- **Rationale**: This meets the constitution's one-command root Compose deployment and persistent-storage requirements while keeping internal services off the public network. Compose health checks gate initial API startup on database readiness; the API must still handle later database restarts and return a clear scan failure when persistence is unavailable.
- **Decision**: Use Coolify's managed proxy for public routing and TLS rather than adding a public Caddy/Traefik service. Route `https://firlix.killer-co.com` to the static web service and `https://api.firlix.killer-co.com` to FastAPI. These are separate origins; the browser calls the API using runtime-provided `PUBLIC_API_URL` and credentialed CORS restricted to the exact `PUBLIC_FRONTEND_URL`. Configure both URLs at runtime, with those two hostnames as initial examples; do not hardcode them into Vite build assets.
- **Deployment check**: Configure both domains in Coolify and verify that the frontend can authenticate and call the API with credentials, that CORS rejects other origins, and that Coolify forwards the original HTTPS scheme and correct host to FastAPI. The API uses its domain root for routing (with its versioned API path), so no `/api` path-prefix rewrite or `root_path` workaround is required. Configure DNS for both hostnames to point at the Coolify host and allow its HTTPS ingress; DNS and certificate issuance are platform/deployment responsibilities.
- **Operational note**: A named Docker volume survives container recreation but is not a disaster-recovery backup. Before live use, configure an off-host PostgreSQL backup and verify a restore. The backup destination and retention period are deployment settings; no separate backup service is added to the application Compose stack.
- **Alternatives considered**: A second in-Compose public proxy could route the app but would duplicate Coolify's ingress and TLS responsibilities. Publishing the API or database ports would expose unnecessary services and was rejected.

### Public URL and proxy trust

- **Decision**: Configure `PUBLIC_FRONTEND_URL` and `PUBLIC_API_URL` at runtime, separately from Coolify's domain routes. Validate them as the expected HTTPS origins in production; do not construct origins from untrusted `Host` or forwarded-host input. Provide `PUBLIC_API_URL` to the browser through a runtime-generated public config file so changing domains does not require rebuilding the SPA. These URLs are public values, not secrets; keep secrets out of all `VITE_*` variables and generated client configuration.
- **Decision**: Configure FastAPI CORS for exactly `PUBLIC_FRONTEND_URL` with credentials enabled and only the required methods/headers. The API cookie is host-only for the hostname in `PUBLIC_API_URL`; requests from the sibling frontend subdomain send credentials explicitly. The production subdomains are same-site but cross-origin, so credentialed CORS is required and wildcard origins are forbidden. Validate the request origin for state-changing operations and require the CSRF token. Trust forwarded protocol/client headers only from Coolify's proxy network/address, and allow only the configured API host. Avoid application HTTPS redirects that conflict with TLS termination at Coolify; verify the forwarded scheme and redirect behavior in the deployed smoke test.
- **Rationale**: Separate runtime origins meet the requested hostnames while credentialed CORS, host validation, CSRF checks, and restricted proxy trust preserve the browser/API security boundary.

### Single-operator authentication

- **Decision**: Store no user/account table and provide no signup path. Require one configured operator username and an Argon2id password hash through Coolify runtime secrets/configuration. Use a separate session-signing secret; missing or malformed auth settings fail closed. Keep local `.env` files out of version control and commit only a safe `.env.example`.
- **Decision**: Use an opaque, revocable server-side login session in PostgreSQL, issued in a `Secure` (production), `HttpOnly`, `SameSite=Lax`, `Path=/` cookie. Rotate/revoke it on login/logout and protect cookie-authenticated state-changing requests against CSRF. Add login-attempt rate limiting. Do not store bearer credentials or session tokens in browser local storage; no Redis service is warranted for one operator.
- **Rationale**: The app is internet-accessible through Coolify but has one operator. Argon2id avoids storing a clear-text password; a database-backed opaque session supports logout/revocation without adding another infrastructure service.

### Scanner request behavior and integrity

- **Decision**: Treat scanner input as keyboard input terminated by Enter. Keep a dedicated focused scan field, preserve EANs as strings, and submit each Enter event serially without debounce. Clear or retain the input only after presenting a definitive result; on a persistence failure, show the EAN as not saved and require a manual rescan—never queue or auto-replay it.
- **Decision**: Give each submitted scan a client-generated request ID with a database uniqueness constraint, so an explicit retry after an ambiguous transport response cannot double-count the same Enter event. A confirmed database-unavailable response is not retained for retry; a later physical rescan is a new scan.
- **Decision**: Persist a scan event and its matched-item/company/price snapshot in one database transaction. For equal lowest company priorities, record/report an ambiguous outcome without adding a matched-item count or amount.
- **Rationale**: The scanner sends keystrokes rather than a hardware protocol. A focused input and serialized requests meet the scanner workflow without camera permissions, device APIs, or scan-dropping debouncing.

### Import, pricing, and CSV export

- **Decision**: Parse files with Python's `csv` module using semicolon delimiter, normal CSV quoting, `newline=''`, and UTF-8 with optional BOM tolerance. Require each required header exactly once and validate every row's field width; do not split lines on semicolons. Preserve article numbers and EANs as text. Use `Decimal` for price/discount calculations and accept decimal-dot prices as shown in the provided file rather than guessing locales.
- **Decision**: Preview row outcomes before commit. Revalidate accepted rows at commit time, update by `(company_id, article_number)`, enforce unique `(company_id, EAN)`, skip/report invalid or conflicting rows, and commit valid rows as one transaction. A systemic database error rolls back the batch rather than leaving a partial import.
- **Decision**: Round each discounted unit price to cents with decimal `ROUND_HALF_UP`; totals sum each scan's stored unit-price snapshot. A single catalog item row reports `Varies` if scan-time prices differ. Use the same aggregation for the UI and session export.
- **Decision**: Export the selected session only, alphabetically, with semicolon CSV quoting, a fixed two-decimal money representation, headers for empty sessions, and UTF-8 (a BOM may be included for spreadsheet compatibility). Escape spreadsheet formula-triggering prefixes in untrusted text cells at export time while leaving catalog data unchanged.
- **Rationale**: These choices handle the supplied semicolon format, preserve numeric accuracy, keep UI/export totals consistent, and reduce spreadsheet formula-injection risk.

## Source References

- [Coolify domains](https://coolify.io/docs/knowledge-base/domains) and [Coolify Docker Compose](https://coolify.io/docs/knowledge-base/docker/compose) — service/port/path routing, managed proxy, HTTPS, and published-port behavior.
- [FastAPI behind a proxy](https://fastapi.tiangolo.com/advanced/behind-a-proxy/) and [FastAPI middleware](https://fastapi.tiangolo.com/advanced/middleware/) — forwarded-header trust, `root_path`, and host allowlisting.
- [React build guidance](https://react.dev/learn/build-a-react-app-from-scratch) and [Vite environment variables](https://vite.dev/guide/env-and-mode.html) — static production builds and the client-visible nature of build-time variables.
- [Docker Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/), [Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/), and [Docker volumes](https://docs.docker.com/engine/storage/volumes/) — readiness, secrets, and persistence.
- [PostgreSQL Docker image](https://hub.docker.com/_/postgres) and [PostgreSQL backups](https://www.postgresql.org/docs/current/backup-dump.html) — image-version-specific data paths and logical backups.
- [Python CSV module](https://docs.python.org/3/library/csv.html) — semicolon dialect, quoting/newlines, and malformed row-width behavior.
- [OWASP CSV Injection](https://community.owasp.org/attacks/CSV_Injection), [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), and [Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) — formula risks, Argon2id, and cookie/session controls.
