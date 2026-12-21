import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { CatalogPage } from "./CatalogPage";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

const companies = [
  { id: "company-a", name: "North Star Books", discountPercent: "10", priority: "1", isActive: true, itemCount: 2 },
  { id: "company-b", name: "Woodland Press", discountPercent: "15", priority: "2", isActive: true, itemCount: 1 },
];

describe("CatalogPage", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => vi.restoreAllMocks());

  it("supports company selection, terms edits, and item deactivation feedback", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies }))
      .mockResolvedValueOnce(jsonResponse({ items: [
        { id: "item-a", companyId: "company-a", articleNumber: "001", description: "Small atlas", ean: "000100", nettoPrice: "8.00", isActive: true },
      ] }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }))
      .mockResolvedValueOnce(jsonResponse({ ...companies[1], discountPercent: "20" }))
      .mockResolvedValueOnce(jsonResponse({ items: [
        { id: "item-a", companyId: "company-a", articleNumber: "001", description: "Small atlas", ean: "000100", nettoPrice: "8.00", isActive: true },
      ] }))
      .mockResolvedValueOnce(jsonResponse({ id: "item-a", isActive: false }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    const companySelect = await screen.findByRole("combobox", { name: /company/i });
    await user.selectOptions(companySelect, "company-b");
    await user.clear(screen.getByRole("spinbutton", { name: /discount/i }));
    await user.type(screen.getByRole("spinbutton", { name: /discount/i }), "20");
    await user.click(screen.getByRole("button", { name: /save company/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/company details saved/i);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/companies\/company-b$/),
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ name: "Woodland Press", discountPercent: "20", priority: "2" }) }),
    );

    await user.selectOptions(companySelect, "company-a");
    const itemRow = await screen.findByRole("row", { name: /small atlas/i });
    const editButton = within(itemRow).getByRole("button", { name: "Edit Small atlas" });
    expect(editButton.querySelector("svg")).toBeInTheDocument();
    expect(editButton.textContent).toBe("");
    const deactivate = within(itemRow).getByRole("button", { name: "Remove Small atlas" });
    expect(deactivate.querySelector("svg")).toBeInTheDocument();
    expect(deactivate.textContent).toBe("");
    await user.click(deactivate);
    const dialog = screen.getByRole("dialog", { name: /remove this item from the catalog/i });
    expect(dialog).toHaveTextContent(/small atlas.*future scans.*session history remains unchanged/i);
    expect(fetch).toHaveBeenCalledTimes(5);
    await user.click(within(dialog).getByRole("button", { name: "Remove item" }));
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/items\/item-a$/),
      expect.objectContaining({ method: "DELETE" }),
    );
    const deleteCall = vi.mocked(fetch).mock.calls.find(([url]) => String(url).endsWith("/items/item-a"));
    expect(new Headers(deleteCall?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf");
    expect(screen.queryByRole("row", { name: /small atlas/i })).not.toBeInTheDocument();
    expect(await screen.findByText(/item removed from future scans/i)).toBeInTheDocument();
  });

  it("keeps an article when its removal is canceled", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies }))
      .mockResolvedValueOnce(jsonResponse({ items: [
        { id: "item-a", companyId: "company-a", articleNumber: "001", description: "Small atlas", ean: "000100", nettoPrice: "8.00", isActive: true },
      ] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    const itemRow = await screen.findByRole("row", { name: /small atlas/i });
    await user.click(within(itemRow).getByRole("button", { name: "Remove Small atlas" }));
    const dialog = screen.getByRole("dialog", { name: /remove this item from the catalog/i });
    await user.click(within(dialog).getByRole("button", { name: "Keep item" }));

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("row", { name: /small atlas/i })).toBeInTheDocument();
  });

  it("shows a styled confirmation before permanently deleting a company", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /permanently delete north star books/i }));

    const dialog = screen.getByRole("dialog", { name: /permanently delete this company/i });
    expect(dialog).toHaveTextContent(/north star books.*catalog items.*historical scans.*cannot be undone/i);
    expect(fetch).toHaveBeenCalledTimes(2);
    await user.click(within(dialog).getByRole("button", { name: /delete company permanently/i }));

    const deleteCall = vi.mocked(fetch).mock.calls.find(([url, init]) =>
      String(url).endsWith("/companies/company-a") && init?.method === "DELETE",
    );
    expect(deleteCall).toBeDefined();
    expect(new Headers(deleteCall?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf");
    expect(await screen.findByText(/company.*catalog items.*historical scans.*permanently deleted/i)).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /company/i })).toHaveValue("company-b");
    expect(screen.queryByRole("button", { name: /permanently delete north star books/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not delete a company when the confirmation dialog is canceled", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /permanently delete north star books/i }));
    const dialog = screen.getByRole("dialog", { name: /permanently delete this company/i });
    await user.click(within(dialog).getByRole("button", { name: /keep company/i }));

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /permanently delete north star books/i })).toBeInTheDocument();
  });

  it("provides a way to create a company with validated terms", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies: [] }))
      .mockResolvedValueOnce(jsonResponse({
        id: "company-new", name: "Little Lantern", discountPercent: "5", priority: "1", isActive: true, itemCount: 0,
      }))
      .mockResolvedValueOnce(jsonResponse({ companies: [{
        id: "company-new", name: "Little Lantern", discountPercent: "5", priority: "1", isActive: true, itemCount: 0,
      }] }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.type(await screen.findByRole("textbox", { name: /company name/i }), "Little Lantern");
    await user.type(screen.getByRole("spinbutton", { name: /discount/i }), "5");
    await user.clear(screen.getByRole("spinbutton", { name: /priority/i }));
    await user.type(screen.getByRole("spinbutton", { name: /priority/i }), "1");
    await user.click(screen.getByRole("button", { name: /create company/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/company created/i);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/companies$/),
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Little Lantern", discountPercent: "5", priority: "1" }) }),
    );
  });

  it.each([
    ["en", /priority must be a positive number with at most two decimal places/i],
    ["de", /priorität muss eine positive zahl mit höchstens zwei nachkommastellen sein/i],
  ])("rejects invalid priority locally in %s", async (locale, expected) => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ companies: [] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale={locale as "en" | "de"}><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.type(await screen.findByRole("textbox", { name: locale === "en" ? /company name/i : /firmenname/i }), "Little Lantern");
    await user.clear(screen.getByRole("spinbutton", { name: locale === "en" ? /priority/i : /priorität/i }));
    await user.type(screen.getByRole("spinbutton", { name: locale === "en" ? /priority/i : /priorität/i }), "1.234");
    await user.click(screen.getByRole("button", { name: locale === "en" ? /create company/i : /firma erstellen/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(expected);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
