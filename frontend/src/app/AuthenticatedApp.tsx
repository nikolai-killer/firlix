import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ApiError, apiRequest, setCsrfToken } from "../api/client";
import type { InventorySession } from "../api/types";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { ThemeToggle } from "../components/ThemeToggle";
import { useLocale } from "../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../i18n/messageState";
import { AuthPage } from "../features/auth/AuthPage";
import { CatalogPage } from "../features/catalog/CatalogPage";
import { parseCatalogRoute } from "../features/catalog/catalogRoutes";
import { ScanWorkspace } from "../features/scanning/ScanWorkspace";
import { SessionChooser } from "../features/sessions/SessionChooser";
import { SessionReview } from "../features/sessions/SessionReview";
import { AppShell, type BackendConnectionStatus, type WorkspaceView } from "./AppShell";

interface AuthSessionResponse {
  authenticated: boolean;
  csrfToken?: string;
}

type AuthState = "checking" | "signed-out" | "signed-in" | "failed";

function workspaceViewFromLocation(): WorkspaceView {
  const route = parseCatalogRoute(window.location.pathname);
  if (route?.kind === "invalid") window.history.replaceState(null, "", "/catalog");
  return route ? "catalog" : "sessions";
}

function AuthStatusFrame({ children }: { children: ReactNode }) {
  return (
    <main className="auth-page auth-page--status" id="main-content" tabIndex={-1}>
      <div className="auth-page__topbar">
        <LanguageSwitch className="auth-page__locale-switch" />
        <ThemeToggle />
      </div>
      {children}
    </main>
  );
}

export function AuthenticatedApp() {
  const { locale, t } = useLocale();
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [connectionStatus, setConnectionStatus] = useState<BackendConnectionStatus>("checking");
  const [csrfToken, setToken] = useState("");
  const [activeSession, setActiveSession] = useState<InventorySession | null>(null);
  const [currentView, setCurrentView] = useState<WorkspaceView>("sessions");
  const [showReview, setShowReview] = useState(false);
  const [authError, setAuthError] = useState<LocalizedMessage | null>(null);

  const acceptAuthenticatedState = useCallback((token: string) => {
    setCsrfToken(token);
    setToken(token);
    setConnectionStatus("connected");
    setAuthState("signed-in");
    setCurrentView(workspaceViewFromLocation());
    setShowReview(false);
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<AuthSessionResponse>("/auth/session")
      .then((result) => {
        if (!active) return;
        if (result.authenticated && result.csrfToken) {
          acceptAuthenticatedState(result.csrfToken);
        } else {
          setCsrfToken(null);
          setToken("");
          setConnectionStatus("disconnected");
          setAuthState("signed-out");
        }
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setConnectionStatus("disconnected");
        setAuthState("failed");
        setAuthError(reason instanceof ApiError
          ? serverMessage(reason.message, reason.locale, "auth.failure.message")
          : catalogMessage("auth.failure.message"));
      });
    return () => { active = false; };
  }, [acceptAuthenticatedState]);

  useEffect(() => {
    function syncWorkspaceViewWithLocation() {
      if (workspaceViewFromLocation() === "catalog") {
        setCurrentView("catalog");
        setShowReview(false);
      } else if (currentView === "catalog") {
        setCurrentView("sessions");
        setShowReview(false);
      }
    }
    window.addEventListener("popstate", syncWorkspaceViewWithLocation);
    return () => window.removeEventListener("popstate", syncWorkspaceViewWithLocation);
  }, [currentView]);

  useEffect(() => {
    if (authState !== "signed-in") return;
    let active = true;
    let timeout: number | undefined;

    const checkConnection = async () => {
      try {
        const result = await apiRequest<AuthSessionResponse>("/auth/session", {
          signal: AbortSignal.timeout(5_000),
        });
        if (active) setConnectionStatus(result.authenticated ? "connected" : "disconnected");
      } catch {
        if (active) setConnectionStatus("disconnected");
      } finally {
        if (active) timeout = window.setTimeout(checkConnection, 15_000);
      }
    };

    timeout = window.setTimeout(checkConnection, 15_000);
    return () => {
      active = false;
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
  }, [authState]);

  function handleNewLogin(token: string) {
    acceptAuthenticatedState(token);
  }

  function handleSessionSelected(session: InventorySession) {
    setActiveSession(session);
    setCurrentView("scan");
    setShowReview(false);
  }

  function handleReviewSession(session: InventorySession) {
    setActiveSession(session);
    setCurrentView("sessions");
    setShowReview(true);
  }

  function handleNavigate(view: WorkspaceView) {
    if (view === "catalog") {
      if (parseCatalogRoute(window.location.pathname)?.kind !== "overview") {
        window.history.pushState(null, "", "/catalog");
        // pushState does not notify an already mounted CatalogPage of the route change.
        if (currentView === "catalog") window.dispatchEvent(new PopStateEvent("popstate"));
      }
    } else if (parseCatalogRoute(window.location.pathname) !== null) {
      window.history.pushState(null, "", "/");
    }
    setCurrentView(view);
    if (view === "sessions") setShowReview(false);
    if (view === "scan" && !activeSession) setShowReview(false);
  }

  async function signOut() {
    try {
      await apiRequest<void>("/auth/logout", { method: "POST" }, csrfToken);
    } finally {
      setCsrfToken(null);
      setToken("");
      setActiveSession(null);
      setCurrentView("sessions");
      setShowReview(false);
      setAuthState("signed-out");
    }
  }

  if (authState === "checking") {
    return (
      <AuthStatusFrame>
        <p className="quiet-message" role="status">{t("auth.checking.status")}</p>
      </AuthStatusFrame>
    );
  }
  if (authState === "failed") {
    return (
      <AuthStatusFrame>
        <section className="auth-panel" aria-labelledby="auth-check-error-heading">
          <h1 id="auth-check-error-heading">{t("auth.failure.title")}</h1>
          {authError && <p className="form-alert" role="alert">{displayMessage(locale, authError)}</p>}
          <p>{t("auth.failure.message")}</p>
        </section>
      </AuthStatusFrame>
    );
  }
  if (authState === "signed-out") return <AuthPage onAuthenticated={handleNewLogin} />;

  let content;
  if (currentView === "catalog") {
    content = <CatalogPage csrfToken={csrfToken} />;
  } else if (currentView === "sessions" && showReview && activeSession) {
    content = (
      <SessionReview
        key={activeSession.id}
        session={activeSession}
        csrfToken={csrfToken}
        onContinue={() => handleSessionSelected(activeSession)}
        onDeleted={() => {
          setActiveSession(null);
          setShowReview(false);
        }}
      />
    );
  } else if (currentView === "sessions" || !activeSession) {
    content = (
      <SessionChooser
        csrfToken={csrfToken}
        onSelect={handleSessionSelected}
        onReview={handleReviewSession}
      />
    );
  } else {
    content = (
      <ScanWorkspace
        key={activeSession.id}
        session={activeSession}
        csrfToken={csrfToken}
        onReview={() => handleReviewSession(activeSession)}
      />
    );
  }

  return (
    <AppShell
      currentView={currentView}
      activeSessionName={activeSession?.name}
      connectionStatus={connectionStatus}
      onNavigate={handleNavigate}
      onSignOut={() => void signOut()}
    >
      {content}
    </AppShell>
  );
}
