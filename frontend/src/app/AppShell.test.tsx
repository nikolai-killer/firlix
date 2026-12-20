import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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
      >
        <p>Workspace</p>
        </AppShell>
      </ThemeProvider>,
    );

    const topbar = screen.getByRole("banner");
    expect(topbar).not.toHaveTextContent("Operator");
    expect(screen.getByRole("button", { name: "Abmelden" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dunkelmodus aktivieren" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Deutsch" })).toBeInTheDocument();
  });
});
