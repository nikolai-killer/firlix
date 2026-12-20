# Quickstart: Validate the Bilingual Language Switch

## Prerequisites

- Node.js and npm compatible with the frontend package (the frontend container uses Node 24).
- Python 3.13 and `uv` for backend tests.
- For the live-stack journey: Docker Compose with the project's valid local `.env`, a configured operator account, and Playwright's Chromium browser installed.

## Frontend checks

From the repository root:

```sh
cd frontend
npm ci
npm test
npm run build
```

Expected results:

- Component tests pass for German default, switch operation, translation coverage, screen-state retention, and English/German copy.
- The production build and TypeScript checks complete without errors.

## Backend API localization checks

From the repository root:

```sh
cd backend
uv sync --extra test
uv run pytest tests/unit tests/integration
```

Expected results:

- API errors and validation/import reasons return localized messages for `Accept-Language: de` and `Accept-Language: en`.
- Missing or unsupported locale values use German.
- Response codes, data values, and import/export formats remain unchanged.

## Live application journey

1. Start the configured local stack from the repository root:

   ```sh
   docker compose up --build -d
   ```

2. Ensure the Playwright extra and browser are installed:

   ```sh
   cd backend
   uv sync --extra test --extra e2e
   uv run playwright install chromium
   ```

3. Set `E2E_OPERATOR_USERNAME` and `E2E_OPERATOR_PASSWORD` in the environment to the already configured local operator credentials, then run from `backend/`:

   ```sh
   uv run pytest ../tests/e2e/test_inventory_workflow.py
   ```

Expected results:

- The browser journey first confirms German is active on a fresh visit, switches to English, and completes the existing sign-in, session, supplier import, scan, review, export, sign-out, and resume flow using English labels.
- A separate locale scenario switches languages without losing current form/session state, navigates between views while retaining the selected language, and confirms a fresh visit starts in German.
- The top-right switch remains operable by keyboard and does not overlap content at narrow viewport widths; translated text does not clip or overlap.

If desired, stop the local stack after testing with `docker compose down` (without removing its data volume).
