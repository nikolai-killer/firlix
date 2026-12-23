import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { ItemSummary } from "./ItemSummary";

const items = [
  {
    id: "item-z", companyName: "Woodland Press", articleNumber: "B-20",
    description: "Zebra picture book", ean: "00020", count: 2,
    unitPrice: "Varies", summedPrice: "11.28",
  },
  {
    id: "item-a", companyName: "North Star Books", articleNumber: "A-01",
    description: "Almanac for children", ean: "00001", count: 1,
    unitPrice: "5.64", summedPrice: "5.64",
  },
];

describe("ItemSummary", () => {
  it("shows every item in alphabetical order with scan-time money values", () => {
    render(<LocaleProvider initialLocale="en"><ItemSummary items={items} /></LocaleProvider>);

    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Almanac for children")).toBeInTheDocument();
    expect(within(rows[0]).getByText("A-01")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Zebra picture book")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Varies")).toBeInTheDocument();
    expect(within(rows[1]).getByText("11.28")).toBeInTheDocument();
  });

  it("provides a clear empty state without inventing stock quantities", () => {
    render(<LocaleProvider initialLocale="de"><ItemSummary items={[]} /></LocaleProvider>);

    expect(screen.getByText("Gesamtpreis: 0,00 €")).toBeInTheDocument();
    expect(screen.getByText(/noch keine passenden artikel/i)).toBeInTheDocument();
    expect(screen.queryByText(/lagerbestand/i)).not.toBeInTheDocument();
  });
});
