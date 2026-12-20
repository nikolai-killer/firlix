import type { ReactNode } from "react";
import { Button } from "../components/Button";

export type WorkspaceView = "scan" | "sessions" | "catalog";

interface AppShellProps {
  children: ReactNode;
  currentView: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
  onSignOut: () => void;
  operatorName: string;
  activeSessionName?: string;
}

const navigation: { id: WorkspaceView; label: string; description: string }[] = [
  { id: "scan", label: "Scan", description: "Capture barcodes" },
  { id: "sessions", label: "Sessions", description: "Create or resume work" },
  { id: "catalog", label: "Catalog", description: "Manage suppliers and items" },
];

export function AppShell({
  children,
  currentView,
  onNavigate,
  onSignOut,
  operatorName,
  activeSessionName,
}: AppShellProps) {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="app-rail" aria-label="Application navigation">
        <div className="brand-lockup" aria-label="Firlix inventory">
          <span className="brand-lockup__mark" aria-hidden="true">F</span>
          <span className="brand-lockup__text">
            <span className="brand-lockup__name">Firlix</span>
            <span className="brand-lockup__descriptor">Inventory</span>
          </span>
        </div>
        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              aria-current={currentView === item.id ? "page" : undefined}
              className={`primary-nav__item${currentView === item.id ? " is-active" : ""}`}
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
            >
              <span className={`nav-mark nav-mark--${item.id}`} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="app-rail__footnote">
          <span className="app-rail__indicator" aria-hidden="true" />
          <span>One operator workspace</span>
        </div>
      </aside>
      <div className="app-main-column">
        <header className="topbar">
          <div className="topbar__session">
            <span className="topbar__label">Active session</span>
            <span className="topbar__value">{activeSessionName ?? "No session selected"}</span>
          </div>
          <div className="topbar__operator">
            <span className="operator-name">{operatorName || "Operator"}</span>
            <Button type="button" variant="quiet" className="sign-out-button" onClick={onSignOut}>Sign out</Button>
          </div>
        </header>
        <div className="mobile-nav-wrap">
          <nav className="mobile-nav" aria-label="Main navigation">
            {navigation.map((item) => (
              <button
                aria-current={currentView === item.id ? "page" : undefined}
                className={`mobile-nav__item${currentView === item.id ? " is-active" : ""}`}
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
        <main className="workspace-main" id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
