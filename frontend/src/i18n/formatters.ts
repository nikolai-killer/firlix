import type { Locale } from "./catalogs";

export function localeTag(locale: Locale): "de-DE" | "en-GB" {
  return locale === "de" ? "de-DE" : "en-GB";
}

export function formatDate(locale: Locale, value: string | number | Date, options?: Intl.DateTimeFormatOptions): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.valueOf()) ? String(value) : new Intl.DateTimeFormat(localeTag(locale), options).format(date);
}

export function formatNumber(locale: Locale, value: number | string, options?: Intl.NumberFormatOptions): string {
  const numericValue = typeof value === "string" ? Number(value) : value;
  return Number.isFinite(numericValue) ? new Intl.NumberFormat(localeTag(locale), options).format(numericValue) : String(value);
}
