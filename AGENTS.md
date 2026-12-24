# Project context

Firlix is an authenticated inventory-count workspace for store operators. Operators manage a supplier catalog, record barcode scans in named inventory-count sessions, review scan results, and export session summaries. The current product records scan-based counts; it does not maintain stock-on-hand quantities. `docs/design-system.md` is future-facing for product workflows; use its visual guidance where it fits, but treat its stock-editing flows as future requirements.

## Language

The app UI is German-only for now, with no language switcher. German is the source language for new user-facing content; keep English translations in parity for UI copy and user-visible validation/API errors. The API defaults to German and also serves English via `Accept-Language`. Use **Supplier** as the domain term; `Company` is the backend model name.

## Counting and file formats

Treat each distinct barcode submission as a scan attempt. Repeated scans count separately; retries of the same request must not double-count. Keep unmatched and ambiguous results explicit and recorded, but exclude them from matched-item totals. The session-summary CSV is a fixed, semicolon-separated German format, independent of the UI locale, with columns in this order: `Firma;EAN-Nummer;Artikel-Nr;Bezeichnung;Preis;Anzahl;Gesamtpreis`. The supplier-import format is separate and must not be changed implicitly.

Use `GLOSSARY.md` for domain definitions. See `docs/agents/domain.md` for domain-document guidance.

# Implementation guidelines

- Address the request and applicable requirements without expanding scope unnecessarily.
- Preserve unrelated working-tree changes.
- Run relevant tests and checks; avoid unrelated or redundant validation.
- Mark tasks complete only after verifying them.

## Agent skills

### Issue tracker

Issues are tracked as local Markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Use single-context domain docs at the repo root. See `docs/agents/domain.md`.
