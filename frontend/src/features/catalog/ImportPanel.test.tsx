import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { LanguageSwitch } from "../../components/LanguageSwitch";
import { ImportPanel } from "./ImportPanel";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

const validRow = {
  lineNumber: 2,
  valid: true,
  values: { articleNumber: "0007", description: "Picture book", ean: "00001234", nettoPrice: "5.00" },
  errors: [],
};
const rejectedRow = {
  lineNumber: 3,
  valid: false,
  values: { articleNumber: "0008", description: "Puzzle", ean: "00005678", nettoPrice: "bad" },
  errors: ["Netto must be a decimal amount."],
};

describe("ImportPanel", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));

  it("previews every row, shows correction reasons, then commits only valid rows", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ rows: [validRow, rejectedRow] }))
      .mockResolvedValueOnce(jsonResponse({ importedCount: 1, rejectedCount: 1, rows: [
        { ...validRow, outcome: "imported" },
        { ...rejectedRow, outcome: "rejected" },
      ] }));
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><ImportPanel companyId="company-1" csrfToken="csrf" /></LocaleProvider>);

    const file = new File(
      ["Artikelnummer;Artikelbezeichnung;EAN;Netto\n0007;Picture book;00001234;5.00\n0008;Puzzle;00005678;bad"],
      "items.csv",
      { type: "text/csv" },
    );
    await user.upload(screen.getByLabelText("Supplier file", { exact: true }), file);
    await user.click(screen.getByRole("button", { name: /preview import/i }));

    const valid = await screen.findByRole("row", { name: /picture book/i });
    expect(within(valid).getByText(/ready/i)).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /puzzle/i })).toHaveTextContent(/netto must be a decimal/i);
    expect(screen.getByRole("button", { name: /import 1 valid row/i })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: /import 1 valid row/i }));

    expect(await screen.findByText(/1 item imported/i)).toHaveAttribute("role", "status");
    const commitCall = vi.mocked(fetch).mock.calls.at(-1);
    expect(commitCall?.[0]).toEqual(expect.stringMatching(/\/companies\/company-1\/imports\/commit$/));
    expect(commitCall?.[1]).toEqual(expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ rows: [{ lineNumber: validRow.lineNumber, ...validRow.values }] }),
    }));
    expect(new Headers(commitCall?.[1]?.headers).get("X-CSRF-Token")).toBe("csrf");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("replaces stale server row reasons when the display language changes", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ rows: [rejectedRow] }));
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <LanguageSwitch />
        <ImportPanel companyId="company-1" csrfToken="csrf" />
      </LocaleProvider>,
    );

    const file = new File(
      ["Artikelnummer;Artikelbezeichnung;EAN;Netto\n0008;Puzzle;00005678;bad"],
      "items.csv",
      { type: "text/csv" },
    );
    await user.upload(screen.getByLabelText("Supplier file", { exact: true }), file);
    await user.click(screen.getByRole("button", { name: /preview import/i }));
    const row = await screen.findByRole("row", { name: /puzzle/i });
    expect(row).toHaveTextContent(/netto must be a decimal/i);

    await user.click(screen.getByRole("radio", { name: "Deutsch" }));

    expect(row).toHaveTextContent(/Importgründe stammen aus der vorherigen Sprache/i);
    expect(row).not.toHaveTextContent(/netto must be a decimal/i);
    expect(row).toHaveTextContent("0008");
    expect(row).toHaveTextContent("Puzzle");
  });

  it("requires a selected company before a file can be previewed", () => {
    render(<LocaleProvider initialLocale="en"><ImportPanel companyId={null} csrfToken="csrf" /></LocaleProvider>);

    expect(screen.getByRole("button", { name: /preview import/i })).toBeDisabled();
    expect(screen.getByText(/choose a supplier before importing/i)).toBeInTheDocument();
  });
});
