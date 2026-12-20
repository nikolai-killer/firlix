import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest, setCsrfToken } from "../api/client";
import type { InventorySession, ItemSummaryRecord, Operator, ScanRecord } from "../api/types";
import { Button } from "../components/Button";
import { AuthPage } from "../features/auth/AuthPage";
import { CatalogPage } from "../features/catalog/CatalogPage";
import { Scanner } from "../features/scanning/Scanner";
import { playNotFoundSound } from "../features/scanning/soundPlayer";
import type { SoundKey } from "../features/scanning/soundOptions";
import { NotFoundSoundSetting } from "../features/settings/NotFoundSoundSetting";
import { ItemSummary } from "../features/sessions/ItemSummary";
import { RecentScans } from "../features/sessions/RecentScans";
import { SessionChooser } from "../features/sessions/SessionChooser";
import { SessionReview } from "../features/sessions/SessionReview";
import { readSession, readSessionItems, readSessionScans } from "../features/sessions/sessionApi";
import { AppShell, type WorkspaceView } from "./AppShell";

interface AuthSessionResponse {
  authenticated: boolean;
  csrfToken?: string;
  operator?: Operator;
}

type AuthState = "checking" | "signed-out" | "signed-in" | "failed";

export function AuthenticatedApp() {
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [csrfToken, setToken] = useState("");
  const [operatorName, setOperatorName] = useState("Operator");
  const [activeSession, setActiveSession] = useState<InventorySession | null>(null);
  const [currentView, setCurrentView] = useState<WorkspaceView>("sessions");
  const [showReview, setShowReview] = useState(false);
  const [records, setRecords] = useState<ScanRecord[]>([]);
  const [items, setItems] = useState<ItemSummaryRecord[]>([]);
  const [workspaceError, setWorkspaceError] = useState("");
  const [soundKey, setSoundKey] = useState<SoundKey>("fail1");
  const soundKeyRef = useRef<SoundKey>(soundKey);
  soundKeyRef.current = soundKey;

  const acceptAuthenticatedState = useCallback((token: string, operator?: Operator) => {
    setCsrfToken(token);
    setToken(token);
    if (operator?.displayName || operator?.username) setOperatorName(operator.displayName ?? operator.username ?? "Operator");
    setAuthState("signed-in");
    setCurrentView("sessions");
    setShowReview(false);
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<AuthSessionResponse>("/auth/session")
      .then((result) => {
        if (!active) return;
        if (result.authenticated && result.csrfToken) {
          acceptAuthenticatedState(result.csrfToken, result.operator);
        } else {
          setCsrfToken(null);
          setToken("");
          setAuthState("signed-out");
        }
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setAuthState("failed");
        setWorkspaceError(reason instanceof Error ? reason.message : "The sign-in session could not be checked.");
      });
    return () => { active = false; };
  }, [acceptAuthenticatedState]);

  useEffect(() => {
    if (!activeSession || authState !== "signed-in") {
      setRecords([]);
      setItems([]);
      return;
    }
    let active = true;
    setWorkspaceError("");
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
        if (active) setWorkspaceError(reason instanceof Error ? reason.message : "Session details could not be loaded.");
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
    return <main className="auth-page" id="main-content"><p className="quiet-message" role="status">Checking sign-in…</p></main>;
  }
  if (authState === "failed") {
    return (
      <main className="auth-page" id="main-content">
        <section className="auth-panel" aria-labelledby="auth-check-error-heading">
          <h1 id="auth-check-error-heading">Firlix is unavailable</h1>
          <p className="form-alert" role="alert">{workspaceError}</p>
          <p>Check the service and reload this page.</p>
        </section>
      </main>
    );
  }
  if (authState === "signed-out") return <AuthPage onAuthenticated={handleNewLogin} />;

  let content;
  if (currentView === "catalog") {
    content = <CatalogPage csrfToken={csrfToken} />;
  } else if (currentView === "sessions" && showReview && activeSession) {
    content = <SessionReview session={activeSession} csrfToken={csrfToken} onBack={() => setShowReview(false)} />;
  } else if (currentView === "sessions" || !activeSession) {
    content = <SessionChooser csrfToken={csrfToken} onSelect={handleSessionSelected} onReview={handleReviewSession} />;
  } else {
    content = (
      <div className="scan-workspace">
        <header className="page-heading page-heading--with-action">
          <div>
            <h1>Scan items</h1>
            <p>Each barcode is saved to <strong>{activeSession.name}</strong> in the order it is entered.</p>
          </div>
          <div className="page-heading__actions">
            <Button type="button" variant="secondary" onClick={() => handleReviewSession(activeSession)}>Review session</Button>
            <Button type="button" variant="quiet" onClick={() => handleNavigate("sessions")}>Change session</Button>
          </div>
        </header>
        {workspaceError && <p className="form-alert" role="alert">{workspaceError}</p>}
        <div className="scan-layout">
          <div className="scan-layout__primary">
            <Scanner key={activeSession.id} sessionId={activeSession.id} csrfToken={csrfToken} onRecord={handleScanRecord} onNotFound={() => playNotFoundSound(soundKeyRef.current)} />
            <ItemSummary items={items} order="recent" />
          </div>
          <aside className="scan-layout__aside" aria-label="Session tools">
            <div className="panel session-totals">
              <h2>Session totals</h2>
              <div className="session-totals__row"><span>Scan attempts</span><strong>{activeSession.totalScans}</strong></div>
              <div className="session-totals__row"><span>Matched scans</span><strong>{activeSession.matchedScans}</strong></div>
            </div>
            <RecentScans records={records} />
            <NotFoundSoundSetting csrfToken={csrfToken} onSoundChange={(key) => {
              soundKeyRef.current = key;
              setSoundKey(key);
            }} />
          </aside>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      currentView={currentView}
      operatorName={operatorName}
      activeSessionName={activeSession?.name}
      onNavigate={handleNavigate}
      onSignOut={() => void signOut()}
    >
      {content}
    </AppShell>
  );
}
