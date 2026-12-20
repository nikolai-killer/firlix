import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

describe("App", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));

  it("restores an unauthenticated state without requesting private session data", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ authenticated: false }));
    render(<App />);

    expect(await screen.findByRole("heading", { name: /bei firlix anmelden/i })).toBeInTheDocument();
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/auth\/session$/),
      expect.objectContaining({ credentials: "include" }),
    );
    expect(screen.queryByText(/spring shelves/i)).not.toBeInTheDocument();
  });
});
