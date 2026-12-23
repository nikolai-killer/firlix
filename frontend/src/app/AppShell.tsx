import type { ReactNode } from "react";
import { version } from "../../package.json";
import { Button } from "../components/Button";
import { BrandLockup } from "../components/BrandLockup";
import { CompanyLogo } from "../components/CompanyLogo";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { ThemeToggle } from "../components/ThemeToggle";
import { useLocale } from "../i18n/LocaleContext";

export type WorkspaceView = "scan" | "sessions" | "catalog";
export type BackendConnectionStatus = "checking" | "connected" | "disconnected";

const navigationIconPaths: Record<WorkspaceView, string> = {
  scan: "M1,21V16H3v3H6v2H1Zm17,0V19h3V16h2v5H18ZM4,18V6H6V18H4Zm3,0V6H8V18H7Zm3,0V6h2V18H10Zm3,0V6h3V18H13Zm4,0V6h1V18H17Zm2,0V6h1V18H19ZM1,8V3H6V5H3V8H1ZM21,8V5H18V3h5V8H21Z",
  sessions: "M6,22q-0.82,0-1.41-0.59T4,20V8Q4,7.18 4.59,6.59T6,6H8Q8,4.35 9.18,3.17T12,2t2.83,1.17T16,6h2q0.82,0 1.41,0.59Q20,7.18 20,8V20q0,0.82-0.59,1.41T18,22H6Zm0-2H18V8H16v2q0,0.42-0.29,0.71T15,11t-0.71-0.29Q14,10.43 14,10V8H10v2q0,0.42-0.29,0.71T9,11q-0.42,0-0.71-0.29Q8,10.43 8,10V8H6V20ZM10,6h4q0-0.82-0.59-1.41T12,4T10.59,4.59Q10,5.18 10,6ZM6,20V8V20Z",
  catalog: "M10,14h4V12H10v2Zm0-3h8V9H10v2Zm0-3h8V6H10V8ZM8,18q-0.82,0-1.41-0.59T6,16V4Q6,3.17 6.59,2.59T8,2H20q0.83,0 1.41,0.59T22,4V16q0,0.82-0.59,1.41T20,18H8Zm0-2H20V4H8V16ZM4,22q-0.82,0-1.41-0.59T2,20V6H4V20H18v2H4ZM8,4V16V4Z",
};

interface AppShellProps {
  children: ReactNode;
  currentView: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
  onSignOut: () => void;
  connectionStatus: BackendConnectionStatus;
  activeSessionName?: string;
}

export function AppShell({
  children,
  currentView,
  onNavigate,
  onSignOut,
  connectionStatus,
  activeSessionName,
}: AppShellProps) {
  const { t } = useLocale();
  const navigation: { id: WorkspaceView; label: string; description: string }[] = [
    { id: "scan", label: t("shell.nav.scan"), description: t("shell.nav.scanDescription") },
    { id: "sessions", label: t("shell.nav.sessions"), description: t("shell.nav.sessionsDescription") },
    { id: "catalog", label: t("shell.nav.catalog"), description: t("shell.nav.catalogDescription") },
  ];

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">{t("shell.skipToMain")}</a>
      <aside className="app-rail" aria-label={t("shell.applicationNavigation")}>
        <BrandLockup />
        <nav className="primary-nav" aria-label={t("shell.mainNavigation")}>
          {navigation.map((item) => (
            <button
              aria-current={currentView === item.id ? "page" : undefined}
              className={`primary-nav__item${currentView === item.id ? " is-active" : ""}`}
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
            >
              <svg className="nav-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d={navigationIconPaths[item.id]} />
              </svg>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="app-rail__footer">
          <button
            aria-label={t("shell.companyLogo.home")}
            className="app-rail__company-link"
            onClick={() => onNavigate("sessions")}
            type="button"
          >
            <CompanyLogo alt="" />
          </button>
          <div className="app-rail__footnote">
            <span className={`app-rail__indicator app-rail__indicator--${connectionStatus}`} aria-hidden="true" />
            <span role="status" aria-live="polite">{t(`shell.connection.${connectionStatus}`)}</span>
            <span className="app-rail__version">v{version}</span>
          </div>
        </div>
      </aside>
      <div className="app-main-column">
        <header className="topbar">
          <div className="topbar__session">
            <span className="topbar__label">{t("shell.activeSession.label")}</span>
            <span className="topbar__value">{activeSessionName ?? t("shell.activeSession.none")}</span>
          </div>
          <div className="topbar__actions">
            <LanguageSwitch className="topbar__locale-switch" />
            <ThemeToggle />
            <Button type="button" variant="quiet" className="sign-out-button" onClick={onSignOut}>{t("shell.signOut")}</Button>
          </div>
        </header>
        <div className="mobile-nav-wrap">
          <nav className="mobile-nav" aria-label={t("shell.mainNavigation")}>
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
