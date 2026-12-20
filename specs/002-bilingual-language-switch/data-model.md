# Data Model: Bilingual Language Switch

## Overview

This feature adds no persistent business entity and requires no database migration. Locale state exists only for the lifetime of the current frontend application visit. The same active locale is used to render interface messages and to request localized API messages.

## Active Language Selection

| Property | Definition |
|---|---|
| `code` | One of `de` or `en`. |
| Default | `de` (German) whenever a new application visit starts. |
| Owner | Root-level frontend application state, available before and after authentication. |
| Lifetime | Retained across in-app navigation and sign-in/sign-out during the current visit; discarded when the application visit ends. |
| Mutations | The operator selects `Deutsch` or `English` in the top-right switch. |
| Persistence | None. Do not store in browser storage, API state, or the database. |
| Formatting locale | `de-DE` for `de`; `en-GB` for `en`. |

### State transitions

```text
New visit ──> de
    de ──select English──> en
    en ──select Deutsch──> de
    de/en ──in-app navigation or auth state change──> same active locale
    de/en ──visit ends──> discarded
    next new visit ──> de
```

## Translation Catalog

Static presentation resource keyed by stable message identifiers. Each interface message key has a German value and an English value. Dynamic values such as operator names, session names, counts, timestamps, and server validation parameters are supplied as interpolation data and are not themselves translated or mutated.

**Invariants**:
- German and English catalogs contain the same required message keys.
- Every visible application-generated interface message resolves in the active locale.
- Changing the locale changes presentation only; it does not change catalog, session, scan, or operator data.

## Per-request API Locale

| Property | Definition |
|---|---|
| Header | `Accept-Language` with the active value `de` or `en`. |
| Lifetime | One request; derived from the active frontend state. |
| Server fallback | German for a missing or unsupported value. |
| Use | Select language for user-visible API error messages, validation details, and import row reasons. |
| Persistence | None. |

Response machine codes and data values remain language-independent. Import field names and CSV contents/formats remain compatible with existing integrations.

## Existing Data

Operator credentials, supplier/catalog records, inventory sessions, scan records, sound preference, and CSV structures are unchanged. The feature neither adds a `LanguagePreference` database record nor modifies any existing schema.
