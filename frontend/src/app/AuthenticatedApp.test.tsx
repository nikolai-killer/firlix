import { render, screen, waitFor, within } from "@testing-library/react";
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

const suppliers = [
  { id: "company-woodland", name: "Woodland Press", discountPercent: "15", priority: "9", itemCount: 1 },
  { id: "company-north-star", name: "North Star Books", discountPercent: "10", priority: "1.5", itemCount: 1 },
  { id: "company-lantern", name: "Little Lantern", discountPercent: "5", priority: "2", itemCount: 0 },
];

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("AuthenticatedApp", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/api/v1/auth/session") return jsonResponse({ authenticated: true, csrfToken: "csrf" });
      if (pathname === "/api/v1/sessions") return jsonResponse({ sessions: [savedSession] });
      if (pathname === "/api/v1/sessions/session-123") return jsonResponse(savedSession);
      if (pathname === "/api/v1/sessions/session-123/scans") return jsonResponse({ records: [] });
      if (pathname === "/api/v1/sessions/session-123/items") return jsonResponse({ items: [] });
      if (pathname === "/api/v1/preferences/not-found-sound") return jsonResponse({ soundKey: "fail1" });
      if (pathname === "/api/v1/companies") return jsonResponse({ companies: suppliers });
      if (pathname === "/api/v1/companies/company-north-star/items") {
        return jsonResponse({ items: [{
          id: "item-north-star",
          companyId: "company-north-star",
          articleNumber: "010",
          description: "Atlas",
          ean: "000101",
          nettoPrice: "9.50",
        }] });
      }
      if (pathname.startsWith("/api/v1/companies/") && pathname.endsWith("/items")) return jsonResponse({ items: [] });
      throw new Error(`Unexpected API request: ${pathname}`);
    }));
  });

  afterEach(() => vi.restoreAllMocks());

  it("browses suppliers by priority and restores detail through browser history and refresh", async () => {
    const user = userEvent.setup();
    const app = () => (
      <LocaleProvider initialLocale="en">
        <ThemeProvider>
          <AuthenticatedApp />
        </ThemeProvider>
      </LocaleProvider>
    );
    const { unmount } = render(app());

    await user.click((await screen.findAllByRole("button", { name: "Catalog" }))[0]);

    const supplierLinks = await screen.findAllByRole("link", { name: /priority/i });
    expect(supplierLinks.map((link) => link.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "North Star Books Priority 1.5",
      "Little Lantern Priority 2",
      "Woodland Press Priority 9",
    ]);

    await user.click(screen.getByRole("link", { name: /north star books.*priority 1\.5/i }));
    expect(window.location.pathname).toBe("/catalog/suppliers/company-north-star");
    expect(await screen.findByRole("textbox", { name: "Supplier name" })).toHaveValue("North Star Books");
    expect(await screen.findByRole("row", { name: /atlas/i })).toBeInTheDocument();

    window.history.back();
    await waitFor(() => expect(window.location.pathname).toBe("/catalog"));
    expect(await screen.findByRole("link", { name: /north star books.*priority 1\.5/i })).toBeInTheDocument();

    window.history.forward();
    await waitFor(() => expect(window.location.pathname).toBe("/catalog/suppliers/company-north-star"));
    expect(await screen.findByRole("textbox", { name: "Supplier name" })).toHaveValue("North Star Books");

    unmount();
    render(app());
    expect(await screen.findByRole("textbox", { name: "Supplier name" })).toHaveValue("North Star Books");
    expect(await screen.findByRole("row", { name: /atlas/i })).toBeInTheDocument();
  });

  it("restores a direct supplier URL after authentication", async () => {
    window.history.replaceState(null, "", "/catalog/suppliers/company-north-star");
    render(
      <LocaleProvider initialLocale="en">
        <ThemeProvider>
          <AuthenticatedApp />
        </ThemeProvider>
      </LocaleProvider>,
    );

    expect(await screen.findByRole("textbox", { name: "Supplier name" })).toHaveValue("North Star Books");
    expect(await screen.findByRole("row", { name: /atlas/i })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/catalog/suppliers/company-north-star");
  });

  it("reports unavailable suppliers and links back to the overview", async () => {
    window.history.replaceState(null, "", "/catalog/suppliers/company-missing");
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <ThemeProvider>
          <AuthenticatedApp />
        </ThemeProvider>
      </LocaleProvider>,
    );

    expect(await screen.findByRole("heading", { name: /supplier unavailable/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to suppliers/i })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/catalog/suppliers/company-missing");

    await user.click(screen.getByRole("link", { name: /back to suppliers/i }));
    expect(window.location.pathname).toBe("/catalog");
    expect(await screen.findByRole("link", { name: /north star books.*priority 1\.5/i })).toBeInTheDocument();
  });

  it("confirms and cancels supplier deletion from both the overview and detail", async () => {
    const activeSuppliers = [...suppliers];
    const deleteRequests: string[] = [];
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname } = new URL(String(input));
      const method = (init?.method ?? "GET").toUpperCase();
      if (pathname === "/api/v1/auth/session") return jsonResponse({ authenticated: true, csrfToken: "csrf" });
      if (pathname === "/api/v1/companies" && method === "GET") return jsonResponse({ companies: activeSuppliers });
      if (pathname.endsWith("/items") && method === "GET") return jsonResponse({ items: [] });
      const supplierDelete = pathname.match(/^\/api\/v1\/companies\/([^/]+)$/);
      if (supplierDelete && method === "DELETE") {
        deleteRequests.push(supplierDelete[1]);
        const remaining = activeSuppliers.filter((supplier) => supplier.id !== supplierDelete[1]);
        activeSuppliers.splice(0, activeSuppliers.length, ...remaining);
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected API request: ${method} ${pathname}`);
    });

    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <ThemeProvider>
          <AuthenticatedApp />
        </ThemeProvider>
      </LocaleProvider>,
    );

    await user.click((await screen.findAllByRole("button", { name: "Catalog" }))[0]);
    const overviewDelete = await screen.findByRole("button", { name: "Permanently delete supplier North Star Books" });
    await user.click(overviewDelete);

    expect(window.location.pathname).toBe("/catalog");
    let dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    expect(dialog).toHaveTextContent(/north star books.*catalog items.*matched scan history.*session-summary counts.*not[- ]found and ambiguous.*remain recorded/i);
    await user.click(within(dialog).getByRole("button", { name: "Keep supplier" }));
    expect(window.location.pathname).toBe("/catalog");
    expect(screen.getByRole("link", { name: /north star books.*priority 1\.5/i })).toBeInTheDocument();
    expect(deleteRequests).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Permanently delete supplier North Star Books" }));
    dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    await user.click(within(dialog).getByRole("button", { name: "Delete supplier permanently" }));
    await waitFor(() => expect(deleteRequests).toEqual(["company-north-star"]));
    expect(window.location.pathname).toBe("/catalog");
    expect(screen.queryByRole("link", { name: /north star books/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /little lantern.*priority 2/i })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: /little lantern.*priority 2/i }));
    expect(window.location.pathname).toBe("/catalog/suppliers/company-lantern");
    await user.click(await screen.findByRole("button", { name: "Permanently delete supplier Little Lantern" }));
    dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    await user.click(within(dialog).getByRole("button", { name: "Keep supplier" }));
    expect(window.location.pathname).toBe("/catalog/suppliers/company-lantern");
    expect(screen.getByRole("textbox", { name: "Supplier name" })).toHaveValue("Little Lantern");
    expect(deleteRequests).toEqual(["company-north-star"]);

    await user.click(screen.getByRole("button", { name: "Permanently delete supplier Little Lantern" }));
    dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    await user.click(within(dialog).getByRole("button", { name: "Delete supplier permanently" }));
    await waitFor(() => expect(window.location.pathname).toBe("/catalog"));
    expect(deleteRequests).toEqual(["company-north-star", "company-lantern"]);
    expect(screen.queryByRole("link", { name: /little lantern/i })).not.toBeInTheDocument();
    expect(screen.getByText(/supplier.*matched scan history.*session-summary counts.*permanently deleted/i)).toBeInTheDocument();
  });

  it("keeps a supplier visible and reports a clear error when deletion fails", async () => {
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname } = new URL(String(input));
      const method = (init?.method ?? "GET").toUpperCase();
      if (pathname === "/api/v1/auth/session") return jsonResponse({ authenticated: true, csrfToken: "csrf" });
      if (pathname === "/api/v1/companies" && method === "GET") return jsonResponse({ companies: suppliers });
      if (pathname.endsWith("/items") && method === "GET") return jsonResponse({ items: [] });
      if (pathname === "/api/v1/companies/company-north-star" && method === "DELETE") {
        return new Response(JSON.stringify({ code: "service_unavailable", message: "Supplier deletion failed." }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }
      throw new Error(`Unexpected API request: ${method} ${pathname}`);
    });

    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <ThemeProvider>
          <AuthenticatedApp />
        </ThemeProvider>
      </LocaleProvider>,
    );

    await user.click((await screen.findAllByRole("button", { name: "Catalog" }))[0]);
    await user.click(await screen.findByRole("button", { name: "Permanently delete supplier North Star Books" }));
    const dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    await user.click(within(dialog).getByRole("button", { name: "Delete supplier permanently" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Supplier deletion failed.");
    expect(window.location.pathname).toBe("/catalog");
    expect(screen.getByRole("link", { name: /north star books.*priority 1\.5/i })).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toHaveTextContent(/permanently deleted/i);
  });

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
