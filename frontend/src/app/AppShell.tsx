import type { ReactNode } from "react";
import { Button } from "../components/Button";
import { BrandLockup } from "../components/BrandLockup";
import { CompanyLogo } from "../components/CompanyLogo";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { ThemeToggle } from "../components/ThemeToggle";
import { useLocale } from "../i18n/LocaleContext";

export type WorkspaceView = "scan" | "sessions" | "catalog";
export type BackendConnectionStatus = "checking" | "connected" | "disconnected";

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
              <span className={`nav-mark nav-mark--${item.id}`} aria-hidden="true" />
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
