import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { CatalogPage } from "./CatalogPage";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

const suppliers = [
  { id: "company-woodland", name: "Woodland Press", discountPercent: "15", priority: "9", isActive: true, itemCount: 1 },
  { id: "company-north-star", name: "North Star Books", discountPercent: "10", priority: "1.5", isActive: true, itemCount: 2 },
  { id: "company-lantern", name: "Little Lantern", discountPercent: "5", priority: "2", isActive: true, itemCount: 0 },
];

function item(id: string, companyId: string, articleNumber: string, description: string, ean: string, nettoPrice: string) {
  return {
    id,
    companyId,
    articleNumber,
    description,
    ean,
    nettoPrice,
    isActive: true,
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
  vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const { pathname } = url;
    const method = (init?.method ?? "GET").toUpperCase();

    if (pathname === "/api/v1/companies" && method === "GET") {
      return jsonResponse({ companies: suppliers });
    }
    if (pathname === "/api/v1/companies" && method === "POST") {
      return jsonResponse({
        id: "company-new",
        name: "Little Lantern",
        discountPercent: "5",
        priority: "1",
        isActive: true,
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
        ...(current ?? { id: companyId, name: "Unknown", discountPercent: "0", priority: "1", isActive: true, itemCount: 0 }),
        ...JSON.parse(String(init?.body ?? "{}")),
      });
    }
    if (pathname.startsWith("/api/v1/companies/") && method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    if (pathname.startsWith("/api/v1/items/") && method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected API request: ${method} ${pathname}`);
  });
}

describe("CatalogPage", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => vi.restoreAllMocks());

  it("lists suppliers by ascending priority and opens the selected supplier details", async () => {
    mockCatalogFetch();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    const supplierSelect = await screen.findByRole("combobox", { name: /suppliers?/i });
    expect(within(supplierSelect).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "North Star Books",
      "Little Lantern",
      "Woodland Press",
    ]);
    expect(await screen.findByDisplayValue("North Star Books")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("spinbutton", { name: /priority/i })).toHaveValue(1.5));
    expect(screen.getByRole("heading", { name: /supplier items/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /import supplier file/i })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /atlas/i })).toBeInTheDocument();

    await user.selectOptions(supplierSelect, "company-woodland");

    expect(screen.getByRole("textbox", { name: /supplier name/i })).toHaveValue("Woodland Press");
    expect(screen.getByRole("spinbutton", { name: /priority/i })).toHaveValue(9);
    expect(screen.getByRole("row", { name: /oak shelf tag/i })).toBeInTheDocument();
  });

  it("creates a supplier and opens its details after creation", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: [] }))
      .mockResolvedValueOnce(jsonResponse({
        id: "company-new",
        name: "Little Lantern",
        discountPercent: "5",
        priority: "1",
        isActive: true,
        itemCount: 0,
      }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));

    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.type(await screen.findByRole("textbox", { name: /supplier name/i }), "Little Lantern");
    await user.type(screen.getByRole("spinbutton", { name: /discount/i }), "5");
    await user.clear(screen.getByRole("spinbutton", { name: /priority/i }));
    await user.type(screen.getByRole("spinbutton", { name: /priority/i }), "1");
    await user.click(screen.getByRole("button", { name: /create supplier/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/supplier created/i);
    expect(screen.getByRole("combobox", { name: /suppliers?/i })).toHaveValue("company-new");
    expect(screen.getByRole("textbox", { name: /supplier name/i })).toHaveValue("Little Lantern");
    expect(screen.getByText(/no catalog items for this supplier yet/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /supplier items/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /import supplier file/i })).toBeInTheDocument();
  });

  it("supports supplier editing, import access, and item removal feedback", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: suppliers }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-north-star"] }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-woodland"] }))
      .mockResolvedValueOnce(jsonResponse({ ...suppliers[1], discountPercent: "20" }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-north-star"] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));

    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    const supplierSelect = await screen.findByRole("combobox", { name: /suppliers?/i });
    await user.selectOptions(supplierSelect, "company-woodland");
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

    await user.selectOptions(supplierSelect, "company-north-star");
    const itemRow = await screen.findByRole("row", { name: /atlas/i });
    const editButton = within(itemRow).getByRole("button", { name: /edit atlas/i });
    expect(editButton.querySelector("svg")).toBeInTheDocument();
    expect(editButton.textContent).toBe("");
    const removeButton = within(itemRow).getByRole("button", { name: /permanently delete atlas/i });
    expect(removeButton.querySelector("svg")).toBeInTheDocument();
    expect(removeButton.textContent).toBe("");
    await user.click(removeButton);

    const dialog = screen.getByRole("dialog", { name: /permanently delete this item/i });
    expect(dialog).toHaveTextContent(/atlas.*matched scan history.*session-summary counts.*cannot be undone/i);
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
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-north-star"] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.selectOptions(await screen.findByRole("combobox", { name: /suppliers?/i }), "company-north-star");
    await user.click(await screen.findByRole("button", { name: /permanently delete atlas/i }));

    const dialog = screen.getByRole("dialog", { name: /permanently delete this item/i });
    await user.click(within(dialog).getByRole("button", { name: /keep item/i }));

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("row", { name: /atlas/i })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a styled confirmation before permanently deleting a supplier", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: suppliers }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-north-star"] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /permanently delete supplier north star books/i }));

    const dialog = await screen.findByRole("dialog", { name: /permanently delete this supplier/i });
    expect(dialog).toHaveTextContent(/north star books.*catalog items.*session-summary counts.*cannot be undone/i);
    await user.click(within(dialog).getByRole("button", { name: /delete supplier permanently/i }));

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/companies\/company-north-star$/),
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(await screen.findByText(/supplier, its catalog items, matched scan history, and session-summary counts were permanently deleted/i)).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /suppliers?/i })).toHaveValue("company-lantern");
    expect(screen.queryByRole("option", { name: /north star books/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not delete a supplier when the confirmation dialog is canceled", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: suppliers }))
      .mockResolvedValueOnce(jsonResponse({ items: itemsBySupplier["company-woodland"] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /permanently delete supplier north star books/i }));
    const dialog = screen.getByRole("dialog", { name: /permanently delete this supplier/i });
    await user.click(within(dialog).getByRole("button", { name: /keep supplier/i }));

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("combobox", { name: /suppliers?/i })).toHaveValue("company-north-star");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /permanently delete supplier north star books/i })).toBeInTheDocument();
  });

  it("rejects invalid priority locally in both locales", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ companies: [] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="de"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.type(await screen.findByRole("textbox", { name: /firmenname|lieferantenname/i }), "Little Lantern");
    await user.clear(screen.getByRole("spinbutton", { name: /priorität/i }));
    await user.type(screen.getByRole("spinbutton", { name: /priorität/i }), "1.234");
    await user.click(screen.getByRole("button", { name: /firma erstellen|lieferant erstellen/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/priorität muss eine positive zahl mit höchstens zwei nachkommastellen sein/i);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
