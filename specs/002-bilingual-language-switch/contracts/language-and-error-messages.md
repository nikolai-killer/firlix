# Language and Error Message Contract

## Interface language selection

- The application supports German (`de`) and English (`en`). The default for every new visit is German.
- A clearly labeled `Deutsch` / `English` switch appears at the top right on sign-in, authentication status, and authenticated application views.
- Selecting a language updates the current view without navigation or loss of form/session state. The choice remains active across in-app navigation for the current visit only.
- The selected control state is perceivable by keyboard and assistive technology. The document language metadata reflects the selected locale.
- Application-generated interface labels, navigation, validation and error copy, status messages, help text, and accessible names use the selected language.
- User-entered names and catalog data are displayed without translation or mutation. The existing supplier import and CSV export structures remain unchanged.

## API locale and messages

- Frontend API requests include `Accept-Language: de` or `Accept-Language: en` matching the active interface language.
- The API localizes user-visible error `message` text, validation detail messages, and import preview/commit row reasons for the requested language.
- Missing or unsupported locale values fall back to German.
- Error machine codes, status codes, response field names, business data, and success-response schemas remain language-independent and structurally unchanged.
- Locale applies to message presentation only. It must not change imported values, persisted inventory data, scan-time snapshots, or the existing semicolon-delimited supplier/export file structures.
- Client-side network failures use a localized frontend fallback rather than exposing browser-generated exception text.

## Acceptance checks

1. A fresh visit opens in German regardless of browser language or a previous visit's selection.
2. Switching language on sign-in and authenticated views changes visible interface copy and the document language without discarding current input or session context.
3. An API error or rejected import row is returned and displayed in the selected language; the same request without a supported locale uses German.
4. Switching locale does not change the API business data or import/export file structure.
