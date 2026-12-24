import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { Scanner } from "./Scanner";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const matched = (ean: string, requestId: string) => ({
  record: {
    id: `record-${requestId}`,
    sessionId: "session-1",
    requestId,
    ean,
    scannedAt: "2026-12-19T10:00:00Z",
    status: "matched",
  },
  itemSummary: {
    id: "item-1",
    companyName: "North Star Books",
    articleNumber: "0042",
    description: "A small atlas",
    ean,
    count: 1,
    unitPrice: "5.64",
    summedPrice: "5.64",
  },
});

function enterCode(input: HTMLElement, ean: string) {
  fireEvent.change(input, { target: { value: ean } });
  fireEvent.keyDown(input, { key: "Enter", code: "Enter", charCode: 13 });
  fireEvent.submit(input.closest("form")!);
}

describe("Scanner", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it("keeps the panel header concise and renders its accessory there", () => {
    render(
      <LocaleProvider initialLocale="en">
        <Scanner
          sessionId="session-1"
          csrfToken="csrf"
          onRecord={vi.fn()}
          headerAccessory={<select aria-label="Failure sound"><option>Buzzer</option></select>}
        />
      </LocaleProvider>,
    );

    const title = screen.getByRole("heading", { level: 2, name: "Scan a barcode" });
    expect(title.closest(".scanner-panel__heading")).toContainElement(screen.getByRole("combobox", { name: "Failure sound" }));
    expect(screen.getByRole("textbox", { name: "Scan a barcode" })).toBeInTheDocument();
    expect(screen.queryByText("Ready")).not.toBeInTheDocument();
    expect(screen.queryByText("Scan a code and press Enter. Leading zeroes are kept.")).not.toBeInTheDocument();
    expect(document.querySelector(".scanner-feedback-region")).not.toBeInTheDocument();
  });

  it("uses a compact feedback region while a scan moves from pending to matched", async () => {
    let finishScan!: (response: Response) => void;
    vi.mocked(fetch).mockReturnValueOnce(new Promise<Response>((resolve) => { finishScan = resolve; }));
    const { container } = render(<LocaleProvider initialLocale="en"><Scanner sessionId="session-1" csrfToken="csrf" onRecord={vi.fn()} /></LocaleProvider>);

    enterCode(screen.getByRole("textbox"), "0001234567890");

    const region = container.querySelector<HTMLElement>(".scanner-feedback-region")!;
    expect(region).toHaveTextContent("Saving scans in order…");
    expect(within(region).getAllByRole("status")).toHaveLength(1);
    finishScan(jsonResponse(matched("0001234567890", "one")));
    await screen.findByText("Scan saved. Item total updated.");
    expect(container.querySelector(".scanner-feedback-region")).toBe(region);
    expect(within(region).getAllByRole("status")).toHaveLength(1);
  });

  it("does not re-add a corrected scan or interrupt the queue when its retry returns no content", async () => {
    const onRecord = vi.fn();
    const onUnsuccessfulScan = vi.fn();
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(jsonResponse(matched("000654", "next")));
    render(<LocaleProvider initialLocale="en"><Scanner sessionId="session-1" csrfToken="csrf" onRecord={onRecord} onUnsuccessfulScan={onUnsuccessfulScan} /></LocaleProvider>);
    const input = screen.getByRole("textbox");
    enterCode(input, "000321");
    expect(await screen.findByText("This scan was already removed.")).toBeInTheDocument();
    expect(onRecord).not.toHaveBeenCalled();
    enterCode(input, "000654");
    await waitFor(() => expect(onRecord).toHaveBeenCalledTimes(1));
    expect(onUnsuccessfulScan).not.toHaveBeenCalled();
  });

  it("uses the latest local item for a queued quantity and restores the prior target on undo", async () => {
    const onRecord = vi.fn();
    const onUnsuccessfulScan = vi.fn();
    const mount = (lastUndoneScanId?: string) => (
      <LocaleProvider initialLocale="de">
        <Scanner sessionId="session-1" csrfToken="csrf" onRecord={onRecord}
          onUnsuccessfulScan={onUnsuccessfulScan} lastUndoneScanId={lastUndoneScanId} />
      </LocaleProvider>
    );
    const first = matched("6001", "first");
    const second = matched("6002", "second");
    const applied = { ...first, record: { ...first.record, id: "quantity", ean: "105", status: "quantity_set",
      description: "Kleiner Atlas", quantity: 10, quantityAfterScan: 10 } };
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(first)).mockResolvedValueOnce(jsonResponse(second))
      .mockResolvedValueOnce(jsonResponse(applied));
    const { rerender } = render(mount());
    const input = screen.getByRole("textbox");
    enterCode(input, "6001");
    enterCode(input, "6002");
    await waitFor(() => expect(onRecord).toHaveBeenCalledTimes(2));

    rerender(mount(second.record.id));
    enterCode(input, "105");

    expect(await screen.findByText("Scan gespeichert. Artikelsumme aktualisiert.")).toBeInTheDocument();
    expect(screen.queryByText(/Für diesen Scan/)).not.toBeInTheDocument();
    const requests = vi.mocked(fetch).mock.calls.map(([, options]) => JSON.parse(String(options?.body)));
    expect(requests[0]).not.toHaveProperty("targetScanId");
    expect(requests[2]).toMatchObject({ scannerId: requests[0].scannerId, targetScanId: first.record.id, ean: "105" });
    expect(requests[0].scannerId).toBeTruthy();
    expect(onUnsuccessfulScan).not.toHaveBeenCalled();
  });

  it("preserves leading zeroes and serializes quick Enter submissions in order", async () => {
    let finishFirst!: (response: Response) => void;
    const firstRequest = new Promise<Response>((resolve) => { finishFirst = resolve; });
    vi.mocked(fetch)
      .mockReturnValueOnce(firstRequest)
      .mockResolvedValueOnce(jsonResponse(matched("0001234567890", "second")));
    const onRecord = vi.fn();
    const onUnsuccessfulScan = vi.fn();
    render(<LocaleProvider initialLocale="en"><Scanner sessionId="session-1" csrfToken="csrf" onRecord={onRecord} onUnsuccessfulScan={onUnsuccessfulScan} /></LocaleProvider>);
    const input = screen.getByRole("textbox");

    enterCode(input, "0001234567890");
    enterCode(input, "0009876543210");

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toMatchObject({
      ean: "0001234567890",
    });
    finishFirst(jsonResponse(matched("0001234567890", "first")));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body))).toMatchObject({
      ean: "0009876543210",
    });
    await waitFor(() => expect(onRecord).toHaveBeenCalledTimes(2));
    expect(onUnsuccessfulScan).not.toHaveBeenCalled();
    const firstBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
    const secondBody = JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body));
    expect(firstBody.requestId).not.toBe(secondBody.requestId);
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("shows an explicit not-saved rescan message after a 503 and never retries automatically", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ code: "database_unavailable", message: "Service unavailable.", details: null }, 503),
    );
    const onUnsuccessfulScan = vi.fn();
    render(<LocaleProvider initialLocale="en"><Scanner sessionId="session-1" csrfToken="csrf" onRecord={vi.fn()} onUnsuccessfulScan={onUnsuccessfulScan} /></LocaleProvider>);
    const input = screen.getByRole("textbox");

    enterCode(input, "000321");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/000321.*not saved/i);
    expect(screen.queryByText("Show error details")).not.toBeInTheDocument();
    expect(console.error).toHaveBeenCalledWith("Barcode scan submission failed", expect.objectContaining({
      ean: "000321",
      unsentEans: [],
    }));
    expect(onUnsuccessfulScan).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("plays the failure sound for queued scans that are discarded after a request fails", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const onUnsuccessfulScan = vi.fn();
    render(<LocaleProvider initialLocale="en"><Scanner sessionId="session-1" csrfToken="csrf" onRecord={vi.fn()} onUnsuccessfulScan={onUnsuccessfulScan} /></LocaleProvider>);
    const input = screen.getByRole("textbox");

    enterCode(input, "000321");
    enterCode(input, "000654");

    expect(await screen.findByRole("alert")).toHaveTextContent(/some scans weren't sent.*check your connection/i);
    expect(screen.queryByText("Show error details")).not.toBeInTheDocument();
    expect(console.error).toHaveBeenCalledWith("Barcode scan submission failed", expect.objectContaining({
      ean: "000321",
      unsentEans: ["000654"],
    }));
    expect(onUnsuccessfulScan).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("plays the error sound when the backend cannot be reached", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const onUnsuccessfulScan = vi.fn();
    render(<LocaleProvider initialLocale="de"><Scanner sessionId="session-1" csrfToken="csrf" onRecord={vi.fn()} onUnsuccessfulScan={onUnsuccessfulScan} /></LocaleProvider>);

    enterCode(screen.getByRole("textbox"), "asdf");

    expect(await screen.findByRole("alert")).toHaveTextContent("Scanversuch fehlgeschlagen. Bitte überprüfe Deine Internetverbindung.");
    expect(onUnsuccessfulScan).toHaveBeenCalledTimes(1);
  });

  it("shows a generic error and logs details for unexpected scan failures", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({
      code: "internal_error",
      message: "Detailed server failure",
      details: null,
    }, 500));
    const onUnsuccessfulScan = vi.fn();
    render(<LocaleProvider initialLocale="en"><Scanner sessionId="session-1" csrfToken="csrf" onRecord={vi.fn()} onUnsuccessfulScan={onUnsuccessfulScan} /></LocaleProvider>);

    enterCode(screen.getByRole("textbox"), "asdf");

    expect(await screen.findByRole("alert")).toHaveTextContent("Unknown error. Check your internet connection.");
    expect(screen.queryByText("Detailed server failure")).not.toBeInTheDocument();
    expect(console.error).toHaveBeenCalledWith("Barcode scan submission failed", expect.objectContaining({
      ean: "asdf",
      reason: expect.objectContaining({ message: "Detailed server failure" }),
    }));
    expect(onUnsuccessfulScan).toHaveBeenCalledTimes(1);
  });

  it("plays the failure sound for ambiguous scans", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({
      record: {
        id: "record-a", sessionId: "session-1", requestId: "r1", ean: "1234",
        scannedAt: "2026-12-19T10:00:00Z", status: "ambiguous",
      },
    }));
    const onUnsuccessfulScan = vi.fn();
    render(<LocaleProvider initialLocale="en"><Scanner sessionId="session-1" csrfToken="csrf" onRecord={vi.fn()} onUnsuccessfulScan={onUnsuccessfulScan} /></LocaleProvider>);
    enterCode(screen.getByRole("textbox"), "1234");

    expect(await screen.findByText(/more than one supplier matches/i)).toBeInTheDocument();
    expect(onUnsuccessfulScan).toHaveBeenCalledTimes(1);
  });

  it("styles not-found feedback as an error", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({
      record: {
        id: "record-n", sessionId: "session-1", requestId: "r1", ean: "asdfadf",
        scannedAt: "2026-12-19T10:00:00Z", status: "not_found",
      },
    }));
    const onUnsuccessfulScan = vi.fn();
    render(<LocaleProvider initialLocale="de"><Scanner sessionId="session-1" csrfToken="csrf" onRecord={vi.fn()} onUnsuccessfulScan={onUnsuccessfulScan} /></LocaleProvider>);
    enterCode(screen.getByRole("textbox"), "asdfadf");

    const feedback = await screen.findByText(/EAN asdfadf nicht im Katalog gefunden/i);
    expect(feedback).toHaveClass("scan-feedback--not-found");
    expect(onUnsuccessfulScan).toHaveBeenCalledTimes(1);
  });
});
