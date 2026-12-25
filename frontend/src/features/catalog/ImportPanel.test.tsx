import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageSwitch } from "../../components/LanguageSwitch";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { ImportPanel } from "./ImportPanel";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

const validRow = {
  lineNumber: 2,
  accepted: true,
  values: { articleNumber: "0007", description: "Picture book", ean: "00001234", nettoPrice: "5.00" },
};
const rejectedRow = {
  lineNumber: 3,
  accepted: false,
  values: { articleNumber: "0008", description: "Puzzle", ean: "00005678", nettoPrice: "bad" },
  reason: "Netto must be a decimal amount.",
};
const conflictRow = {
  ...validRow,
  accepted: false,
  reason: "An item with this EAN already exists.",
};
const supplierData = "Artikelnummer;Artikelbezeichnung;EAN;Netto\n0007;Picture book;00001234;5.00\n0008;Puzzle;00005678;bad";

function setup() {
  const onImportSuccess = vi.fn();
  const user = userEvent.setup();
  render(<LocaleProvider initialLocale="en"><ImportPanel companyId="company-1" csrfToken="csrf" onImportSuccess={onImportSuccess} /></LocaleProvider>);
  const picker = screen.getByLabelText<HTMLInputElement>("Supplier file", { exact: true });
  const trigger = screen.getByRole("button", { name: "Import" });
  return { onImportSuccess, user, picker, trigger };
}

