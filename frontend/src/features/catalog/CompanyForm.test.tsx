import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { CompanyForm } from "./CompanyForm";
import { saveCompany } from "./catalogApi";

vi.mock("./catalogApi", () => ({
  saveCompany: vi.fn(),
}));

describe("CompanyForm", () => {
  beforeEach(() => {
    vi.mocked(saveCompany).mockReset();
  });

  it("uses the passed default priority for new suppliers and submits valid decimals", async () => {
    vi.mocked(saveCompany).mockResolvedValue({
      id: "company-new",
      name: "Little Lantern",
      discountPercent: "5",
      priority: "10.00",
      itemCount: 0,
    });
    const onSaved = vi.fn();
    const user = userEvent.setup();

    render(
      <LocaleProvider initialLocale="en">
        <CompanyForm company={null} csrfToken="csrf" defaultPriority="10" onSaved={onSaved} />
      </LocaleProvider>,
    );

    const priorityInput = screen.getByLabelText(/priority/i);
    expect(priorityInput).toHaveValue("10");
    await user.type(screen.getByRole("textbox", { name: /supplier name/i }), "Little Lantern");
    await user.type(screen.getByRole("spinbutton", { name: /discount/i }), "5");
    await user.clear(priorityInput);
    await user.type(priorityInput, "0.29");
    await user.click(screen.getByRole("button", { name: /create supplier/i }));

    expect(saveCompany).toHaveBeenCalledWith(
      null,
      { name: "Little Lantern", discountPercent: "5", priority: "0.29" },
      "csrf",
    );
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ priority: "10.00" }), true);
  });

  it.each(["1.234", "1,000", "1.234,56", "1,2,3"])("rejects the invalid priority %s", async (value) => {
    const onSaved = vi.fn();
    const user = userEvent.setup();

    render(
      <LocaleProvider initialLocale="de">
        <CompanyForm company={null} csrfToken="csrf" defaultPriority="3" onSaved={onSaved} />
      </LocaleProvider>,
    );

    await user.type(screen.getByRole("textbox", { name: /lieferantenname/i }), "Little Lantern");
    const priorityInput = screen.getByLabelText(/priorität/i);
    await user.clear(priorityInput);
    await user.type(priorityInput, value);
    await user.click(screen.getByRole("button", { name: /lieferant erstellen/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/höchstens zwei nachkommastellen/i);
    expect(saveCompany).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
