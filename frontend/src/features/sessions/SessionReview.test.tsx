import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { SessionReview } from "./SessionReview";

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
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
}: {
  details?: typeof session;
  records?: unknown[];
  items?: unknown[];
} = {}) {
  vi.mocked(fetch).mockImplementation(async (input) => {
    const pathname = new URL(String(input)).pathname;
    if (pathname === "/api/v1/sessions/session-only-1") return jsonResponse(details);
    if (pathname === "/api/v1/sessions/session-only-1/scans") return jsonResponse({ records });
    if (pathname === "/api/v1/sessions/session-only-1/items") return jsonResponse({ items });
    if (pathname === "/api/v1/sessions/session-only-1/export.csv") {
      return new Response("Artikelnummer;Beschreibung\n0042;Small atlas", {
        headers: { "Content-Type": "text/csv" },
      });
    }
    throw new Error(`Unexpected session review request: ${pathname}`);
  });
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
        { id: "item-z", companyName: "Toy House", articleNumber: "0099", description: "Zebra puzzle", ean: "000999", count: 1, unitPrice: "8.50", summedPrice: "8.50" },
        { id: "item-a", companyName: "North Star Books", articleNumber: "0042", description: "Small atlas", ean: "000123", count: 1, unitPrice: "5.64", summedPrice: "5.64" },
      ],
    });
    const user = userEvent.setup();
    const downloadClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      // Capture the transient anchor before SessionReview removes it from the document.
      expect(this.isConnected).toBe(true);
      expect(this.download).toBe("friday-count.csv");
    });

    render(<LocaleProvider initialLocale="en"><SessionReview session={session} csrfToken="csrf" onBack={vi.fn()} /></LocaleProvider>);

    expect(await screen.findByRole("heading", { name: "Friday count" })).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: /matched items and scan-time price totals/i })).toBeInTheDocument();
    expect(screen.getByText("Scan attempts").parentElement).toHaveTextContent("3");
    expect(screen.getByText("Matched scans").parentElement).toHaveTextContent("2");
    const summary = screen.getByRole("table", { name: /matched items and scan-time price totals/i });
    const itemRows = within(summary).getAllByRole("row").slice(1);
    expect(itemRows).toHaveLength(2);
    expect(within(itemRows[0]).getByRole("rowheader")).toHaveTextContent("Small atlas");
    expect(within(itemRows[0]).getByRole("cell", { name: "North Star Books" })).toBeInTheDocument();
    expect(within(itemRows[1]).getByRole("rowheader")).toHaveTextContent("Zebra puzzle");

    const recentScans = screen.getByRole("region", { name: "Recent scans" });
    const scanEntries = within(recentScans).getAllByRole("listitem");
    expect(scanEntries).toHaveLength(2);
    expect(scanEntries[0]).toHaveTextContent("000123");
    expect(scanEntries[1]).toHaveTextContent("000999");
    expect(vi.mocked(fetch).mock.calls.map(([input]) => new URL(String(input)).pathname)).toEqual([
      "/api/v1/sessions/session-only-1",
      "/api/v1/sessions/session-only-1/scans",
      "/api/v1/sessions/session-only-1/items",
    ]);

    await user.click(screen.getByRole("button", { name: /download csv/i }));
    expect(await screen.findByRole("status")).toHaveTextContent("CSV for Friday count is ready to download.");
    await waitFor(() => expect(downloadClick).toHaveBeenCalledOnce());

    const [exportUrl, exportOptions] = vi.mocked(fetch).mock.calls[3];
    expect(new URL(String(exportUrl)).pathname).toBe("/api/v1/sessions/session-only-1/export.csv");
    expect(exportOptions).toEqual(expect.objectContaining({ credentials: "include" }));
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  });

  it("returns to the chooser without losing the signed-in session context", async () => {
    mockSessionReviewApi();
    const onBack = vi.fn();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><SessionReview session={session} csrfToken="csrf" onBack={onBack} /></LocaleProvider>);

    await user.click(await screen.findByRole("button", { name: /back to sessions/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
