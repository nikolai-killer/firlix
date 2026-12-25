import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { CatalogItem } from "../../api/types";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { ItemTable } from "./ItemTable";

function createItems(count: number): CatalogItem[] {
  return Array.from({ length: count }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    return {
      id: `item-${number}`,
      companyId: "company-a",
      articleNumber: `ART-${number}`,
      description: `Item ${number}`,
      ean: `000000${number}`,
      nettoPrice: `${index + 1}.00`,
    };
  });
}

function renderItemTable(items = createItems(12)) {
  return render(
    <LocaleProvider initialLocale="en">
      <ItemTable
        companyId="company-a"
        items={items}
        csrfToken="csrf"
        onReload={vi.fn()}
        onItemRemoved={vi.fn()}
        onStatus={vi.fn()}
        deleteAllDisabled={false}
        onDeleteAll={vi.fn()}
      />
    </LocaleProvider>,
  );
}

describe("ItemTable", () => {
  it("paginates the article table and leaves out the status column", async () => {
    const user = userEvent.setup();
    renderItemTable();

    const table = screen.getByRole("table", { name: /items belonging to the selected supplier/i });
    expect(within(table).getAllByRole("row")).toHaveLength(11);
    expect(within(table).queryByRole("columnheader", { name: /state/i })).not.toBeInTheDocument();
    expect(within(table).getByRole("row", { name: /item 01/i })).toBeInTheDocument();
    expect(within(table).queryByRole("row", { name: /item 11/i })).not.toBeInTheDocument();
    expect(screen.getByText("Items 1–10 of 12")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByRole("row", { name: /item 11/i })).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
  });

  it("searches article number, description, and EAN and resets to the first page", async () => {
    const user = userEvent.setup();
    renderItemTable();

    await user.click(screen.getByRole("button", { name: "Next" }));
    const search = screen.getByRole("searchbox", { name: "Search articles" });
    await user.type(search, "00000003");

    const table = screen.getByRole("table", { name: /items belonging to the selected supplier/i });
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    expect(within(table).getByRole("row", { name: /item 03/i })).toBeInTheDocument();
    expect(within(table).queryByRole("row", { name: /item 11/i })).not.toBeInTheDocument();
    expect(screen.getByText("Items 1–1 of 1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
  });

  it("shows the add-item form in a separate panel below the table", () => {
    const { container } = renderItemTable(createItems(1));
    const listPanel = container.querySelector<HTMLElement>(".item-management");
    const addPanel = container.querySelector<HTMLElement>(".add-item-panel");

    expect(listPanel).not.toBeNull();
    expect(addPanel).not.toBeNull();
    if (!listPanel || !addPanel) throw new Error("Expected item list and add-item panels");
    expect(listPanel.compareDocumentPosition(addPanel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(addPanel).getByRole("heading", { name: "Add an item" })).toBeInTheDocument();
    expect(within(addPanel).getByRole("button", { name: "Add item" })).toBeInTheDocument();
  });
});
