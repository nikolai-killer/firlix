import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { CompanyForm } from "./CompanyForm";
import { saveCompany } from "./catalogApi";

vi.mock("./catalogApi", () => ({
  saveCompany: vi.fn(),
}));

describe("CompanyForm", () => {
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

    expect(screen.getByRole("spinbutton", { name: /priority/i })).toHaveValue(10);
    await user.type(screen.getByRole("textbox", { name: /supplier name/i }), "Little Lantern");
    await user.type(screen.getByRole("spinbutton", { name: /discount/i }), "5");
    await user.clear(screen.getByRole("spinbutton", { name: /priority/i }));
    await user.type(screen.getByRole("spinbutton", { name: /priority/i }), "0.29");
    await user.click(screen.getByRole("button", { name: /create supplier/i }));

    expect(saveCompany).toHaveBeenCalledWith(
      null,
      { name: "Little Lantern", discountPercent: "5", priority: "0.29" },
      "csrf",
    );
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ priority: "10.00" }), true);
  });

  it("rejects priorities with more than two fractional digits", async () => {
    const onSaved = vi.fn();
    const user = userEvent.setup();

    render(
      <LocaleProvider initialLocale="de">
        <CompanyForm company={null} csrfToken="csrf" defaultPriority="3" onSaved={onSaved} />
      </LocaleProvider>,
    );

    await user.type(screen.getByRole("textbox", { name: /lieferantenname/i }), "Little Lantern");
    await user.type(screen.getByRole("spinbutton", { name: /rabatt/i }), "5");
    await user.clear(screen.getByRole("spinbutton", { name: /priorität/i }));
    await user.type(screen.getByRole("spinbutton", { name: /priorität/i }), "1.234");
    await user.click(screen.getByRole("button", { name: /lieferant erstellen/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/höchstens zwei nachkommastellen/i);
    expect(saveCompany).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
