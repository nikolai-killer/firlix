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

  it("shows only continue and review actions for saved sessions", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ sessions: [savedSession] }));
    const onSelect = vi.fn();
    const onReview = vi.fn();
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <SessionChooser csrfToken="csrf" onSelect={onSelect} onReview={onReview} />
      </LocaleProvider>,
    );

    const continueButton = await screen.findByRole("button", { name: "Continue Spring shelves" });
    const reviewButton = screen.getByRole("button", { name: "Summary" });
    const sessionRow = screen.getByRole("heading", { name: "Spring shelves" }).closest("li");
    expect(sessionRow).not.toBeNull();
    expect(within(sessionRow as HTMLElement).getAllByRole("button")).toHaveLength(2);
    expect(screen.getByText(/14 scans/)).toBeInTheDocument();
    expect(screen.getByText(/12 matched/)).toBeInTheDocument();

    await user.click(continueButton);
    expect(onSelect).toHaveBeenCalledWith(savedSession);
    await user.click(reviewButton);
    expect(onReview).toHaveBeenCalledWith(savedSession);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("uses concise German labels for saved-session actions", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ sessions: [savedSession] }));
    render(
      <LocaleProvider initialLocale="de">
        <SessionChooser csrfToken="csrf" onSelect={vi.fn()} onReview={vi.fn()} />
      </LocaleProvider>,
    );

    expect(await screen.findByRole("button", { name: "Spring shelves fortsetzen" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Zusammenfassung" })).toBeInTheDocument();
  });
});
