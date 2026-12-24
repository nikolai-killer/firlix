import { describe, expect, it } from "vitest";
import type { ScanRecord } from "../../api/types";
import { summarizeScans } from "./scanMetrics";

function scan(status: ScanRecord["status"], second: number): ScanRecord {
  return { id: String(second), ean: "50", status, scannedAt: `2026-01-01T10:00:0${second}Z` };
}

describe("quantity scan metrics", () => {
  it("includes both applied and rejected quantities in timing, but excludes them from match rate", () => {
    const records = [scan("matched", 0), scan("quantity_set", 1), scan("quantity_added", 3), scan("quantity_no_item", 6)];
    expect(summarizeScans(records)).toMatchObject({
      matchRate: 1,
      pace: 30,
      longestGapUs: 3_000_000,
      points: [
        { elapsedUs: 0, attempts: 1 }, { elapsedUs: 1_000_000, attempts: 2 },
        { elapsedUs: 3_000_000, attempts: 3 }, { elapsedUs: 6_000_000, attempts: 4 },
      ],
    });
    expect(summarizeScans([scan("quantity_zero", 0)]).matchRate).toBeNull();
    expect(summarizeScans([...records, scan("not_found", 7)]).matchRate).toBe(0.5);
  });
});
