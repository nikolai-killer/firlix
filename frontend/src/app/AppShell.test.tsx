import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../i18n/LocaleContext";
import { ThemeProvider } from "../theme/ThemeContext";
import { AppShell } from "./AppShell";

describe("AppShell", () => {
  it("keeps the username out of the top bar while retaining its controls", () => {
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
    expect(screen.getByRole("button", { name: "Abmelden" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dunkelmodus aktivieren" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Deutsch" })).toBeInTheDocument();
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
  });
});
