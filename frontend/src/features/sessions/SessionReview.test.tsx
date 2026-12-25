import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { SessionReview } from "./SessionReview";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const session = {
  id: "session-only-1",
  name: "Friday count",
  createdAt: "2026-12-19T08:00:00Z",
  totalScans: 2,
  matchedScans: 1,
};
const NativeURL = globalThis.URL;

function mockSessionReviewApi({
  details = session,
  records = [],
  items = [],
  deleteSucceeds = false,
}: {
  details?: typeof session;
  records?: unknown[];
  items?: unknown[];
  deleteSucceeds?: boolean;
} = {}) {
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const pathname = new URL(String(input)).pathname;
    if (pathname === "/api/v1/sessions/session-only-1" && init?.method === "DELETE") {
      return deleteSucceeds ? new Response(null, { status: 204 }) : jsonResponse({ detail: "Delete failed" }, 500);
    }
    if (pathname === "/api/v1/sessions/session-only-1") return jsonResponse(details);
    if (pathname === "/api/v1/sessions/session-only-1/scans") return jsonResponse({ records });
    if (pathname === "/api/v1/sessions/session-only-1/items") return jsonResponse({ items });
    if (pathname === "/api/v1/sessions/session-only-1/export.csv") {
      return new Response("\uFEFFFirma;EAN-Nummer;Artikel-Nr;Bezeichnung;Preis;Anzahl;Gesamtpreis\r\n", {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="Munchen Sud 100%-2026-12-20.csv"; filename*=UTF-8''M%C3%BCnchen%20S%C3%BCd%20100%25-2026-12-20.csv`,
        },
      });
    }
    throw new Error(`Unexpected session review request: ${pathname}`);
  });
}

const item = {
  companyName: "North Star Books", articleNumber: "0042", description: "Small atlas",
  ean: "000123", unitPrice: "5.00",
};

type CorrectionRequest = { requestId: string; quantity: number; companyName: string; articleNumber: string; ean: string };

function mockCountCorrectionApi(initialCount: number, correct: (request: CorrectionRequest, update: (count: number) => void) => Response) {
  let count = initialCount;
  const requests: CorrectionRequest[] = [];
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const path = new URL(String(input)).pathname.replace("/api/v1/sessions/session-only-1", "");
    switch (path) {
      case "": return jsonResponse({ ...session, totalScans: count + 1, matchedScans: count });
      case "/scans": return jsonResponse([
        ...Array.from({ length: count }, (_, index) => ({ id: `match-${index}`, ean: item.ean, status: "matched", description: item.description, scannedAt: "2026-12-19T08:11:00Z" })),
        { id: "unmatched", ean: "000999", status: "not_found", scannedAt: "2026-12-19T08:10:00Z" },
      ]);
      case "/items": return jsonResponse(count ? [{ ...item, count, summedPrice: (5 * count).toFixed(2) }] : []);
      case "/items/corrections": {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("X-CSRF-Token")).toBe("csrf");
        const request = JSON.parse(String(init?.body)) as CorrectionRequest;
        requests.push(request);
        return correct(request, (newCount) => { count = newCount; });
      }
      default: throw new Error(`Unexpected session review request: ${path}`);
    }
  });
  return requests;
}

function renderReview() {
  render(<LocaleProvider initialLocale="en"><SessionReview session={session} csrfToken="csrf" onContinue={vi.fn()} onDeleted={vi.fn()} /></LocaleProvider>);
}

describe("SessionReview", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());

    // Keep URL constructible for the API client while providing object-URL methods in jsdom.
    const TestURL = class extends NativeURL {};
    Object.defineProperties(TestURL, {
      createObjectURL: { configurable: true, value: vi.fn(() => "blob:session-export") },
      revokeObjectURL: { configurable: true, value: vi.fn() },
    });
    vi.stubGlobal("URL", TestURL);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens saved history, shows the alphabetical item summary, and downloads the selected session CSV", async () => {
    const savedSession = {
      ...session,
      name: session.name,
      totalScans: 3,
      matchedScans: 2,
    };
    mockSessionReviewApi({
      details: savedSession,
      records: [
        { id: "scan-old", ean: "000999", status: "not_found", scannedAt: "2026-12-19T08:10:00Z" },
        { id: "scan-new", ean: "000123", status: "matched", scannedAt: "2026-12-19T08:11:00Z" },
      ],
      // Deliberately return reverse alphabetical order to verify the review view sorts it.
      items: [
        { companyName: "Toy House", articleNumber: "0099", description: "Zebra puzzle", ean: "000999", count: 1, unitPrice: "8.50", summedPrice: "8.50" },
        { companyName: "North Star Books", articleNumber: "0042", description: "Small atlas", ean: "000123", count: 1, unitPrice: "5.64", summedPrice: "5.64" },
      ],
    });
    const user = userEvent.setup();
    const downloads: { filename: string; attached: boolean }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      // Capture the transient anchor before SessionReview removes it from the document.
      downloads.push({ filename: this.download, attached: this.isConnected });
    });

    render(<LocaleProvider initialLocale="en"><SessionReview session={session} csrfToken="csrf" onContinue={vi.fn()} onDeleted={vi.fn()} /></LocaleProvider>);

    expect(await screen.findByRole("heading", { name: "Friday count" })).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: /matched items and scan-time price totals/i })).toBeInTheDocument();
    expect(screen.getByText("Scan attempts").parentElement).toHaveTextContent("3");
    expect(screen.getByText("Matched scans").parentElement).toHaveTextContent("2");
    const summary = screen.getByRole("table", { name: /matched items and scan-time price totals/i });
    expect(within(summary).getByRole("columnheader", { name: "Article no." })).toBeInTheDocument();
    expect(screen.getByText("Items are listed alphabetically. Prices use the values recorded at scan time.")).toBeInTheDocument();
    const itemPanel = within(screen.getByRole("region", { name: "Items in this session" }));
    expect(itemPanel.getByText("2 items").parentElement).toContainElement(itemPanel.getByText("Total price: €14.14"));
    const itemRows = within(summary).getAllByRole("row").slice(1);
    expect(itemRows).toHaveLength(2);
    expect(within(itemRows[0]).getByRole("rowheader")).toHaveTextContent("Small atlas");
    expect(within(itemRows[0]).getByRole("cell", { name: "North Star Books" })).toBeInTheDocument();
    expect(within(itemRows[1]).getByRole("rowheader")).toHaveTextContent("Zebra puzzle");

    expect(screen.getByText("Distinct items").parentElement).toHaveTextContent("2");
    expect(screen.queryByRole("region", { name: "Recent scans" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Items in this session" }).nextElementSibling)
      .toBe(screen.getByRole("region", { name: "Metrics" }));
    expect(vi.mocked(fetch).mock.calls.map(([input]) => new URL(String(input)).pathname)).toEqual([
      "/api/v1/sessions/session-only-1",
      "/api/v1/sessions/session-only-1/scans",
      "/api/v1/sessions/session-only-1/items",
    ]);

    await user.click(screen.getByRole("button", { name: /download csv/i }));
    expect(await screen.findByRole("status")).toHaveTextContent("CSV for Friday count is ready to download.");
    expect(downloads).toEqual([{ filename: "München Süd 100%-2026-12-20.csv", attached: true }]);

    const [exportUrl, exportOptions] = vi.mocked(fetch).mock.calls[3];
    expect(new URL(String(exportUrl)).pathname).toBe("/api/v1/sessions/session-only-1/export.csv");
    expect(exportOptions).toEqual(expect.objectContaining({ credentials: "include" }));
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  });

  it("uses all remaining attempts for the metrics and shows only cumulative counts in the timeline", async () => {
    mockSessionReviewApi({
      details: { ...session, totalScans: 4, matchedScans: 2 },
      records: [
        { id: "a4", status: "matched", ean: "123456", scannedAt: "2026-12-19T08:06:00Z" },
        { id: "a1", status: "not_found", ean: "999999", scannedAt: "2026-12-19T08:00:00Z" },
        { id: "a3", status: "ambiguous", ean: "777777", scannedAt: "2026-12-19T08:01:00Z" },
        { id: "a2", status: "matched", ean: "123456", scannedAt: "2026-12-19T08:00:30Z" },
      ],
    });
    const user = userEvent.setup();
    renderReview();

    const metrics = within(await screen.findByRole("region", { name: "Metrics" }));
    expect(metrics.getByText("Scan span").nextElementSibling).toHaveTextContent("6m");
    expect(metrics.getByText("Scans per minute").nextElementSibling).toHaveTextContent("0.5");
    expect(metrics.getByText("Longest scan gap").nextElementSibling).toHaveTextContent("5m");
    expect(metrics.getByText("Match rate").nextElementSibling).toHaveTextContent("50%");

    const chart = within(metrics.getByRole("figure", { name: "Scan timeline" }));
    const slider = chart.getByRole("slider", { name: "Explore scan timeline" });
    await user.click(slider);
    await user.keyboard("{ArrowRight}");
    expect(slider).toHaveAttribute("aria-valuetext", "30s since first scan. Cumulative scan attempts: 2");
    await user.keyboard("{End}");
    expect(slider).toHaveAttribute("aria-valuetext", "6m since first scan. Cumulative scan attempts: 4");

    expect(chart.queryByText("Scan timeline data")).not.toBeInTheDocument();
  });

  it("shows net counted units per minute beside scan pace, excluding imported starting counts", async () => {
    mockSessionReviewApi({
      records: [
        { id: "a1", status: "matched", ean: "000123", scannedAt: "2026-12-19T08:00:00Z" },
        { id: "a2", status: "quantity_set", ean: "16", scannedAt: "2026-12-19T08:00:10Z" },
        { id: "a3", status: "matched", ean: "000456", scannedAt: "2026-12-19T08:01:00Z" },
        { id: "a4", status: "ambiguous", ean: "000999", scannedAt: "2026-12-19T08:04:00Z" },
      ],
      items: [
        { ...item, id: "item-a", count: 116, importedCount: 100, summedPrice: "580.00" },
        { ...item, id: "item-b", ean: "000456", count: 1, summedPrice: "5.00" },
      ],
    });
    render(<LocaleProvider initialLocale="de"><SessionReview session={session} csrfToken="csrf" onContinue={vi.fn()} onDeleted={vi.fn()} /></LocaleProvider>);

    const metrics = within(await screen.findByRole("region", { name: "Kennzahlen" }));
    const articlePace = metrics.getByText("Artikel pro Minute");
    expect(articlePace.nextElementSibling).toHaveTextContent(/^4,3$/);
    expect(articlePace.parentElement?.previousElementSibling).toContainElement(metrics.getByText("Scans pro Minute"));
  });

  it("does not treat imported starting counts as scan attempts", async () => {
    mockSessionReviewApi({
      details: { ...session, totalScans: 0, matchedScans: 0 },
      items: [{ ...item, count: 7, importedCount: 7, summedPrice: "35.00" }],
    });
    render(<LocaleProvider initialLocale="de"><SessionReview session={session} csrfToken="csrf" onContinue={vi.fn()} onDeleted={vi.fn()} /></LocaleProvider>);

    const metrics = within(await screen.findByRole("region", { name: "Kennzahlen" }));
    expect(screen.getByText("Verschiedene Artikel").parentElement).toHaveTextContent("1");
    expect(screen.getByText("Scanversuche").parentElement).toHaveTextContent("0");
    for (const label of ["Scan-Zeitraum", "Scans pro Minute", "Artikel pro Minute", "Längste Scanpause", "Trefferquote"]) {
      expect(metrics.getByText(label).nextElementSibling).toHaveTextContent("—");
    }
    expect(metrics.queryByRole("figure")).not.toBeInTheDocument();
  });

  it("includes time between visits and keeps the overnight pace nonzero when rounded", async () => {
    mockSessionReviewApi({
      records: [
        { id: "a1", status: "matched", ean: item.ean, scannedAt: "2026-12-19T17:00:00Z" },
        { id: "a2", status: "not_found", ean: "999999", scannedAt: "2026-12-20T09:00:00Z" },
      ],
      items: [{ ...item, id: "item-a", count: 1, summedPrice: "5.00" }],
    });
    renderReview();

    const metrics = within(await screen.findByRole("region", { name: "Metrics" }));
    expect(metrics.getByText("Scan span").nextElementSibling).toHaveTextContent("16h");
    expect(metrics.getByText("Longest scan gap").nextElementSibling).toHaveTextContent("16h");
    expect(metrics.getByText("Scans per minute").nextElementSibling).toHaveTextContent("<0.1");
    expect(metrics.getByText("Articles per minute").nextElementSibling).toHaveTextContent(/^<0\.1$/);
  });

  it("does not plot tied timestamps or divide by a zero scan span", async () => {
    mockSessionReviewApi({ records: [
      { id: "a1", status: "matched", ean: "123456", scannedAt: "2026-12-19T08:00:00.123456Z" },
      { id: "a2", status: "not_found", ean: "999999", scannedAt: "2026-12-19T09:00:00.123456+01:00" },
    ] });
    renderReview();

    const metrics = within(await screen.findByRole("region", { name: "Metrics" }));
    expect(metrics.getByText("Scan span").nextElementSibling).toHaveTextContent("0s");
    expect(metrics.getByText("Longest scan gap").nextElementSibling).toHaveTextContent("0s");
    expect(metrics.getByText("Scans per minute").nextElementSibling).toHaveTextContent("—");
    expect(metrics.getByText("Articles per minute").nextElementSibling).toHaveTextContent("—");
    expect(metrics.getByText("Match rate").nextElementSibling).toHaveTextContent("50%");
    expect(metrics.queryByRole("figure")).not.toBeInTheDocument();
  });

  it("shows a zero article rate when time elapsed but no units were counted", async () => {
    mockSessionReviewApi({
      records: [
        { id: "a1", status: "not_found", ean: "999999", scannedAt: "2026-12-19T08:00:00Z" },
        { id: "a2", status: "ambiguous", ean: "000999", scannedAt: "2026-12-19T08:01:00Z" },
      ],
      items: [{ ...item, id: "item-a", count: 7, importedCount: 7, summedPrice: "35.00" }],
    });
    renderReview();

    const metrics = within(await screen.findByRole("region", { name: "Metrics" }));
    expect(metrics.getByText("Articles per minute").nextElementSibling).toHaveTextContent(/^0\.0$/);
  });

  it("distinguishes recorded scan times within the same millisecond", async () => {
    mockSessionReviewApi({ records: [
      { id: "a2", status: "matched", ean: "123456", scannedAt: "2026-12-19T08:00:00.123457Z" },
      { id: "a1", status: "not_found", ean: "999999", scannedAt: "2026-12-19T08:00:00.123456Z" },
    ] });
    renderReview();

    const metrics = within(await screen.findByRole("region", { name: "Metrics" }));
    expect(metrics.getByText("Scan span").nextElementSibling).toHaveTextContent("0.000001s");
    expect(metrics.getByRole("figure", { name: "Scan timeline" })).toBeInTheDocument();
  });

  it("offers a bounded quantity at the end of the row and cancels without a mutation", async () => {
    const requests = mockCountCorrectionApi(3, () => new Response(null, { status: 204 }));
    const user = userEvent.setup();
    renderReview();

    const trigger = await screen.findByRole("button", { name: /reduce count for small atlas/iu });
    const row = screen.getByRole("row", { name: /small atlas/iu });
    expect(within(row).getAllByRole("cell").at(-1)).toContainElement(trigger);
    await user.click(trigger);
    const dialog = within(screen.getByRole("dialog", { name: "Reduce count" }));
    const input = dialog.getByRole("spinbutton", { name: "Quantity to remove" });
    expect(input).toHaveValue(1);
    expect(input).toHaveAttribute("min", "1");
    expect(input).toHaveAttribute("max", "3");
    expect(input).toHaveFocus();
    expect(dialog.getByText("Small atlas")).toBeInTheDocument();

    for (const invalid of ["0", "1.5", "4"]) {
      await user.clear(input);
      await user.type(input, invalid);
      await user.click(dialog.getByRole("button", { name: "Reduce count" }));
      expect(dialog.getByRole("alert")).toHaveTextContent("Enter a whole number between 1 and 3.");
    }
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(requests).toHaveLength(0);
  });

  it("refreshes the summary, totals, and scan metrics after the full count is removed", async () => {
    const requests = mockCountCorrectionApi(2, (_request, update) => {
      update(0);
      return new Response(null, { status: 204 });
    });
    const user = userEvent.setup();
    renderReview();
    const removeScans = await screen.findByRole("button", { name: /reduce count for small atlas/iu });
    const itemPanel = within(screen.getByRole("region", { name: "Items in this session" }));
    expect(itemPanel.getByText("Total price: €10.00")).toBeInTheDocument();
    const metrics = within(screen.getByRole("region", { name: "Metrics" }));
    expect(metrics.getByText("Articles per minute").nextElementSibling).toHaveTextContent(/^2\.0$/);
    await user.click(removeScans);
    const dialog = within(screen.getByRole("dialog", { name: "Reduce count" }));
    const input = dialog.getByRole("spinbutton");
    await user.clear(input);
    await user.type(input, "2");
    await user.click(dialog.getByRole("button", { name: "Reduce count" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Count for Small atlas reduced.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("rowheader", { name: "Small atlas" })).not.toBeInTheDocument();
    expect(screen.getByText("Scan attempts").parentElement).toHaveTextContent("1");
    expect(screen.getByText("Matched scans").parentElement).toHaveTextContent("0");
    expect(itemPanel.getByText("Total price: €0.00")).toBeInTheDocument();
    expect(metrics.getByText("Scan span").nextElementSibling).toHaveTextContent("0s");
    expect(metrics.getByText("Match rate").nextElementSibling).toHaveTextContent("0%");
    expect(metrics.getByText("Scans per minute").nextElementSibling).toHaveTextContent("—");
    expect(metrics.getByText("Articles per minute").nextElementSibling).toHaveTextContent("—");
    expect(metrics.queryByRole("figure", { name: "Scan timeline" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: session.name })).toHaveFocus();
    expect(requests).toEqual([{ quantity: 2, requestId: expect.any(String), companyName: "North Star Books", articleNumber: "0042", ean: "000123" }]);
  });

  it("refreshes a stale count and requires a new valid confirmation", async () => {
    let stale = true;
    const requests = mockCountCorrectionApi(3, (_request, update) => {
      if (stale) {
        stale = false;
        update(1);
        return jsonResponse({ code: "count_correction_stale" }, 409);
      }
      update(0);
      return new Response(null, { status: 204 });
    });
    const user = userEvent.setup();
    renderReview();
    await user.click(await screen.findByRole("button", { name: /reduce count for small atlas/iu }));
    const dialog = within(screen.getByRole("dialog", { name: "Reduce count" }));
    const input = dialog.getByRole("spinbutton");
    await user.clear(input);
    await user.type(input, "3");
    await user.click(dialog.getByRole("button", { name: "Reduce count" }));

    expect(await dialog.findByRole("alert")).toHaveTextContent("No units were removed. Choose a new quantity.");
    expect(input).toHaveAttribute("max", "1");
    expect(input).toHaveValue(3);
    expect(requests).toHaveLength(1);
    await user.clear(input);
    await user.type(input, "1");
    await user.click(dialog.getByRole("button", { name: "Reduce count" }));
    await screen.findByRole("status");
    expect(requests.map(({ quantity }) => quantity)).toEqual([3, 1]);
    expect(requests[0].requestId).not.toEqual(requests[1].requestId);
  });

  it("retries an unconfirmed correction using the same request and quantity", async () => {
    let responseLost = true;
    const requests = mockCountCorrectionApi(3, (_request, update) => {
      if (responseLost) {
        responseLost = false;
        update(2);
        throw new TypeError("Connection closed before response");
      }
      return new Response(null, { status: 204 });
    });
    const user = userEvent.setup();
    renderReview();
    await user.click(await screen.findByRole("button", { name: /reduce count for small atlas/iu }));
    const dialog = within(screen.getByRole("dialog", { name: "Reduce count" }));
    await user.click(dialog.getByRole("button", { name: "Reduce count" }));
    expect(await dialog.findByRole("alert")).toBeInTheDocument();
    expect(dialog.getByRole("spinbutton")).toBeDisabled();
    await user.click(dialog.getByRole("button", { name: "Try again" }));
    await screen.findByRole("status");

    expect(requests).toHaveLength(2);
    expect(requests[0]).toEqual(requests[1]);
    expect(screen.getByText("Matched scans").parentElement).toHaveTextContent("2");
  });

  it("calls onContinue when the operator chooses to resume scanning", async () => {
    mockSessionReviewApi();
    const onContinue = vi.fn();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><SessionReview session={session} csrfToken="csrf" onContinue={onContinue} onDeleted={vi.fn()} /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: "Continue" }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("asks for confirmation in an in-page dialog before deleting a session", async () => {
    mockSessionReviewApi();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><SessionReview session={session} csrfToken="csrf" onContinue={vi.fn()} onDeleted={vi.fn()} /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /delete session/i }));
    const dialog = screen.getByRole("dialog", { name: /delete this session permanently/i });
    expect(dialog).toHaveTextContent(/friday count/i);
    expect(dialog).toHaveTextContent(/all scans saved in it/);
    expect(dialog).toHaveTextContent(/cannot be undone/);

    await user.click(within(dialog).getByRole("button", { name: /keep session/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("deletes the session only after confirmation and returns to the chooser", async () => {
    mockSessionReviewApi({ deleteSucceeds: true });
    const onDeleted = vi.fn();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><SessionReview session={session} csrfToken="csrf" onContinue={vi.fn()} onDeleted={onDeleted} /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /delete session/i }));
    const dialog = screen.getByRole("dialog", { name: /delete this session permanently/i });
    await user.click(within(dialog).getByRole("button", { name: /delete session/i }));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    const [deleteUrl, deleteOptions] = vi.mocked(fetch).mock.calls.at(-1)!;
    expect(new URL(String(deleteUrl)).pathname).toBe("/api/v1/sessions/session-only-1");
    expect(deleteOptions).toEqual(expect.objectContaining({ method: "DELETE" }));
    expect(new Headers(deleteOptions?.headers).get("X-CSRF-Token")).toBe("csrf");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
