import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LanguageSwitch } from "./LanguageSwitch";
import { LocaleProvider } from "../i18n/LocaleContext";

describe("LanguageSwitch", () => {
  it("is keyboard reachable, exposes the active locale, and switches without remounting children", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <LocaleProvider>
        <div>
          <LanguageSwitch />
          <input aria-label="Preserved field" defaultValue="keep me" onChange={onChange} />
        </div>
      </LocaleProvider>,
    );

    expect(screen.getByRole("radio", { name: "Deutsch" })).toBeChecked();
    await user.tab();
    await user.keyboard("{ArrowRight}");

    expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Deutsch" })).not.toBeChecked();
    expect(screen.getByLabelText("Preserved field")).toHaveValue("keep me");
  });
});
