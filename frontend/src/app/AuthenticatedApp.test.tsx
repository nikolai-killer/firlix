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
  });
});
