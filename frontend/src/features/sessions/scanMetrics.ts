import type { ScanRecord } from "../../api/types";
import { localeTag } from "../../i18n/formatters";
import type { Locale } from "../../i18n/catalogs";

const SECOND_US = 1_000_000;
const MINUTE_US = 60 * SECOND_US;

export interface ScanTimelinePoint {
  elapsedUs: number;
  attempts: number;
}

function scanTimeUs(scannedAt: string): number {
  // The API sends up to six fractional digits; Date.parse only keeps the first three.
  const subMillisecond = /\.\d{3}(\d{1,3})/.exec(scannedAt)?.[1] ?? "";
  return Date.parse(scannedAt) * 1_000 + Number(subMillisecond.padEnd(3, "0"));
}

export function summarizeScans(records: readonly ScanRecord[]) {
  const times = records.map(({ scannedAt }) => scanTimeUs(scannedAt)).sort((a, b) => a - b);
  const lookups = records.filter(({ status }) => !status.startsWith("quantity_"));
  const matchRate = lookups.length ? lookups.filter(({ status }) => status === "matched").length / lookups.length : null;
  const points: ScanTimelinePoint[] = [];
  if (!times.length || times.some((time) => !Number.isFinite(time))) {
    return { spanUs: null, pace: null, longestGapUs: null, matchRate, points };
  }

  const spanUs = times[times.length - 1] - times[0];
  let longestGapUs = 0;
  for (let index = 0; index < times.length; index += 1) {
    const time = times[index];
    if (index > 0) longestGapUs = Math.max(longestGapUs, time - times[index - 1]);

    const point = points.at(-1);
    if (point && time === times[index - 1]) point.attempts += 1;
    else points.push({ elapsedUs: time - times[0], attempts: index + 1 });
  }

  return {
    spanUs,
    pace: spanUs > 0 ? (times.length - 1) / (spanUs / MINUTE_US) : null,
    longestGapUs: times.length > 1 ? longestGapUs : null,
    matchRate,
    points,
  };
}

export function articlesPerMinute(countedUnits: number, spanUs: number | null): number | null {
  return spanUs !== null && spanUs > 0 ? countedUnits / (spanUs / MINUTE_US) : null;
}

export function createScanDurationFormatter(locale: Locale) {
  const units = [
    ["day", 24 * 60 * MINUTE_US],
    ["hour", 60 * MINUTE_US],
    ["minute", MINUTE_US],
  ] as const;
  const parts = units.map(([unit, size]) => ({
    size,
    format: new Intl.NumberFormat(localeTag(locale), { style: "unit", unit, unitDisplay: "narrow" }).format,
  }));
  const formatSeconds = new Intl.NumberFormat(localeTag(locale), {
    style: "unit", unit: "second", unitDisplay: "narrow", maximumFractionDigits: 6,
  }).format;

  return (timeUs: number, precise = false): string => {
    let remaining = !precise && timeUs >= SECOND_US ? Math.floor(timeUs / SECOND_US) * SECOND_US : timeUs;
    const formatted: string[] = [];
    for (const { size, format } of parts) {
      const count = Math.floor(remaining / size);
      if (count) formatted.push(format(count));
      remaining %= size;
    }
    if (remaining || !formatted.length) formatted.push(formatSeconds(remaining / SECOND_US));
    return formatted.join(" ");
  };
}
