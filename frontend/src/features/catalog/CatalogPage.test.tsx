import { render, screen } from "@testing-library/react";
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
    const deactivate = await screen.findByRole("button", { name: /remove small atlas/i });
    await user.click(deactivate);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/items\/item-a$/),
      expect.objectContaining({ method: "DELETE" }),
    );
    const deleteCall = vi.mocked(fetch).mock.calls.find(([url]) => String(url).endsWith("/items/item-a"));
    expect(new Headers(deleteCall?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf");
    expect(await screen.findByText(/item removed from future scans/i)).toBeInTheDocument();
  });

  it("confirms before removing a company from future scans", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }))
      .mockResolvedValueOnce(jsonResponse({ ...companies[0], isActive: false }));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /remove north star books from future scans/i }));

    expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/remove north star books from future scans/i));
    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/companies\/company-a$/),
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(new Headers(vi.mocked(fetch).mock.calls.at(-1)?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf");
    expect(await screen.findByRole("status")).toHaveTextContent(/company removed from future scans/i);
    expect(screen.queryByRole("button", { name: /remove north star books/i })).not.toBeInTheDocument();
  });

  it("does not remove a company when confirmation is canceled", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ companies }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><CatalogPage csrfToken="csrf" /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /remove north star books from future scans/i }));

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: /remove north star books/i })).toBeInTheDocument();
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
    await user.type(screen.getByRole("spinbutton", { name: /priority/i }), "1");
    await user.click(screen.getByRole("button", { name: /create company/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/company created/i);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/companies$/),
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Little Lantern", discountPercent: "5", priority: "1" }) }),
    );
  });
});
