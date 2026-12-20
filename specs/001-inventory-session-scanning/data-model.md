# Data Model: Inventory Session Scanning

This is a relational model for one operator, a supplier catalog, and append-only inventory scan sessions. Money is represented and calculated using decimal values, never binary floating point. Times are stored with a timezone (UTC) and rendered in the operator's local time zone.

## Entities

### Operator Configuration

Not a database entity. Runtime configuration contains exactly one `OPERATOR_USERNAME`, an Argon2id `OPERATOR_PASSWORD_HASH`, a separate `SESSION_SIGNING_KEY`, `PUBLIC_FRONTEND_URL` (for example `https://firlix.killer-co.com`), and `PUBLIC_API_URL` (for example `https://api.firlix.killer-co.com`). URLs are public configuration; credentials and signing keys are secrets supplied through local environment configuration or Coolify runtime secrets, not source control. Missing or malformed credential configuration fails closed.

### Login Session

Represents an authenticated browser login; distinct from an inventory session.

| Field | Type / rule | Notes |
|---|---|---|
| `id` | UUID, primary key | Server-side session identity |
| `token_hash` | Unique binary/text hash, required | Store a hash of the random cookie token, not the bearer token |
| `issued_at` | Timezone-aware timestamp, required | Login time |
| `expires_at` | Timezone-aware timestamp, required | Enforced on authenticated requests |
| `revoked_at` | Nullable timestamp | Set on logout or session rotation |

A login issues an opaque random token in a secure cookie and stores only its hash. Logout revokes the corresponding record. Expired and revoked records cannot authenticate.

### Company

Represents a supplier/source whose catalog records participate in EAN resolution.

| Field | Type / rule | Notes |
|---|---|---|
| `id` | UUID, primary key | Stable identity |
| `name` | Nonblank text, required | Shown with matched products |
| `discount_percent` | Decimal from 0 through 100, required | Applied to imported `Netto` for future scans |
| `priority` | Finite numeric value, required | Smaller value wins; equal lowest values are ambiguous |
| `is_active` | Boolean, required | Inactive companies are not used for new lookups/import selection |
| `created_at`, `updated_at` | Timezone-aware timestamps | Audit and list ordering |

### Catalog Item

A company's imported product record.

| Field | Type / rule | Notes |
|---|---|---|
| `id` | UUID, primary key | Stable identity for session aggregation |
| `company_id` | UUID, required foreign key to Company | One company has many catalog items |
| `article_number` | Nonblank text, required | Imported `Artikelnummer`; preserve as text |
| `description` | Nonblank text, required | Imported `Artikelbezeichnung` |
| `ean` | Nonblank text, required | Exact lookup string; preserve leading zeroes |
| `netto_price` | Nonnegative Decimal, required | Imported `Netto` price in EUR |
| `is_active` | Boolean, required | Deletion is represented by deactivation so session history remains referentially valid |
| `created_at`, `updated_at` | Timezone-aware timestamps | |

**Constraints**:

- `(company_id, article_number)` is unique and is the import update key.
- `(company_id, ean)` is unique. The same EAN may exist for different companies.
- Index active catalog items by EAN and priority so lookup can select the unique lowest numeric priority.
- A duplicate EAN at the same lowest priority is reported as ambiguous; no arbitrary winner is selected.

### Inventory Session

A named, persistent collection of scan records. Its UUID, not its display name, identifies it; names need not be unique.

| Field | Type / rule | Notes |
|---|---|---|
| `id` | UUID, primary key | Used to reopen and export this session |
| `name` | Nonblank text, required | Trim surrounding whitespace on creation |
| `created_at` | Timezone-aware timestamp, required | Displayed in the session chooser |
| `updated_at` | Timezone-aware timestamp, required | Updated when scan records are appended |

Sessions do not expire or close automatically. The operator may select a saved session to review or continue it. There is no session deletion workflow in this feature.

### Scan Record

One submitted, non-empty EAN attempt that reached the database. Records are append-only and preserve resolution and price at scan time.

| Field | Type / rule | Notes |
|---|---|---|
| `id` | UUID, primary key | Event identity |
| `session_id` | UUID, required foreign key to Inventory Session | Scans belong to one session |
| `client_request_id` | UUID, unique, required | Per-Enter idempotency key; prevents a user-initiated retry from double-counting a committed event |
| `scanned_ean` | Nonblank text, required | Trimmed input, retained as text |
| `scanned_at` | Timezone-aware timestamp, required | Sort by timestamp descending, then `id` descending for deterministic ties |
| `status` | `matched`, `not_found`, or `ambiguous` | Database-unavailable submissions are not records and are not queued |
| `catalog_item_id` | Nullable UUID foreign key | Set only for a matched scan; item is deactivated rather than hard-deleted |
| `company_name_at_scan` | Nullable text snapshot | Preserves the displayed source if company details later change |
| `article_number_at_scan` | Nullable text snapshot | |
| `description_at_scan` | Nullable text snapshot | |
| `ean_at_scan` | Nullable text snapshot | EAN resolved at scan time |
| `netto_price_at_scan` | Nullable Decimal snapshot | Imported base price used at scan time |
| `discount_percent_at_scan` | Nullable Decimal snapshot | Company discount used at scan time |
| `unit_price_at_scan` | Nullable Decimal snapshot | Discounted net unit price, rounded to cents; null for unmatched/ambiguous scans |

The scan request inserts its event and snapshots in one transaction. A client request ID already committed returns the prior result rather than inserting another event. If the database is unavailable, the API returns a clear failure and the UI does not queue or count the code; a later physical rescan creates a new request ID.

### Not-Found Sound Preference

A single application preference for the one operator.

| Field | Type / rule | Notes |
|---|---|---|
| `id` | Singleton key | Exactly one row |
| `sound_key` | One of the supplied failure sound identifiers | References an approved asset, not an arbitrary uploaded path |
| `updated_at` | Timezone-aware timestamp | Preference applies to subsequent unmatched scans |

## Derived Session Item Summary

Not separately persisted. It is derived from matched Scan Records for one Inventory Session, grouped by stable `catalog_item_id`:

- `count`: number of matched scan events for the catalog item.
- `summed_price`: sum of each event's `unit_price_at_scan`, not current catalog price multiplied by count.
- `unit_price`: the shared scan-time price if all matched events used the same value; otherwise the literal `Varies`.
- `latest_scan_at`: used to order the main results view newest-item-first.
- Alphabetical view and CSV export order by article description.

Calculate a scan's discounted unit price as `Netto × (1 - discount_percent / 100)`, using decimal arithmetic and `ROUND_HALF_UP` to the nearest cent. This makes each event's amount and the session total stable if catalog values or company terms later change.

## Import Lifecycle and Validation

Import preview is transient and does not alter the catalog. The server parses the selected file and reports each row as valid or rejected. On confirmation, it revalidates the submitted rows against current company records, upserts by `(company_id, article_number)`, rejects within-company EAN conflicts, and commits the valid set in one database transaction. A systemic database failure rolls back the batch; row-level validation failures are reported and skipped as specified. No partially written import is presented as successful.

## Relationships and Lifecycle Summary

- Company `1 → many` Catalog Items.
- Inventory Session `1 → many` Scan Records.
- Catalog Item `1 → many` matched Scan Records; unmatched/ambiguous records have no item link.
- Login Sessions are independent of Inventory Sessions; multiple inventory sessions may be resumed during one authenticated login.
- Company/item deletion deactivates records for future matching while retaining catalog identities and scan snapshots for session history.
