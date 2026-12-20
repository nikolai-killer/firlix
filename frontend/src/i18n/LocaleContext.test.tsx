import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getRuntimeLocale } from "./localeRuntime";
import { catalogs, formatMessage, type MessageKey } from "./catalogs";
import { LocaleProvider, useLocale } from "./LocaleContext";

function Demo() {
  const { locale, setLocale, t, formatDate, formatNumber } = useLocale();
  return (
    <div>
      <p data-testid="locale">{locale}</p>
      <p data-testid="title">{t("auth.signIn.title")}</p>
      <p data-testid="date">{formatDate("2026-12-20T10:30:00Z", { dateStyle: "medium" })}</p>
      <p data-testid="number">{formatNumber(1234.5)}</p>
      <button type="button" onClick={() => setLocale("en")}>English</button>
    </div>
  );
}

describe("LocaleProvider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("starts in German, updates the document language, and exposes locale helpers", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <Demo />
      </LocaleProvider>,
    );

    expect(screen.getByTestId("locale")).toHaveTextContent("de");
    expect(screen.getByTestId("title")).toHaveTextContent("Bei Firlix anmelden");
    expect(screen.getByTestId("number")).toHaveTextContent("1.234,5");
    const germanDate = screen.getByTestId("date").textContent;
    expect(document.title).toBe("Firlix Inventar");
    expect(document.documentElement.lang).toBe("de");
    expect(getRuntimeLocale()).toBe("de");

    await user.click(screen.getByRole("button", { name: "English" }));

    expect(screen.getByTestId("locale")).toHaveTextContent("en");
    expect(screen.getByTestId("title")).toHaveTextContent("Sign in to Firlix");
    expect(screen.getByTestId("number")).toHaveTextContent("1,234.5");
    expect(screen.getByTestId("date").textContent).not.toBe(germanDate);
    expect(document.title).toBe("Firlix Inventory");
    expect(document.documentElement.lang).toBe("en");
    expect(getRuntimeLocale()).toBe("en");
  });

  it("keeps catalog keys and interpolation placeholders aligned across locales", () => {
    const keys = Object.keys(catalogs.de) as MessageKey[];
    expect(Object.keys(catalogs.en).sort()).toEqual([...keys].sort());

    const placeholders = (message: string) => (message.match(/\{\w+\}/g) ?? []).map((token) => token.slice(1, -1)).sort();
    for (const key of keys) {
      expect(placeholders(catalogs.en[key])).toEqual(placeholders(catalogs.de[key]));
    }

    expect(formatMessage("de", "sessions.chooser.counts.one", { total: 1, matched: 2 })).toBe("1 Scan · 2 Treffer");
    expect(formatMessage("en", "sessions.chooser.counts.one", { total: 1, matched: 2 })).toBe("1 scan · 2 matched");
  });
});
