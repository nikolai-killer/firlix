import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { CatalogPage } from "./CatalogPage";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

const suppliers = [
  { id: "company-woodland", name: "Woodland Press", discountPercent: "15", priority: "9", itemCount: 1 },
  { id: "company-north-star", name: "North Star Books", discountPercent: "12.50", priority: "1.5000", itemCount: 2 },
  { id: "company-lantern", name: "Little Lantern", discountPercent: "0.00", priority: "2", itemCount: 0 },
];

function item(id: string, companyId: string, articleNumber: string, description: string, ean: string, nettoPrice: string) {
  return {
    id,
    companyId,
    articleNumber,
    description,
    ean,
    nettoPrice,
  };
}

const itemsBySupplier: Record<string, ReturnType<typeof item>[]> = {
  "company-woodland": [item("item-woodland", "company-woodland", "001", "Oak shelf tag", "000100", "8.00")],
  "company-north-star": [
    item("item-north-1", "company-north-star", "010", "Atlas", "000101", "9.50"),
    item("item-north-2", "company-north-star", "011", "Map set", "000102", "12.00"),
  ],
  "company-lantern": [],
};

function mockCatalogFetch() {
  let duplicateEanCount = 2;
  vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const { pathname } = url;
    const method = (init?.method ?? "GET").toUpperCase();

    if (pathname === "/api/v1/companies" && method === "GET") {
      return jsonResponse({ companies: suppliers });
    }
    if (pathname === "/api/v1/catalog/duplicate-ean-count" && method === "GET") {
      return jsonResponse({ duplicateEanCount });
    }
    if (pathname === "/api/v1/companies" && method === "POST") {
      return jsonResponse({
        id: "company-new",
        name: "Little Lantern",
        discountPercent: "5",
        priority: "1",
        itemCount: 0,
      });
    }
    if (pathname.startsWith("/api/v1/companies/") && pathname.endsWith("/items") && method === "GET") {
      const companyId = pathname.split("/")[4];
      return jsonResponse({ items: itemsBySupplier[companyId] ?? [] });
    }
    if (pathname.startsWith("/api/v1/companies/") && method === "PATCH") {
      const companyId = pathname.split("/")[4];
      const current = suppliers.find((supplier) => supplier.id === companyId);
      return jsonResponse({
        ...(current ?? { id: companyId, name: "Unknown", discountPercent: "0", priority: "1", itemCount: 0 }),
        ...JSON.parse(String(init?.body ?? "{}")),
      });
    }
    if (pathname.startsWith("/api/v1/companies/") && method === "DELETE") {
      duplicateEanCount = 0;
      return new Response(null, { status: 204 });
    }
    if (pathname.startsWith("/api/v1/items/") && method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected API request: ${method} ${pathname}`);
  });
}

describe("CatalogPage", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/catalog");
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    { locale: "de", caption: "Lieferanten", columns: ["Lieferant", "Rabatt", "Priorität", "Artikel", "Aktionen"], values: [["12,5 %", "1,5", "2"], ["0 %", "2", "0"], ["15 %", "9", "1"]] },
    { locale: "en", caption: "Suppliers", columns: ["Supplier", "Discount", "Priority", "Items", "Actions"], values: [["12.5%", "1.5", "2"], ["0%", "2", "0"], ["15%", "9", "1"]] },
  ] as const)("shows localized Supplier columns in ascending priority order ($locale)", async ({ locale, caption, columns, values }) => {
    mockCatalogFetch();
    render(<LocaleProvider initialLocale={locale}><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    const table = await screen.findByRole("table", { name: caption });
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(columns);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getByRole("rowheader").textContent)).toEqual([
      "North Star Books", "Little Lantern", "Woodland Press",
    ]);
    expect(rows.map((row) => within(row).getAllByRole("cell").slice(0, 3)
      .map((cell) => cell.textContent?.replace(/\s/g, " ")))).toEqual(values);
  });

  it("opens addressable Supplier details from the row and the keyboard-accessible name", async () => {
    mockCatalogFetch();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    const row = await screen.findByRole("row", { name: /north star books/i });
    await user.click(within(row).getByRole("cell", { name: "1.5" }));
    expect(window.location.pathname).toBe("/catalog/suppliers/company-north-star");
    expect(await screen.findByRole("textbox", { name: /supplier name/i })).toHaveValue("North Star Books");
    expect(screen.getByLabelText(/priority/i)).toHaveValue("1.5");
    expect(screen.getByRole("heading", { name: /supplier items/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /import supplier file/i })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /atlas/i })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: /back to suppliers/i }));
    screen.getByRole("link", { name: "Woodland Press" }).focus();
    await user.keyboard("{Enter}");
    expect(window.location.pathname).toBe("/catalog/suppliers/company-woodland");
    expect(screen.getByRole("textbox", { name: /supplier name/i })).toHaveValue("Woodland Press");
    expect(await screen.findByRole("row", { name: /oak shelf tag/i })).toBeInTheDocument();
  });

  it("returns to the supplier's refreshed articles and reports rejections from both import stages", async () => {
    window.history.replaceState(null, "", "/catalog/suppliers/company-north-star");
    const currentItems = itemsBySupplier["company-north-star"];
    const importedItem = item("item-north-3", "company-north-star", "0007", "Bilderbuch", "00001234", "5.00");
    const readyRow = { lineNumber: 2, accepted: true, values: { articleNumber: "0007", description: "Bilderbuch", ean: "00001234", nettoPrice: "5.00" } };
    const conflictRow = { lineNumber: 3, accepted: true, values: { articleNumber: "0008", description: "Puzzle", ean: "0000101", nettoPrice: "5.00" } };
    const invalidRow = { lineNumber: 4, accepted: false, values: { articleNumber: "0009", description: "Malbuch", ean: "0000217", nettoPrice: "bad" }, reason: "Ungültiger Nettopreis." };
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: suppliers }))
      .mockResolvedValueOnce(jsonResponse({ items: currentItems }))
      .mockResolvedValueOnce(jsonResponse({ rows: [readyRow, conflictRow, invalidRow], eanOverlapCount: 1 }))
      .mockResolvedValueOnce(jsonResponse({ acceptedCount: 1, rejectedCount: 1, rows: [readyRow, { ...conflictRow, accepted: false, reason: "Die EAN ist bereits vergeben." }] }))
      .mockResolvedValueOnce(jsonResponse({ items: [...currentItems, importedItem] }))
      .mockResolvedValueOnce(jsonResponse({ duplicateEanCount: 1 }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="de"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await screen.findByRole("row", { name: /atlas/i });
    const panel = screen.getByRole("region", { name: "Lieferantendatei Importieren" });
    await user.click(within(panel).getByRole("button", { name: "Import" }));
    await user.upload(within(panel).getByLabelText("Lieferantendatei"), new File(["supplier data"], "items.txt"));
    const dialog = await screen.findByRole("dialog", { name: "Importvorschau" });
    expect(within(dialog).getByText("1 EAN-Code bereits vorhanden")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Artikel Importieren" }));

    const itemTable = screen.getByRole("table", { name: "Artikel des ausgewählten Lieferanten" });
    expect(await within(itemTable).findByRole("row", { name: /bilderbuch/i })).toBeInTheDocument();
    expect(within(itemTable).getByRole("row", { name: /atlas/i })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const summary = screen.getByRole("status");
    expect(summary).toHaveTextContent("1 Artikel importiert, 2 Zeilen abgelehnt.");
    expect(panel).not.toContainElement(summary);
    expect(summary.compareDocumentPosition(itemTable) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(window.location.pathname).toBe("/catalog/suppliers/company-north-star");
    await user.click(screen.getByRole("link", { name: "Zurück zu den Lieferanten" }));
    const supplierRow = screen.getByRole("row", { name: /north star books/i });
    expect(within(supplierRow).getByRole("cell", { name: "3" })).toBeInTheDocument();
    expect(await screen.findByText("1 doppelter EAN-Code")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(6);
  });

  it("shows a zero duplicate EAN count before the header add action in an empty catalog", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: [] }))
      .mockResolvedValueOnce(jsonResponse({ duplicateEanCount: 0 }));
    const user = userEvent.setup();

    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    const title = screen.getByRole("heading", { level: 1, name: "Supplier catalog" });
    expect(screen.queryByRole("button", { name: "Add supplier" })).not.toBeInTheDocument();
    expect(await screen.findByText("No suppliers yet.")).toBeInTheDocument();
    expect(screen.getAllByRole("heading")).toEqual([title]);
    const addSupplier = screen.getByRole("button", { name: "Add supplier" });
    const header = addSupplier.closest("header")!;
    expect(header).toContainElement(title);
    const duplicateCount = await within(header).findByText("0 duplicate EAN codes");
    expect(duplicateCount.nextElementSibling).toBe(addSupplier);
    expect(screen.queryByRole("textbox", { name: /supplier name/i })).not.toBeInTheDocument();
    expect(window.location.pathname).toBe("/catalog");

    await user.click(addSupplier);
    const dialog = screen.getByRole("dialog", { name: "Add a supplier" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("saves a German Supplier edit with an untouched, localized priority", async () => {
    mockCatalogFetch();
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ companies: [{ ...suppliers[1], priority: "1234.5000" }] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="de"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("link", { name: "North Star Books" }));
    expect(screen.getByLabelText("Priorität")).toHaveValue("1234,5");
    const nameInput = screen.getByLabelText("Lieferantenname");
    await user.type(nameInput, " Updated");
    await user.click(screen.getByRole("button", { name: "Lieferant speichern" }));

    expect(await screen.findByRole("status")).toHaveTextContent(/lieferantendetails gespeichert/i);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/companies\/company-north-star$/),
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ name: "North Star Books Updated", discountPercent: "12.50", priority: "1234.5" }),
      }),
    );
  });

  it("supports supplier editing, import access, and item removal feedback", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: suppliers }))
      .mockResolvedValueOnce(jsonResponse({ duplicateEanCount: 2 }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-woodland"] }))
      .mockResolvedValueOnce(jsonResponse({ ...suppliers[0], discountPercent: "20" }))
      .mockResolvedValueOnce(jsonResponse({ duplicateEanCount: 2 }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-north-star"] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));

    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("link", { name: "Woodland Press" }));
    await user.clear(screen.getByRole("spinbutton", { name: /discount/i }));
    await user.type(screen.getByRole("spinbutton", { name: /discount/i }), "20");
    await user.click(screen.getByRole("button", { name: /save supplier/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/supplier details saved/i);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/companies\/company-woodland$/),
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ name: "Woodland Press", discountPercent: "20", priority: "9" }) }),
    );
    expect(screen.getByRole("heading", { name: /import supplier file/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /supplier items/i })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: /back to suppliers/i }));
    await user.click(await screen.findByRole("link", { name: "North Star Books" }));
    const itemRow = await screen.findByRole("row", { name: /atlas/i });
    const editButton = within(itemRow).getByRole("button", { name: /edit atlas/i });
    expect(editButton.querySelector("svg")).toBeInTheDocument();
    expect(editButton.textContent).toBe("");
    const removeButton = within(itemRow).getByRole("button", { name: /permanently delete atlas/i });
    expect(removeButton.querySelector("svg")).toBeInTheDocument();
    expect(removeButton.textContent).toBe("");
    await user.click(removeButton);

    const dialog = screen.getByRole("dialog", { name: /permanently delete this item/i });
    expect(dialog).toHaveTextContent(/atlas.*existing inventory sessions are unchanged.*cannot be undone/i);
    await user.click(within(dialog).getByRole("button", { name: /delete item permanently/i }));

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/items\/item-north-1$/),
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(screen.queryByRole("row", { name: /atlas/i })).not.toBeInTheDocument();
    expect(await screen.findByText(/item deleted permanently/i)).toBeInTheDocument();
  });

  it("keeps the supplier item in place when item deletion is canceled", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: suppliers }))
      .mockResolvedValueOnce(jsonResponse({ duplicateEanCount: 2 }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-north-star"] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("link", { name: "North Star Books" }));
    await user.click(await screen.findByRole("button", { name: /permanently delete atlas/i }));

    const dialog = screen.getByRole("dialog", { name: /permanently delete this item/i });
    await user.click(within(dialog).getByRole("button", { name: /keep item/i }));

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("row", { name: /atlas/i })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("clears a supplier's articles only after confirmation and keeps the supplier", async () => {
    mockCatalogFetch();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="de"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    const row = await screen.findByRole("row", { name: /north star books/i });
    const clear = within(row).getByRole("button", { name: "Artikel löschen" });
    const trash = within(row).getByRole("button", { name: "North Star Books löschen" });
    expect(within(row).getAllByRole("button")).toEqual([clear, trash]);
    const emptyRow = screen.getByRole("row", { name: /little lantern/i });
    expect(within(emptyRow).getByRole("button", { name: "Artikel löschen" })).toBeDisabled();

    await user.click(clear);
    const dialog = screen.getByRole("dialog", { name: "Alle Artikel dieses Lieferanten endgültig löschen?" });
    expect(dialog).toHaveTextContent("Alle 2 Artikel von North Star Books endgültig löschen? Der Lieferant bleibt erhalten.");
    expect(dialog).toHaveTextContent("Bestehende Inventursitzungen bleiben unverändert.");
    expect(window.location.pathname).toBe("/catalog");
    await user.click(within(dialog).getByRole("button", { name: "Artikel behalten" }));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(screen.getByText("2 doppelte EAN-Codes")).toBeInTheDocument();
    expect(clear).toHaveFocus();

    await user.click(clear);
    await user.click(within(dialog).getByRole("button", { name: "Artikel endgültig löschen" }));
    expect(await screen.findByText("Alle Katalogartikel von North Star Books gelöscht. Der Lieferant bleibt erhalten.")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/companies\/company-north-star\/items$/),
      expect.objectContaining({ method: "DELETE" }),
    );
    const [, options] = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "DELETE")!;
    expect(new Headers(options?.headers).get("X-CSRF-Token")).toBe("csrf");
    expect(await screen.findByText("0 doppelte EAN-Codes")).toBeInTheDocument();
    expect(within(row).getByRole("cell", { name: "0" })).toBeInTheDocument();
    expect(clear).toBeDisabled();
    expect(trash).toBeEnabled();
    expect(within(row).getByRole("link", { name: "North Star Books" })).toHaveFocus();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("clears the entire Supplier catalog from details regardless of the search", async () => {
    window.history.replaceState(null, "", "/catalog/suppliers/company-north-star");
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: suppliers }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-north-star"] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="de"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    const panel = await screen.findByRole("region", { name: "Lieferantenartikel" });
    const search = await within(panel).findByRole("searchbox", { name: "Artikel suchen" });
    const clear = within(panel).getByRole("button", { name: "Alle Artikel Löschen" });
    await user.type(search, "Atlas");
    expect(within(panel).getByRole("row", { name: /atlas/i })).toBeInTheDocument();
    expect(within(panel).queryByRole("row", { name: /map set/i })).not.toBeInTheDocument();
    await user.click(clear);
    const dialog = screen.getByRole("dialog", { name: "Alle Artikel dieses Lieferanten endgültig löschen?" });
    expect(dialog).toHaveTextContent("Alle 2 Artikel von North Star Books endgültig löschen? Der Lieferant bleibt erhalten.");
    await user.click(within(dialog).getByRole("button", { name: "Artikel behalten" }));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(clear).toHaveFocus();

    await user.type(search, " unknown");
    expect(within(panel).getByText("Keine passenden Artikel gefunden.")).toBeInTheDocument();
    await user.click(clear);
    await user.click(within(dialog).getByRole("button", { name: "Artikel endgültig löschen" }));

    expect(await within(panel).findByText("Noch keine Katalogartikel für diesen Lieferanten.")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/companies\/company-north-star\/items$/),
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(clear).not.toBeInTheDocument();
    expect(search).not.toBeInTheDocument();
    expect(within(panel).getByRole("heading", { name: "Lieferantenartikel" })).toHaveFocus();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "North Star Books" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/catalog/suppliers/company-north-star");
  });

  it("confirms deletion from the Supplier row’s icon without opening details", async () => {
    mockCatalogFetch();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    const row = await screen.findByRole("row", { name: /north star books/i });
    const removeButton = within(row).getByRole("button", { name: /delete north star books/i });
    expect(removeButton).toHaveTextContent(/^$/);
    await user.click(removeButton);

    const dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    expect(dialog).toHaveTextContent(/north star books.*catalog items.*existing inventory sessions are unchanged/i);
    expect(window.location.pathname).toBe("/catalog");
    await user.click(within(dialog).getByRole("button", { name: /keep supplier/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(removeButton).toHaveFocus();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("shows a styled confirmation before permanently deleting a supplier", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: suppliers }))
      .mockResolvedValueOnce(jsonResponse({ duplicateEanCount: 2 }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-north-star"] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse({ duplicateEanCount: 0 }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("link", { name: "North Star Books" }));
    await user.click(await screen.findByRole("button", { name: /delete north star books/i }));

    const dialog = await screen.findByRole("dialog", { name: /permanently delete this supplier/i });
    expect(dialog).toHaveTextContent(/north star books.*catalog items.*existing inventory sessions are unchanged.*cannot be undone/i);
    await user.click(within(dialog).getByRole("button", { name: /delete supplier permanently/i }));

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/companies\/company-north-star$/),
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(await screen.findByText(/supplier and its catalog items permanently deleted/i)).toBeInTheDocument();
    expect(window.location.pathname).toBe("/catalog");
    expect(screen.getByRole("link", { name: "Little Lantern" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /north star books/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not delete a supplier when the confirmation dialog is canceled", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: suppliers }))
      .mockResolvedValueOnce(jsonResponse({ duplicateEanCount: 2 }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-woodland"] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("link", { name: "North Star Books" }));
    await user.click(await screen.findByRole("button", { name: /delete north star books/i }));
    const dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    await user.click(within(dialog).getByRole("button", { name: /keep supplier/i }));

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(window.location.pathname).toBe("/catalog/suppliers/company-north-star");
    expect(screen.getByRole("textbox", { name: /supplier name/i })).toHaveValue("North Star Books");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /delete north star books/i })).toBeInTheDocument();
  });

});
