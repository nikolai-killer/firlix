import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { formatMessage, type Locale, type MessageKey, type Translate } from "./catalogs";
import { formatDate as formatLocaleDate, formatNumber as formatLocaleNumber } from "./formatters";
import { setRuntimeLocale } from "./localeRuntime";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (nextLocale: Locale) => void;
  t: Translate;
  formatDate: (value: string | number | Date, options?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number | string, options?: Intl.NumberFormatOptions) => string;
}

const defaultContextValue: LocaleContextValue = {
  locale: "de",
  setLocale: () => undefined,
  t: ((key: MessageKey, values?: Record<string, string | number>) => formatMessage("de", key, values)) as Translate,
  formatDate: (value, options) => formatLocaleDate("de", value, options),
  formatNumber: (value, options) => formatLocaleNumber("de", value, options),
};

const LocaleContext = createContext<LocaleContextValue>(defaultContextValue);

export function LocaleProvider({ children, initialLocale = "de" }: { children: ReactNode; initialLocale?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    setRuntimeLocale(initialLocale);
    return initialLocale;
  });
  const setLocale = useCallback((nextLocale: Locale) => {
    setRuntimeLocale(nextLocale);
    setLocaleState(nextLocale);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
      document.title = formatMessage(locale, "document.title");
    }
  }, [locale]);

  const value = useMemo<LocaleContextValue>(() => ({
    locale,
    setLocale,
    t: ((key: MessageKey, values?: Record<string, string | number>) => formatMessage(locale, key, values)) as Translate,
    formatDate: (value, options) => formatLocaleDate(locale, value, options),
    formatNumber: (value, options) => formatLocaleNumber(locale, value, options),
  }), [locale, setLocale]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
