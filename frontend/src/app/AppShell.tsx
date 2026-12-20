import type { ReactNode } from "react";
import { Button } from "../components/Button";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { useLocale } from "../i18n/LocaleContext";

export type WorkspaceView = "scan" | "sessions" | "catalog";

interface AppShellProps {
  children: ReactNode;
  currentView: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
  onSignOut: () => void;
  operatorName: string;
  activeSessionName?: string;
}

export function AppShell({
  children,
  currentView,
  onNavigate,
  onSignOut,
  operatorName,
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
        <div className="brand-lockup" aria-label={t("shell.brand.lockup")}>
          <span className="brand-lockup__mark" aria-hidden="true">F</span>
          <span className="brand-lockup__text">
            <span className="brand-lockup__name">{t("shell.brand.name")}</span>
            <span className="brand-lockup__descriptor">{t("shell.brand.descriptor")}</span>
          </span>
        </div>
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
        <div className="app-rail__footnote">
          <span className="app-rail__indicator" aria-hidden="true" />
          <span>{t("shell.oneOperatorWorkspace")}</span>
        </div>
      </aside>
      <div className="app-main-column">
        <header className="topbar">
          <div className="topbar__session">
            <span className="topbar__label">{t("shell.activeSession.label")}</span>
            <span className="topbar__value">{activeSessionName ?? t("shell.activeSession.none")}</span>
          </div>
          <div className="topbar__operator">
            <span className="operator-name">{operatorName || t("shell.operator.fallback")}</span>
            <LanguageSwitch className="topbar__locale-switch" />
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
