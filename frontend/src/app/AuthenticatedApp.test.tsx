import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../i18n/LocaleContext";
import { ThemeProvider } from "../theme/ThemeContext";
import { AuthenticatedApp } from "./AuthenticatedApp";

const savedSession = {
  id: "session-123",
  name: "Spring shelves",
  createdAt: "2026-12-18T10:00:00Z",
  totalScans: 14,
  matchedScans: 12,
};

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("AuthenticatedApp", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/api/v1/auth/session") return jsonResponse({ authenticated: true, csrfToken: "csrf" });
      if (pathname === "/api/v1/sessions") return jsonResponse({ sessions: [savedSession] });
      if (pathname === "/api/v1/sessions/session-123") return jsonResponse(savedSession);
      if (pathname === "/api/v1/sessions/session-123/scans") return jsonResponse({ records: [] });
      if (pathname === "/api/v1/sessions/session-123/items") return jsonResponse({ items: [] });
      if (pathname === "/api/v1/preferences/not-found-sound") return jsonResponse({ soundKey: "fail1" });
      throw new Error(`Unexpected API request: ${pathname}`);
    }));
  });

  afterEach(() => vi.restoreAllMocks());

  it("uses the active session name as the scan heading without subtext", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <ThemeProvider>
          <AuthenticatedApp />
        </ThemeProvider>
      </LocaleProvider>,
    );

    await user.click(await screen.findByRole("button", { name: "Continue Spring shelves" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Spring shelves" })).toBeInTheDocument();
    expect(screen.queryByText("Each barcode is saved to Spring shelves in the order it is entered.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Summary" })).toBeInTheDocument();
  });
});
