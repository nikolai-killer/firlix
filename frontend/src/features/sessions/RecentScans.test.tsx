import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ScanRecord } from "../../api/types";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { RecentScans } from "./RecentScans";

const records: ScanRecord[] = [
  { id: "old", ean: "0001", status: "not_found", scannedAt: "2026-12-18T10:00:00Z" },
  { id: "new", ean: "0002", status: "matched", scannedAt: "2026-12-19T10:00:00Z", itemSummary: {
    description: "Small atlas", companyName: "North Star Books", unitPrice: "5.64",
  } },
  { id: "ambiguous", ean: "0003", status: "ambiguous", scannedAt: "2026-12-19T09:00:00Z" },
];

describe("RecentScans", () => {
  it("renders scan activity newest first and explains unmatched and ambiguous outcomes", () => {
    render(<LocaleProvider initialLocale="en"><RecentScans records={records} /></LocaleProvider>);

    const entries = screen.getAllByRole("listitem");
    expect(within(entries[0]).getByText("0002")).toBeInTheDocument();
    expect(within(entries[1]).getByText("0003")).toBeInTheDocument();
    expect(within(entries[2]).getByText("0001")).toBeInTheDocument();
    expect(screen.getByText(/ambiguous match/i)).toBeInTheDocument();
    expect(screen.getByText(/not found/i)).toBeInTheDocument();
    expect(within(entries[0]).getByText("1 item")).toHaveClass("scan-entry__quantity");
    expect(within(entries[0]).getByText("North Star Books")).toBeInTheDocument();
    expect(Array.from(entries[0].querySelector(".scan-entry__main")?.children ?? []).map((child) => child.textContent)).toEqual([
      "Small atlas",
      "North Star Books",
      "0002",
    ]);
    expect(entries[0].querySelector("time")).toBeNull();
    expect(within(entries[2]).queryByText(/no catalog match/i)).not.toBeInTheDocument();
  });

  it("shows only the not-found label and company without the matched status in German", () => {
    render(<LocaleProvider initialLocale="de"><RecentScans records={records} /></LocaleProvider>);

    const entries = screen.getAllByRole("listitem");
    expect(within(entries[0]).getByText("North Star Books")).toBeInTheDocument();
    expect(within(entries[0]).queryByText("Erfasst")).not.toBeInTheDocument();
    expect(within(entries[0]).getByText("1 Artikel")).toBeInTheDocument();
    expect(entries[0].querySelector("time")).toBeNull();
    expect(within(entries[2]).getByText("Nicht gefunden")).toBeInTheDocument();
    expect(within(entries[2]).queryByText("Kein Katalogtreffer")).not.toBeInTheDocument();
  });

  it("shows a quantity barcode as units on its item row and updates that row after correction or undo", () => {
    const item: ScanRecord = { id: "atlas", status: "matched", ean: "12345678", scannedAt: "2026-12-19T10:00:00Z" };
    const quantity: ScanRecord = { id: "quantity", status: "quantity_set", ean: "5000", scannedAt: "2026-12-19T10:01:00Z",
      quantityTargetId: item.id, quantity: 500, quantityAfterScan: 500, quantityContribution: 499 };
    const view = (scans: ScanRecord[]) => <LocaleProvider initialLocale="de"><RecentScans records={scans} /></LocaleProvider>;
    const { rerender } = render(view([quantity, item]));

    const entry = screen.getByRole("listitem");
    expect(within(entry).getByText(item.ean)).toBeInTheDocument();
    expect(within(entry).getByText("500 Artikel")).toHaveClass("scan-entry__quantity");
    expect(screen.queryByText(quantity.ean)).not.toBeInTheDocument();
    expect(screen.getByText("500", { selector: ".panel-count" })).toBeInTheDocument();

    rerender(view([{ ...quantity, quantityContribution: 496 }, item]));
    expect(within(entry).getByText("497 Artikel")).toBeInTheDocument();
    rerender(view([item]));
    expect(within(entry).getByText("1 Artikel")).toBeInTheDocument();
  });

  it("groups adjacent scans of the same item but starts a new row after another item", () => {
    const repeatedRecords: ScanRecord[] = [
      { id: "old-atlas", ean: "0001", status: "matched", scannedAt: "2026-12-19T08:00:00Z" },
      { id: "intervening-item", ean: "0002", status: "matched", scannedAt: "2026-12-19T10:00:00Z" },
      { id: "newest-atlas", ean: "0001", status: "matched", scannedAt: "2026-12-19T10:02:00Z" },
      { id: "adjacent-atlas", ean: "0001", status: "matched", scannedAt: "2026-12-19T10:01:00Z" },
    ];
    render(<LocaleProvider initialLocale="en"><RecentScans records={repeatedRecords} /></LocaleProvider>);

    const entries = screen.getAllByRole("listitem");
    expect(entries).toHaveLength(3);
    expect(within(entries[0]).getByText("0001")).toBeInTheDocument();
    expect(within(entries[0]).getByText("2 items")).toHaveClass("scan-entry__quantity");
    expect(entries[0].querySelector("time")).toBeNull();
    expect(within(entries[1]).getByText("0002")).toBeInTheDocument();
    expect(within(entries[2]).getByText("0001")).toBeInTheDocument();
    expect(within(entries[2]).queryByText(/scans/)).not.toBeInTheDocument();
    expect(screen.getByText("4", { selector: ".panel-count" })).toBeInTheDocument();
  });
});