describe("ImportPanel", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));

  it("opens the file picker directly, lists only rejected rows, and submits only ready rows", async () => {
    const reasons = [rejectedRow.reason, "EAN is required."];
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ rows: [validRow, { ...rejectedRow, errors: reasons }], eanOverlapCount: 1 }))
      .mockResolvedValueOnce(jsonResponse({ acceptedCount: 1, rejectedCount: 0, rows: [validRow] }));
    const { onImportSuccess, user, picker, trigger } = setup();
    const panel = screen.getByRole("region", { name: "Import supplier file" });
    expect(within(panel).getAllByRole("button")).toEqual([trigger]);
    expect(picker).not.toBeVisible();
    const openPicker = vi.spyOn(picker, "click");
    trigger.focus();
    await user.keyboard("{Enter}");
    expect(openPicker).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    openPicker.mockRestore();

    const file = new File([supplierData], "items.csv", { type: "text/csv" });
    await user.upload(picker, file);
    const dialog = await screen.findByRole("dialog", { name: "Import preview" });
    expect(within(dialog).getByRole("heading")).toHaveFocus();
    const summary = within(dialog).getByRole("status");
    expect(Array.from(summary.children, (line) => line.textContent)).toEqual([
      "2 rows checked", "1 error", "1 EAN code already in the catalog",
    ]);
    const table = within(dialog).getByRole("table");
    expect(within(dialog).queryByText(validRow.values.description)).not.toBeInTheDocument();
    const row = within(table).getByRole("row", { name: /puzzle/i });
    for (const reason of reasons) expect(row).toHaveTextContent(reason);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [previewUrl, previewRequest] = vi.mocked(fetch).mock.calls[0];
    expect(previewUrl).toEqual(expect.stringMatching(/\/companies\/company-1\/imports\/preview$/));
    expect((previewRequest?.body as FormData).get("file")).toBe(file);

    await user.click(within(dialog).getByRole("button", { name: "Import items" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(onImportSuccess).toHaveBeenCalledOnce();
    const [commitUrl, commitRequest] = vi.mocked(fetch).mock.calls[1];
    expect(commitUrl).toEqual(expect.stringMatching(/\/companies\/company-1\/imports\/commit$/));
    expect(commitRequest).toEqual(expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ rows: [{ lineNumber: validRow.lineNumber, ...validRow.values }] }),
    }));
    expect(new Headers(commitRequest?.headers).get("X-CSRF-Token")).toBe("csrf");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("discards the preview on Cancel or Escape and allows the same TXT file to be selected again", async () => {
    vi.mocked(fetch).mockImplementation(async () => jsonResponse({ rows: [validRow] }));
    const { onImportSuccess, user, picker, trigger } = setup();
    const file = new File([supplierData], "items.txt", { type: "text/plain" });
    await user.upload(picker, file);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    await user.upload(picker, file);
    const nextDialog = await screen.findByRole("dialog");
    // Escape dispatches the native dialog's cancel event in browsers.
    fireEvent(nextDialog, new Event("cancel", { cancelable: true }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(vi.mocked(fetch).mock.calls.every(([url]) => String(url).endsWith("/imports/preview"))).toBe(true);
    expect(onImportSuccess).not.toHaveBeenCalled();
  });

  it.each([
    ["empty preview", () => Promise.resolve(jsonResponse({ rows: [], errors: ["Missing required headers."] })), "Missing required headers."],
    ["failed request", () => Promise.reject(new Error("network error")), "The service could not be reached. Check your connection and try again."],
  ] as const)("reports a %s at the picker without opening the dialog", async (_, response, message) => {
    vi.mocked(fetch).mockImplementationOnce(response);
    const { user, picker, trigger } = setup();
    await user.upload(picker, new File(["bad file"], "items.txt", { type: "text/plain" }));

    const panel = screen.getByRole("region", { name: "Import supplier file" });
    expect(await within(panel).findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toBeEnabled();
  });

  it("shows rejected rows from both stages when the server imports none", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ rows: [validRow, rejectedRow], eanOverlapCount: 1 }))
      .mockResolvedValueOnce(jsonResponse({ acceptedCount: 0, rejectedCount: 1, rows: [conflictRow] }));
    const { onImportSuccess, user, picker } = setup();
    await user.upload(picker, new File([supplierData], "items.csv"));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Import items" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("No items were imported");
    expect(within(dialog).getByText("0 EAN codes already in the catalog")).toBeInTheDocument();
    expect(within(dialog).getByRole("row", { name: /picture book/i })).toHaveTextContent(conflictRow.reason);
    expect(within(dialog).getByRole("row", { name: /puzzle/i })).toHaveTextContent(rejectedRow.reason);
    expect(within(dialog).getByRole("button", { name: "Import items" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(within(dialog).getByText("2 errors")).toBeInTheDocument();
    expect(onImportSuccess).not.toHaveBeenCalled();
  });

  it("blocks dismissal and submission while committing, then keeps the preview on failure so it can be retried", async () => {
    let rejectCommit!: (error: Error) => void;
    const commitResponse = new Promise<Response>((_, reject) => { rejectCommit = reject; });
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ rows: [validRow] }))
      .mockReturnValueOnce(commitResponse)
      .mockResolvedValueOnce(jsonResponse({ acceptedCount: 1, rejectedCount: 0, rows: [validRow] }));
    const { onImportSuccess, user, picker } = setup();
    await user.upload(picker, new File([supplierData], "items.csv"));
    const dialog = await screen.findByRole("dialog");
    expect(Array.from(within(dialog).getByRole("status").children, (line) => line.textContent)).toEqual([
      "1 row checked", "0 errors", "0 EAN codes already in the catalog",
    ]);
    expect(within(dialog).queryByRole("table")).not.toBeInTheDocument();
    await user.dblClick(within(dialog).getByRole("button", { name: "Import items" }));

    expect(within(dialog).getByRole("button", { name: "Importing…" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(false);
    expect(dialog).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(2);

    rejectCommit(new Error("network error"));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("The service could not be reached. Check your connection and try again.");
    expect(within(dialog).queryByRole("table")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Import items" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onImportSuccess).toHaveBeenCalledOnce();
  });

  it("disables confirmation with no ready rows and replaces stale server reasons after a locale change", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ rows: [rejectedRow], eanOverlapCount: 0 }));
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <LanguageSwitch />
        <ImportPanel companyId="company-1" csrfToken="csrf" onImportSuccess={vi.fn()} />
      </LocaleProvider>,
    );

    await user.upload(screen.getByLabelText("Supplier file"), new File([supplierData], "items.csv"));
    const dialog = await screen.findByRole("dialog");
    const row = within(dialog).getByRole("row", { name: /puzzle/i });
    expect(row).toHaveTextContent(rejectedRow.reason);
    expect(within(dialog).getByRole("button", { name: "Import items" })).toBeDisabled();

    await user.click(screen.getByRole("radio", { name: "Deutsch" }));

    expect(within(dialog).getByText("0 EAN Codes bereits vorhanden")).toBeInTheDocument();
    expect(row).toHaveTextContent(/Importgründe stammen aus der vorherigen Sprache/i);
    expect(row).not.toHaveTextContent(rejectedRow.reason);
    expect(row).toHaveTextContent("0008");
    expect(row).toHaveTextContent("Puzzle");
  });
});
