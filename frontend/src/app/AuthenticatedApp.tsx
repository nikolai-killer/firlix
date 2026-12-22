import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError, apiRequest, setCsrfToken } from "../api/client";
import type { InventorySession, ItemSummaryRecord, ScanRecord } from "../api/types";
import { Button } from "../components/Button";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { ThemeToggle } from "../components/ThemeToggle";
import { useLocale } from "../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../i18n/messageState";
import { AuthPage } from "../features/auth/AuthPage";
import { CatalogPage } from "../features/catalog/CatalogPage";
import { parseCatalogRoute } from "../features/catalog/catalogRoutes";
import { Scanner } from "../features/scanning/Scanner";
import { playFailureSound } from "../features/scanning/soundPlayer";
import type { SoundKey } from "../features/scanning/soundOptions";
import { NotFoundSoundSetting } from "../features/settings/NotFoundSoundSetting";
import { ItemSummary } from "../features/sessions/ItemSummary";
import { RecentScans } from "../features/sessions/RecentScans";
import { SessionChooser } from "../features/sessions/SessionChooser";
import { SessionReview } from "../features/sessions/SessionReview";
import { readSession, readSessionItems, readSessionScans } from "../features/sessions/sessionApi";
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
  const [records, setRecords] = useState<ScanRecord[]>([]);
  const [items, setItems] = useState<ItemSummaryRecord[]>([]);
  const [workspaceError, setWorkspaceError] = useState<LocalizedMessage | null>(null);
  const [soundKey, setSoundKey] = useState<SoundKey>("fail1");
  const soundKeyRef = useRef<SoundKey>(soundKey);
  soundKeyRef.current = soundKey;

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
        setWorkspaceError(reason instanceof ApiError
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

  useEffect(() => {
    if (!activeSession || authState !== "signed-in") {
      setRecords([]);
      setItems([]);
      return;
    }
    let active = true;
    setWorkspaceError(null);
    Promise.all([
      readSession(activeSession.id),
      readSessionScans(activeSession.id),
      readSessionItems(activeSession.id),
    ])
      .then(([details, scanResult, itemResult]) => {
        if (!active) return;
        setActiveSession(details);
        setRecords(scanResult);
        setItems(itemResult);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setWorkspaceError(reason instanceof ApiError
          ? serverMessage(reason.message, reason.locale, "sessions.review.loadError")
          : catalogMessage("sessions.review.loadError"));
      });
    return () => { active = false; };
  }, [activeSession?.id, authState]);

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

  const handleScanRecord = useCallback((record: ScanRecord, itemSummary?: ItemSummaryRecord) => {
    setRecords((current) => [record, ...current.filter((existing) => existing.id !== record.id)]);
    setActiveSession((current) => current ? {
      ...current,
      totalScans: current.totalScans + 1,
      matchedScans: current.matchedScans + (record.status === "matched" ? 1 : 0),
    } : current);
    if (itemSummary) {
      setItems((current) => [itemSummary, ...current.filter((item) => item.id !== itemSummary.id)]);
    } else if (record.status === "matched" && activeSession) {
      readSessionItems(activeSession.id).then(setItems).catch(() => undefined);
    }
  }, [activeSession]);

  async function signOut() {
    try {
      await apiRequest<void>("/auth/logout", { method: "POST" }, csrfToken);
    } finally {
      setCsrfToken(null);
      setToken("");
      setActiveSession(null);
      setRecords([]);
      setItems([]);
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
          {workspaceError && <p className="form-alert" role="alert">{displayMessage(locale, workspaceError)}</p>}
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
        session={activeSession}
        csrfToken={csrfToken}
        onBack={() => setShowReview(false)}
        onDeleted={() => {
          setActiveSession(null);
          setRecords([]);
          setItems([]);
          setWorkspaceError(null);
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
      <div className="scan-workspace">
        <header className="page-heading page-heading--with-action">
          <div>
            <h1>{activeSession.name}</h1>
          </div>
          <div className="page-heading__actions">
            <Button type="button" variant="secondary" onClick={() => handleReviewSession(activeSession)}>{t("shell.scan.reviewSession")}</Button>
          </div>
        </header>
        {workspaceError && <p className="form-alert" role="alert">{displayMessage(locale, workspaceError)}</p>}
        <div className="scan-layout">
          <div className="scan-layout__primary">
            <Scanner
              key={activeSession.id}
              sessionId={activeSession.id}
              csrfToken={csrfToken}
              onRecord={handleScanRecord}
              onUnsuccessfulScan={() => playFailureSound(soundKeyRef.current)}
              headerAccessory={(
                <NotFoundSoundSetting csrfToken={csrfToken} onSoundChange={(key) => {
                  soundKeyRef.current = key;
                  setSoundKey(key);
                }} />
              )}
            />
            <ItemSummary items={items} view="scan" />
          </div>
          <aside className="scan-layout__aside" aria-label={t("shell.scan.toolsLabel")}>
            <RecentScans records={records} showIntro={false} />
          </aside>
        </div>
      </div>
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
