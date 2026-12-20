import { render, screen, waitFor } from "@testing-library/react";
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

  it("lists saved sessions and resumes the selected one", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ sessions: [savedSession] }));
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><SessionChooser csrfToken="csrf" onSelect={onSelect} /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /continue session spring shelves/i }));

    expect(onSelect).toHaveBeenCalledWith(savedSession);
    expect(screen.getByText(/14 scans/)).toBeInTheDocument();
    expect(screen.getByText(/12 matched/)).toBeInTheDocument();
  });

  it("requires confirmation before removing a session and clears it from the list", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ sessions: [savedSession] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const onSessionRemoved = vi.fn();
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <SessionChooser csrfToken="csrf" onSelect={vi.fn()} onSessionRemoved={onSessionRemoved} />
      </LocaleProvider>,
    );

    await user.click(await screen.findByRole("button", { name: /remove session spring shelves/i }));

    await waitFor(() => expect(onSessionRemoved).toHaveBeenCalledWith(savedSession.id));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/permanently remove session spring shelves/i));
    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/sessions\/session-123$/),
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(new Headers(vi.mocked(fetch).mock.calls.at(-1)?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf");
    expect(screen.queryByRole("button", { name: /continue session spring shelves/i })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/session removed/i);
  });

  it("does not remove a session when confirmation is canceled", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ sessions: [savedSession] }));
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><SessionChooser csrfToken="csrf" onSelect={vi.fn()} /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /remove session spring shelves/i }));

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /continue session spring shelves/i })).toBeInTheDocument();
  });
});
