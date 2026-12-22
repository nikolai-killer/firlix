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

    const table = await screen.findByRole("table", { name: "Suppliers" });
    expect(within(table).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "North Star Books", "Little Lantern", "Woodland Press",
    ]);

    await user.click(screen.getByRole("link", { name: "North Star Books" }));
    expect(window.location.pathname).toBe("/catalog/suppliers/company-north-star");
    expect(await screen.findByRole("textbox", { name: "Supplier name" })).toHaveValue("North Star Books");
    expect(await screen.findByRole("row", { name: /atlas/i })).toBeInTheDocument();

    window.history.back();
    await waitFor(() => expect(window.location.pathname).toBe("/catalog"));
    expect(await screen.findByRole("link", { name: "North Star Books" })).toBeInTheDocument();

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

  it("opens the overview from Supplier details using the sidebar Katalog button", async () => {
    window.history.replaceState(null, "", "/catalog/suppliers/company-north-star");
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="de">
        <ThemeProvider>
          <AuthenticatedApp />
        </ThemeProvider>
      </LocaleProvider>,
    );

    expect(await screen.findByRole("heading", { level: 1, name: "North Star Books" })).toBeInTheDocument();
    const sidebar = screen.getByRole("complementary");
    await user.click(within(sidebar).getByRole("button", { name: "Katalog" }));

    expect(await screen.findByRole("table", { name: "Lieferanten" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/catalog");
  });

  it.each([
    "/catalog/suppliers/company-missing",
    "/catalog/suppliers/company-north-star/extra",
    "/catalog/suppliers/%ZZ",
  ])("falls back to the overview from %s", async (path) => {
    window.history.replaceState(null, "", path);
    const historyLength = window.history.length;
    render(
      <LocaleProvider initialLocale="en">
        <ThemeProvider>
          <AuthenticatedApp />
        </ThemeProvider>
      </LocaleProvider>,
    );

    expect(await screen.findByRole("table", { name: "Suppliers" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/catalog");
    expect(window.history.length).toBe(historyLength);
  });

  it("creates a supplier from the overview and opens its details", async () => {
    const createdSupplier = {
      id: "company-new",
      name: "Riverbank Books",
      discountPercent: "12",
      priority: "10",
      itemCount: 0,
    };
    const creationRequests: RequestInit[] = [];
    const defaultFetch = vi.mocked(fetch).getMockImplementation();
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/api/v1/companies" && (init?.method ?? "GET").toUpperCase() === "POST") {
        creationRequests.push(init ?? {});
        return jsonResponse(createdSupplier);
      }
      return defaultFetch!(input, init);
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
    await user.click(await screen.findByRole("button", { name: "Add supplier" }));

    const dialog = screen.getByRole("dialog", { name: "Add a supplier" });
    expect(within(dialog).getByRole("textbox", { name: "Supplier name" })).toBeInTheDocument();
    expect(within(dialog).getByRole("spinbutton", { name: "Discount (%)" })).toHaveValue(0);
    expect(within(dialog).getByRole("spinbutton", { name: "Priority" })).toHaveValue(10);
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(creationRequests).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Add supplier" }));
    const reopenedDialog = screen.getByRole("dialog", { name: "Add a supplier" });
    const nameInput = within(reopenedDialog).getByRole("textbox", { name: "Supplier name" });
    await user.type(nameInput, " ");
    await user.click(within(reopenedDialog).getByRole("button", { name: "Create supplier" }));
    expect(within(reopenedDialog).getByRole("alert")).toHaveTextContent("Enter a supplier name.");
    expect(creationRequests).toHaveLength(0);

    await user.click(reopenedDialog);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(creationRequests).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Add supplier" }));
    const finalDialog = screen.getByRole("dialog", { name: "Add a supplier" });
    const finalNameInput = within(finalDialog).getByRole("textbox", { name: "Supplier name" });
    await user.type(finalNameInput, createdSupplier.name);
    await user.click(within(finalDialog).getByRole("button", { name: "Create supplier" }));

    expect(await screen.findByRole("textbox", { name: "Supplier name" })).toHaveValue(createdSupplier.name);
    expect(window.location.pathname).toBe("/catalog/suppliers/company-new");
    expect(await screen.findByText("Supplier created.")).toHaveAttribute("role", "status");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(creationRequests).toHaveLength(1);
    expect(creationRequests[0].body).toBe(JSON.stringify({ name: createdSupplier.name, discountPercent: "0", priority: "10" }));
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
    await user.click(await screen.findByRole("button", { name: /delete north star books/i }));

    expect(window.location.pathname).toBe("/catalog");
    let dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    expect(dialog).toHaveTextContent(/north star books.*catalog items.*matched scan history.*session-summary counts.*cannot be undone/i);
    await user.click(within(dialog).getByRole("button", { name: "Keep supplier" }));
    expect(window.location.pathname).toBe("/catalog");
    expect(screen.getByRole("link", { name: "North Star Books" })).toBeInTheDocument();
    expect(deleteRequests).toEqual([]);

    await user.click(screen.getByRole("button", { name: /delete north star books/i }));
    dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    await user.click(within(dialog).getByRole("button", { name: "Delete supplier permanently" }));
    await waitFor(() => expect(deleteRequests).toEqual(["company-north-star"]));
    expect(window.location.pathname).toBe("/catalog");
    expect(screen.queryByRole("link", { name: /north star books/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Little Lantern" })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Little Lantern" }));
    expect(window.location.pathname).toBe("/catalog/suppliers/company-lantern");
    await user.click(await screen.findByRole("button", { name: /delete little lantern/i }));
    dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    await user.click(within(dialog).getByRole("button", { name: "Keep supplier" }));
    expect(window.location.pathname).toBe("/catalog/suppliers/company-lantern");
    expect(screen.getByRole("textbox", { name: "Supplier name" })).toHaveValue("Little Lantern");
    expect(deleteRequests).toEqual(["company-north-star"]);

    await user.click(screen.getByRole("button", { name: /delete little lantern/i }));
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
    await user.click(await screen.findByRole("button", { name: /delete north star books/i }));
    const dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    await user.click(within(dialog).getByRole("button", { name: "Delete supplier permanently" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Supplier deletion failed.");
    expect(window.location.pathname).toBe("/catalog");
    expect(screen.getByRole("link", { name: "North Star Books" })).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toHaveTextContent(/permanently deleted/i);
  });

  it("keeps supplier creation labels, validation, and status in German", async () => {
    const createdSupplier = {
      id: "company-new-de",
      name: "Bücherflut",
      discountPercent: "0",
      priority: "10",
      itemCount: 0,
    };
    const defaultFetch = vi.mocked(fetch).getMockImplementation();
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/api/v1/companies" && (init?.method ?? "GET").toUpperCase() === "POST") {
        return jsonResponse(createdSupplier);
      }
      return defaultFetch!(input, init);
    });

    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="de">
        <ThemeProvider>
          <AuthenticatedApp />
        </ThemeProvider>
      </LocaleProvider>,
    );

    await user.click((await screen.findAllByRole("button", { name: "Katalog" }))[0]);
    await user.click(await screen.findByRole("button", { name: "Lieferant hinzufügen" }));

    const dialog = screen.getByRole("dialog", { name: "Lieferant hinzufügen" });
    const nameInput = within(dialog).getByRole("textbox", { name: "Lieferantenname" });
    expect(within(dialog).getByRole("spinbutton", { name: "Rabatt (%)" })).toHaveValue(0);
    expect(within(dialog).getByRole("spinbutton", { name: "Priorität" })).toHaveValue(10);
    await user.type(nameInput, " ");
    await user.click(within(dialog).getByRole("button", { name: "Lieferant erstellen" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Gib einen Lieferantennamen ein.");

    await user.clear(nameInput);
    await user.type(nameInput, createdSupplier.name);
    await user.click(within(dialog).getByRole("button", { name: "Lieferant erstellen" }));

    expect(await screen.findByRole("textbox", { name: "Lieferantenname" })).toHaveValue(createdSupplier.name);
    expect(window.location.pathname).toBe("/catalog/suppliers/company-new-de");
    expect(await screen.findByText("Lieferant erstellt.")).toHaveAttribute("role", "status");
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
    expect(screen.getByText("Total price: €0.00")).toBeInTheDocument();
  });

  it("shows the matched price total on the live scan page and updates it after a scan", async () => {
    const atlas = {
      id: "atlas", companyName: "North Star Books", articleNumber: "A-01",
      description: "Atlas", ean: "000101", count: 2, unitPrice: "Varies", summedPrice: "7.00",
      latestScanAt: "2026-12-19T08:00:00Z",
    };
    const puzzle = {
      id: "puzzle", companyName: "Woodland Press", articleNumber: "P-02",
      description: "Puzzle", ean: "000102", count: 1, unitPrice: "1.15", summedPrice: "1.15",
      latestScanAt: "2026-12-19T09:00:00Z",
    };
    const defaultFetch = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/api/v1/sessions/session-123/items") return jsonResponse({ items: [atlas, puzzle] });
      if (pathname === "/api/v1/sessions/session-123/scans") {
        if (init?.method === "POST") {
          const scannedAt = "2026-12-19T10:30:00Z";
          return jsonResponse({
            record: { id: "scan-new", status: "matched", ean: atlas.ean, scannedAt },
            itemSummary: { ...atlas, count: 3, summedPrice: "11.00", latestScanAt: scannedAt },
          });
        }
        return jsonResponse({ records: [
          { id: "unmatched", status: "not_found", ean: "000901", scannedAt: "2026-12-19T10:00:00Z" },
          { id: "ambiguous", status: "ambiguous", ean: "000902", scannedAt: "2026-12-19T10:15:00Z" },
        ] });
      }
      return defaultFetch(input, init);
    });

    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="de"><ThemeProvider><AuthenticatedApp /></ThemeProvider></LocaleProvider>);
    await user.click(await screen.findByRole("button", { name: "Spring shelves fortsetzen" }));

    const items = within(await screen.findByRole("region", { name: "Artikel in dieser Session" }));
    expect(items.getByText("2 Artikel")).toBeInTheDocument();
    expect(items.getByText("Gesamtpreis: 8,15 €")).toBeInTheDocument();
    expect(items.queryByText(/preise verwenden/i)).not.toBeInTheDocument();
    expect(items.queryByRole("columnheader", { name: "Art.-Nr." })).not.toBeInTheDocument();
    expect(items.queryByText("A-01")).not.toBeInTheDocument();
    expect(items.getAllByRole("rowheader").map((item) => item.textContent)).toEqual(["Puzzle", "Atlas"]);

    const recent = within(screen.getByRole("region", { name: "Letzte Scans" }));
    expect(recent.queryByText(/neueste scans zuerst/i)).not.toBeInTheDocument();
    expect(recent.getByText("Nicht gefunden")).toBeInTheDocument();
    expect(recent.getByText("Mehrdeutige Zuordnung")).toBeInTheDocument();

    await user.type(screen.getByRole("textbox", { name: "Barcode scannen" }), `${atlas.ean}{Enter}`);
    expect(await items.findByText("Gesamtpreis: 12,15 €")).toBeInTheDocument();
    expect(items.getByText("2 Artikel")).toBeInTheDocument();
  });
});
