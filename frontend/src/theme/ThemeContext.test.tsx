import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ThemeToggle } from "../components/ThemeToggle";
import { LocaleProvider } from "../i18n/LocaleContext";
import { ThemeProvider } from "./ThemeContext";

function renderThemeToggle() {
  return render(
    <LocaleProvider initialLocale="en">
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    </LocaleProvider>,
  );
}

describe("theme preference", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  afterEach(() => {
    delete document.documentElement.dataset.theme;
  });

  it("switches between light and dark and saves the choice", async () => {
    const user = userEvent.setup();
    renderThemeToggle();

    await user.click(screen.getByRole("button", { name: "Switch to dark mode" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(window.localStorage.getItem("firlix-theme")).toBe("dark");
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(window.localStorage.getItem("firlix-theme")).toBe("light");
  });

  it("restores the saved choice on the next render", () => {
    window.localStorage.setItem("firlix-theme", "dark");
    renderThemeToggle();

    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeInTheDocument();
  });
});
