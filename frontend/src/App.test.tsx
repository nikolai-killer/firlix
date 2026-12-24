import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

describe("App", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows the signed-out page in German regardless of browser preferences and without loading private data", async () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("en-GB");
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-GB", "en"]);
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ authenticated: false }));
    render(<App />);

    expect(await screen.findByRole("heading", { name: /bei firlix anmelden/i })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("lang", "de");
    expect(screen.getByRole("button", { name: "Dunkelmodus aktivieren" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /^(Sprache|Language)$/i })).not.toBeInTheDocument();
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/auth\/session$/),
      expect.objectContaining({ credentials: "include" }),
    );
    expect(new Headers(vi.mocked(fetch).mock.calls[0]?.[1]?.headers).get("Accept-Language")).toBe("de");
    expect(screen.queryByText(/spring shelves/i)).not.toBeInTheDocument();
  });

  it("shows German session-restoration status and failure without a language switcher", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
    render(<App />);

    expect(screen.getByRole("status")).toHaveTextContent("Anmeldestatus wird geprüft");
    expect(screen.queryByRole("group", { name: /^(Sprache|Language)$/i })).not.toBeInTheDocument();

    expect(await screen.findByRole("heading", { name: "Firlix ist nicht verfügbar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dunkelmodus aktivieren" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /^(Sprache|Language)$/i })).not.toBeInTheDocument();
  });
});
