# Research: Bilingual Language Switch

## Decisions

### 1. Keep the active locale in root-level frontend state

**Decision**: Provide one typed locale state (`de` or `en`) above the authenticated and signed-out application views. Initialize it to German whenever the application visit starts. Keep it while the single-page application navigates between views, and do not persist it to browser storage or the backend.

**Rationale**: The clarification explicitly requires German at every new visit. Root-level in-memory state is shared by sign-in, loading/failure states, and authenticated pages while naturally resetting after a fresh application load. There is no reason to add user-preference storage or a database migration.

**Alternatives considered**:
- Browser storage: rejected because it would retain English into a later visit, contradicting the clarified requirement.
- A server/database preference: rejected because it would persist across visits/devices and add state to a single-operator backend unnecessarily.
- Browser-language detection: rejected because the default must be German regardless of the browser's configured language.

### 2. Use typed in-repository translation catalogs without a new runtime library

**Decision**: Keep German and English message catalogs in a dedicated frontend localization module and expose translated messages through the root locale context. Use stable message keys and typed interpolation for dynamic values; require both catalogs to cover the same keys. Use locale-aware browser formatting for displayed dates/numbers while leaving source values and export formats unchanged.

**Rationale**: The product has exactly two fixed locales, no need for runtime translation downloads, and no existing i18n dependency. A typed catalog keeps this feature small, adds no deployment dependency, and can be checked in unit tests and TypeScript builds. The codebase already uses `Intl.DateTimeFormat` for session dates, currently relying on the browser locale; it must use the active application locale instead. Use `de-DE` for German and `en-GB` for English display formatting to keep date/number conventions stable in the EUR-based German store context.

**Alternatives considered**:
- Add a full i18n runtime library: not justified for two fixed locales and the current app size; reconsider if locale count, pluralization, or runtime catalog management grows materially.
- Leave formatters on the browser default: rejected because changing the app language should not leave date and number presentation dependent on unrelated browser settings.
- Translate or normalize imported/exported business data: rejected because the specification preserves user-entered values and established structured file formats.

### 3. Carry the selected language to the API for user-visible messages

**Decision**: Send the active locale as `Accept-Language: de` or `Accept-Language: en` with API requests. The backend uses that request locale to localize user-visible error messages, validation details, and import preview/commit row reasons. If the header is missing or unsupported, the backend defaults to German. Keep response shape, machine codes, data fields, and import/export file structure stable.

**Rationale**: Frontend screens display `ApiError.message` and import-row reasons supplied by the backend. Current server output is mixed: generic/API messages are mostly English while import parser errors are German. Translating only hard-coded React copy would therefore leave visible messages in the wrong language. A per-request locale matches the temporary frontend selection without storing it.

**Alternatives considered**:
- Translate raw server strings in the frontend: rejected because the backend produces mixed-language, dynamic validation/import details and current API codes are too broad for a reliable string-to-key mapping.
- Persist locale in the backend: rejected by the reset-to-German-every-visit clarification.
- Change API data schemas or supplier CSV headers: rejected; localized presentation messages do not require altering inventory data or file compatibility.

### 4. Keep one reusable switch visible across all app states

**Decision**: Implement a shared accessible language switch and show it at the top right in signed-out, loading, failure, and authenticated views. Set the document language to match the selected locale. Update the existing live-stack Playwright journey to assert German initially and then choose English before its existing English-labeled workflow steps.

**Rationale**: Sign-in, auth-checking, and auth-failure screens are rendered outside `AppShell`, so adding a control only to the authenticated top bar would not satisfy the spec. Existing end-to-end selectors are English and would fail once German is the default; explicitly switching the test to English preserves its existing workflow coverage while adding a German-default check.

**Alternatives considered**:
- Add the switch only to `AppShell`: rejected because signed-out and auth status views would not have a way to change language.
- Rewrite the existing end-to-end journey entirely in German: possible, but the test can validate the German default and then continue to exercise the English catalog with less duplication.
