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
  });
});
