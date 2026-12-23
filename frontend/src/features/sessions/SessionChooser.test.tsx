import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { SessionChooser } from "./SessionChooser";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const savedSession = {
  id: "session-123",
  name: "Spring shelves",
  createdAt: "2026-12-18T10:00:00Z",
  totalScans: 14,
  matchedScans: 12,
};

describe("SessionChooser", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => vi.restoreAllMocks());

  it("explains blank names and does not create a session", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ sessions: [] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><SessionChooser csrfToken="csrf" onSelect={vi.fn()} /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /create session/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/enter a session name/i);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("trims a new name and selects the created session", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ sessions: [] }))
      .mockResolvedValueOnce(jsonResponse({ ...savedSession, name: "New count" }));
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><SessionChooser csrfToken="csrf" onSelect={onSelect} /></LocaleProvider>);

    await user.type(await screen.findByRole("textbox", { name: /session name/i }), "  New count  ");
    await user.click(screen.getByRole("button", { name: /create session/i }));

    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: "New count" })));
    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/api\/v1\/sessions$/),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "New count" }),
      }),
    );
    expect(new Headers(vi.mocked(fetch).mock.calls.at(-1)?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf");
  });

  it("resumes from the session details and opens the summary separately", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ sessions: [savedSession] }));
    const onSelect = vi.fn();
    const onReview = vi.fn();
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <SessionChooser csrfToken="csrf" onSelect={onSelect} onReview={onReview} />
      </LocaleProvider>,
    );

    const row = within(await screen.findByRole("listitem"));
    const continueButton = row.getByRole("button", { name: "Continue Spring shelves" });
    const reviewButton = row.getByRole("button", { name: "Summary" });
    expect(row.getAllByRole("button")).toEqual([continueButton, reviewButton]);
    expect(row.getAllByText(/Spring shelves/)).toEqual([within(continueButton).getByText(savedSession.name)]);
    expect(row.queryByText(/scans|matched/i)).not.toBeInTheDocument();
    expect(continueButton).toHaveAccessibleDescription(/.+ · 12 items$/);

    await user.click(within(continueButton).getByText(/12 items/));
    expect(onSelect).toHaveBeenCalledWith(savedSession);
    expect(onReview).not.toHaveBeenCalled();

    await user.tab();
    expect(reviewButton).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onReview).toHaveBeenCalledWith(savedSession);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("shows only the matched item quantity in the German row details", async () => {
    const session = { ...savedSession, totalScans: 5, matchedScans: 3 };
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ sessions: [session] }));
    render(
      <LocaleProvider initialLocale="de">
        <SessionChooser csrfToken="csrf" onSelect={vi.fn()} onReview={vi.fn()} />
      </LocaleProvider>,
    );

    const row = within(await screen.findByRole("listitem"));
    expect(row.getByRole("button", { name: "Spring shelves fortsetzen" })).toHaveAccessibleDescription(/.+ · 3 Artikel$/);
    expect(row.queryByText(/Scans|Treffer/)).not.toBeInTheDocument();
    expect(row.getByRole("button", { name: "Zusammenfassung" })).toBeInTheDocument();
  });
});
