import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { version } from "../../package.json";
import { LocaleProvider } from "../i18n/LocaleContext";
import { ThemeProvider } from "../theme/ThemeContext";
import { AppShell } from "./AppShell";

describe("AppShell", () => {
  it("shows theme and sign-out controls without a username or language switcher", () => {
    render(
      <ThemeProvider>
        <AppShell
          currentView="sessions"
          onNavigate={vi.fn()}
          onSignOut={vi.fn()}
          connectionStatus="connected"
        >
          <p>Workspace</p>
        </AppShell>
      </ThemeProvider>,
    );

    const topbar = screen.getByRole("banner");
    expect(topbar).not.toHaveTextContent("Operator");
    expect(screen.getByRole("status")).toHaveTextContent("Verbunden");
    expect(within(topbar).getByRole("button", { name: "Abmelden" })).toBeInTheDocument();
    expect(within(topbar).getByRole("button", { name: "Dunkelmodus aktivieren" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /^(Sprache|Language)$/i })).not.toBeInTheDocument();
  });

  it("uses the Firlefanz logo as a shortcut to Sessions above connection status", async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <AppShell
          currentView="scan"
          onNavigate={onNavigate}
          onSignOut={vi.fn()}
          connectionStatus="connected"
        >
          <p>Workspace</p>
        </AppShell>
      </ThemeProvider>,
    );

    const logoButton = screen.getByRole("button", { name: "Firlefanz – Sessions öffnen" });
    expect(logoButton.querySelector("img")).toHaveAttribute("src", "/firlefanz.gif");
    expect(screen.getByRole("status").parentElement?.previousElementSibling).toBe(logoButton);

    await user.click(logoButton);
    expect(onNavigate).toHaveBeenCalledWith("sessions");
  });

  it("shows the package version next to the connection status in the sidebar", () => {
    render(
      <ThemeProvider>
        <AppShell
          currentView="sessions"
          onNavigate={vi.fn()}
          onSignOut={vi.fn()}
          connectionStatus="connected"
        >
          <p>Workspace</p>
        </AppShell>
      </ThemeProvider>,
    );

    const sidebar = within(screen.getByRole("complementary"));
    expect(sidebar.getByRole("status").parentElement).toContainElement(sidebar.getByText(`v${version}`));
  });

  it("localizes the connected status in English", () => {
    render(
      <LocaleProvider initialLocale="en">
        <ThemeProvider>
          <AppShell
            currentView="sessions"
            onNavigate={vi.fn()}
            onSignOut={vi.fn()}
            connectionStatus="connected"
          >
            <p>Workspace</p>
          </AppShell>
        </ThemeProvider>
      </LocaleProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Connected");
    expect(screen.getByRole("button", { name: "Firlefanz – open Sessions" })).toBeInTheDocument();
  });
});
