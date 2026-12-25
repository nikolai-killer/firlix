import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScanRecord } from "../api/types";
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
      if (pathname === "/api/v1/catalog/duplicate-ean-count") return jsonResponse({ duplicateEanCount: 0 });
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

  it("imports a named session from the chooser and opens its summary before continuing", async () => {
    const restored = { ...savedSession, id: "restored", name: "Restored count", totalScans: 0, matchedScans: 0 };
    const requests: RequestInit[] = [];
    const defaultFetch = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/api/v1/sessions/import") {
        requests.push(init ?? {});
        return jsonResponse(restored);
      }
      if (pathname === "/api/v1/sessions/restored") return jsonResponse(restored);
      if (pathname === "/api/v1/sessions/restored/scans") return jsonResponse([]);
      if (pathname === "/api/v1/sessions/restored/items") return jsonResponse([{
        companyName: "Supplier", articleNumber: "A1", description: "Imported toy",
        ean: "00042", count: 12, importedCount: 12, unitPrice: "2.50", summedPrice: "30.00",
      }]);
      return defaultFetch(input, init);
    });
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><ThemeProvider><AuthenticatedApp /></ThemeProvider></LocaleProvider>);

    const entry = await screen.findByRole("region", { name: "Session Import" });
    await user.click(within(entry).getByRole("button", { name: "Import CSV" }));
    const dialog = screen.getByRole("dialog", { name: "Session Import" });
    await user.type(within(dialog).getByRole("textbox", { name: "Session name" }), "  Restored count  ");
    const file = new File(["Firlix CSV"], "export.csv", { type: "text/csv" });
    await user.upload(within(dialog).getByLabelText("CSV file"), file);
    await user.click(within(dialog).getByRole("button", { name: "Import session" }));

    expect(await screen.findByRole("heading", { name: "Restored count", level: 1 })).toBeInTheDocument();
    expect(await screen.findByText("Imported toy")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /reduce count for imported toy/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download CSV" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe("POST");
    expect(new Headers(requests[0].headers).get("X-CSRF-Token")).toBe("csrf");
    const body = requests[0].body as FormData;
    expect(body.get("name")).toBe("Restored count");
    expect(body.get("file")).toBe(file);

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("button", { name: "Summary" })).toBeInTheDocument();
  });

  it("keeps the German import dialog open with the selected file when the CSV is rejected", async () => {
    const defaultFetch = vi.mocked(fetch).getMockImplementation()!;
    const importRequests = vi.fn(() => new Response(JSON.stringify({
      code: "invalid_session_import", message: "Zeile 2: Der Gesamtpreis stimmt nicht mit den angegebenen Werten überein.",
    }), { status: 422, headers: { "Content-Type": "application/json" } }));
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (new URL(String(input)).pathname === "/api/v1/sessions/import") return importRequests();
      return defaultFetch(input, init);
    });
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="de"><ThemeProvider><AuthenticatedApp /></ThemeProvider></LocaleProvider>);

    const entry = await screen.findByRole("region", { name: "Session Import" });
    const opener = within(entry).getByRole("button", { name: "CSV importieren" });
    await user.click(opener);
    const dialog = within(screen.getByRole("dialog", { name: "Session Import" }));
    const submit = dialog.getByRole("button", { name: "Session importieren" });
    await user.click(submit);
    expect(dialog.getByText("Wähle eine CSV-Datei aus.")).toBeInTheDocument();
    expect(dialog.getByText("Gib einen Namen für die neue Session ein.")).toBeInTheDocument();
    expect(importRequests).not.toHaveBeenCalled();

    const name = dialog.getByRole("textbox", { name: "Sessionname" });
    const file = dialog.getByLabelText("CSV-Datei") as HTMLInputElement;
    await user.type(name, "Neue Inventur");
    await user.upload(file, new File(["bad total"], "export.csv", { type: "text/csv" }));
    await user.click(submit);

    expect(await dialog.findByRole("alert")).toHaveTextContent("Zeile 2: Der Gesamtpreis stimmt nicht");
    expect(name).toHaveValue("Neue Inventur");
    expect(file.files?.[0]?.name).toBe("export.csv");
    expect(importRequests).toHaveBeenCalledTimes(1);
    await user.click(dialog.getByRole("button", { name: "Abbrechen" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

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
      discountPercent: "0",
      priority: "10.2500",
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
    expect(within(dialog).getByLabelText("Priority")).toHaveValue("10");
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
    const priorityInput = within(finalDialog).getByLabelText("Priority");
    await user.clear(priorityInput);
    await user.type(priorityInput, "10,25");
    await user.click(within(finalDialog).getByRole("button", { name: "Create supplier" }));

    expect(await screen.findByRole("textbox", { name: "Supplier name" })).toHaveValue(createdSupplier.name);
    expect(window.location.pathname).toBe("/catalog/suppliers/company-new");
    expect(await screen.findByText("Supplier created.")).toHaveAttribute("role", "status");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(creationRequests).toHaveLength(1);
    expect(creationRequests[0].body).toBe(JSON.stringify({ name: createdSupplier.name, discountPercent: "0", priority: "10.25" }));
  });

  it("confirms and cancels supplier deletion from both the overview and detail", async () => {
    const activeSuppliers = [...suppliers];
    const deleteRequests: string[] = [];
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname } = new URL(String(input));
      const method = (init?.method ?? "GET").toUpperCase();
      if (pathname === "/api/v1/auth/session") return jsonResponse({ authenticated: true, csrfToken: "csrf" });
      if (pathname === "/api/v1/companies" && method === "GET") return jsonResponse({ companies: activeSuppliers });
      if (pathname === "/api/v1/catalog/duplicate-ean-count" && method === "GET") return jsonResponse({ duplicateEanCount: 0 });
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
    expect(dialog).toHaveTextContent(/north star books.*catalog items.*existing inventory sessions are unchanged.*cannot be undone/i);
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
    expect(screen.getByText(/supplier and its catalog items permanently deleted/i)).toBeInTheDocument();
  });

  it("keeps a supplier visible and reports a clear error when deletion fails", async () => {
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname } = new URL(String(input));
      const method = (init?.method ?? "GET").toUpperCase();
      if (pathname === "/api/v1/auth/session") return jsonResponse({ authenticated: true, csrfToken: "csrf" });
      if (pathname === "/api/v1/companies" && method === "GET") return jsonResponse({ companies: suppliers });
      if (pathname === "/api/v1/catalog/duplicate-ean-count" && method === "GET") return jsonResponse({ duplicateEanCount: 0 });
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
    expect(within(dialog).getByLabelText("Priorität")).toHaveValue("10");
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

  it("uses the active session name as the scan heading and continues scanning from the summary", async () => {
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

    await user.click(screen.getByRole("button", { name: "Summary" }));
    await user.click(await screen.findByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("textbox", { name: "Scan a barcode" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: savedSession.name })).toBeInTheDocument();
  });

  it("continues scanning a different saved session from its summary", async () => {
    const otherSession = { ...savedSession, id: "session-456", name: "Autumn shelves", totalScans: 1, matchedScans: 0 };
    const defaultFetch = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/api/v1/sessions") return jsonResponse({ sessions: [savedSession, otherSession] });
      if (pathname === "/api/v1/sessions/session-456") return jsonResponse(otherSession);
      if (pathname === "/api/v1/sessions/session-456/items") return jsonResponse({ items: [] });
      if (pathname === "/api/v1/sessions/session-456/scans") return jsonResponse({ records: [
        { id: "scan-autumn", status: "not_found", ean: "000999", scannedAt: "2026-12-19T10:00:00Z" },
      ] });
      return defaultFetch(input, init);
    });

    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="de"><ThemeProvider><AuthenticatedApp /></ThemeProvider></LocaleProvider>);
    await user.click(await screen.findByRole("button", { name: "Spring shelves fortsetzen" }));
    expect(screen.getByRole("heading", { level: 1, name: savedSession.name })).toBeInTheDocument();

    const sidebar = within(screen.getByRole("complementary", { name: "Anwendungsnavigation" }));
    await user.click(sidebar.getByRole("button", { name: "Sessions" }));
    const otherSessionButton = await screen.findByRole("button", { name: "Autumn shelves fortsetzen" });
    await user.click(within(otherSessionButton.closest("li")!).getByRole("button", { name: "Zusammenfassung" }));
    await user.click(await screen.findByRole("button", { name: "Fortsetzen" }));

    expect(await screen.findByRole("textbox", { name: "Barcode scannen" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: otherSession.name })).toBeInTheDocument();
    expect(sidebar.getByRole("button", { name: "Scannen" })).toHaveAttribute("aria-current", "page");
    expect(await within(screen.getByRole("region", { name: "Letzte Scans" })).findByText("000999")).toBeInTheDocument();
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
    await user.click(screen.getByRole("button", { name: "Rückgängig" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(atlas.ean);
  });

  const atlasScan: ScanRecord = {
    id: "scan-atlas", description: "Atlas", status: "matched", ean: "000101",
    scannedAt: "2026-12-19T08:00:00Z",
  };

  function mockScanUndo(records: ScanRecord[]) {
    const deletions: { id: string; csrfToken: string | null }[] = [];
    const defaultFetch = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input));
      const scansPath = "/api/v1/sessions/session-123/scans";
      if (pathname === scansPath) return jsonResponse({ records });
      const matched = records.filter((record) => record.status === "matched");
      if (pathname === "/api/v1/sessions/session-123") {
        return jsonResponse({ ...savedSession, totalScans: records.length, matchedScans: matched.length });
      }
      if (pathname === "/api/v1/sessions/session-123/items") {
        return jsonResponse({ items: matched.length ? [{
          id: "atlas", description: "Atlas", companyName: "North Star Books", articleNumber: "A-01",
          ean: atlasScan.ean, count: matched.length, unitPrice: "4.00", summedPrice: (matched.length * 4).toFixed(2),
        }] : [] });
      }
      if (pathname.startsWith(`${scansPath}/`) && init?.method === "DELETE") {
        const id = pathname.slice(scansPath.length + 1);
        deletions.push({ id, csrfToken: new Headers(init.headers).get("X-CSRF-Token") });
        if (records[0]?.id !== id) {
          return new Response(JSON.stringify({ code: "scan_undo_stale", message: "Scan changed." }), {
            status: 409,
            headers: { "Content-Type": "application/json" },
          });
        }
        records.shift();
        return new Response(null, { status: 204 });
      }
      return defaultFetch(input, init);
    });
    return deletions;
  }

  it("confirms and repeatedly undoes individual saved scans, then disables undo when empty", async () => {
    const records: ScanRecord[] = [
      { id: "scan-unknown", status: "not_found", ean: "000999", scannedAt: "2026-12-19T08:02:00Z" },
      { ...atlasScan, id: "scan-atlas-again", scannedAt: "2026-12-19T08:01:00Z" },
      atlasScan,
    ];
    const deletions = mockScanUndo(records);
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="de"><ThemeProvider><AuthenticatedApp /></ThemeProvider></LocaleProvider>);
    await user.click(await screen.findByRole("button", { name: "Spring shelves fortsetzen" }));

    const undo = screen.getByRole("button", { name: "Rückgängig" });
    expect(undo).toHaveClass("button--quiet");
    expect(undo.nextElementSibling).toBe(screen.getByRole("button", { name: "Zusammenfassung" }));
    await waitFor(() => expect(undo).toBeEnabled());
    const recent = within(screen.getByRole("region", { name: "Letzte Scans" }));
    const items = within(screen.getByRole("region", { name: "Artikel in dieser Session" }));
    async function openUndo() {
      await user.click(undo);
      return screen.getByRole("dialog", { name: "Scan rückgängig machen?" });
    }
    async function confirm(dialog: HTMLElement) {
      await user.click(within(dialog).getByRole("button", { name: "Rückgängig" }));
      await waitFor(() => expect(dialog).not.toBeVisible());
    }

    let dialog = await openUndo();
    expect(dialog).toHaveTextContent(/Nicht gefunden.*000999/);
    await user.click(within(dialog).getByRole("button", { name: "Abbrechen" }));
    expect(undo).toHaveFocus();
    expect(deletions).toEqual([]);

    await confirm(await openUndo());
    expect(recent.queryByText("000999")).not.toBeInTheDocument();
    expect(items.getByText("Gesamtpreis: 8,00 €")).toBeInTheDocument();

    dialog = await openUndo();
    expect(dialog).toHaveTextContent(/Atlas.*000101/);
    await confirm(dialog);
    expect(recent.getByText("1 Artikel")).toBeInTheDocument();
    expect(items.getByText("Gesamtpreis: 4,00 €")).toBeInTheDocument();

    await confirm(await openUndo());
    expect(items.getByText("Gesamtpreis: 0,00 €")).toBeInTheDocument();
    expect(undo).toBeDisabled();
    expect(screen.getByText("Scan rückgängig gemacht.")).toHaveAttribute("role", "status");
    expect(deletions).toEqual(["scan-unknown", "scan-atlas-again", "scan-atlas"].map((id) => ({ id, csrfToken: "csrf" })));

    await user.click(screen.getByRole("button", { name: "Zusammenfassung" }));
    expect((await screen.findByText("Scanversuche")).parentElement).toHaveTextContent("Scanversuche0");
    expect(screen.getByText("Treffer").parentElement).toHaveTextContent("Treffer0");
  });

  it("shows only the item name and added quantity when confirming an undo of a quantity scan", async () => {
    const quantity: ScanRecord = {
      id: "quantity", status: "quantity_added", ean: "500", scannedAt: "2026-12-19T08:02:00Z",
      description: "Atlas", quantity: 50, quantityAfterScan: 55, quantityContribution: 50, quantityTargetId: atlasScan.id,
    };
    const deletions = mockScanUndo([quantity, atlasScan]);
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="de"><ThemeProvider><AuthenticatedApp /></ThemeProvider></LocaleProvider>);
    await user.click(await screen.findByRole("button", { name: "Spring shelves fortsetzen" }));

    const undo = screen.getByRole("button", { name: "Rückgängig" });
    await waitFor(() => expect(undo).toBeEnabled());
    await user.click(undo);
    const dialog = screen.getByRole("dialog", { name: "Scan rückgängig machen?" });
    expect(dialog).toHaveAccessibleDescription("Atlas · +50");

    await user.click(within(dialog).getByRole("button", { name: "Rückgängig" }));
    await waitFor(() => expect(dialog).not.toBeVisible());
    expect(deletions).toEqual([{ id: quantity.id, csrfToken: "csrf" }]);
  });

  it("closes a stale confirmation and shows the actual latest scan on reopening", async () => {
    const records = [atlasScan];
    const deletions = mockScanUndo(records);
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><ThemeProvider><AuthenticatedApp /></ThemeProvider></LocaleProvider>);
    await user.click(await screen.findByRole("button", { name: "Continue Spring shelves" }));

    const undo = screen.getByRole("button", { name: "Undo" });
    await waitFor(() => expect(undo).toBeEnabled());
    await user.click(undo);
    let dialog = screen.getByRole("dialog", { name: "Undo this scan?" });
    expect(dialog).toHaveTextContent(/Atlas.*000101/);

    records.unshift({ id: "scan-ambiguous", status: "ambiguous", ean: "000102", scannedAt: "2026-12-19T08:01:00Z" });
    await user.click(within(dialog).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(dialog).not.toBeVisible());
    expect(screen.getByRole("alert")).toHaveTextContent("The latest scan changed. Open Undo again.");
    expect(records).toHaveLength(2);

    await user.click(undo);
    dialog = screen.getByRole("dialog", { name: "Undo this scan?" });
    expect(dialog).toHaveTextContent(/Ambiguous match.*000102/);

    records.length = 0;
    await user.click(within(dialog).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(dialog).not.toBeVisible());
    expect(undo).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("There are no scans left to undo.");
    expect(deletions).toEqual([atlasScan.id, "scan-ambiguous"].map((id) => ({ id, csrfToken: "csrf" })));
  });
});
