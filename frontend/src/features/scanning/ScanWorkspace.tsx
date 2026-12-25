import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../api/client";
import type { InventorySession, ItemSummaryRecord, ScanRecord } from "../../api/types";
import { itemSummaryKey } from "../../api/types";
import { Button } from "../../components/Button";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { ItemSummary } from "../sessions/ItemSummary";
import { RecentScans } from "../sessions/RecentScans";
import { readSessionItems, readSessionScans } from "../sessions/sessionApi";
import { NotFoundSoundSetting } from "../settings/NotFoundSoundSetting";
import { Scanner } from "./Scanner";
import { undoScan } from "./scanApi";
import { scanResultLabel } from "./scanResultLabel";
import type { SoundKey } from "./soundOptions";
import { playFailureSound } from "./soundPlayer";

interface ScanWorkspaceProps {
  session: InventorySession;
  csrfToken: string;
  onReview: () => void;
}

function readActivity(sessionId: string) {
  return Promise.all([readSessionScans(sessionId), readSessionItems(sessionId)]);
}

export function ScanWorkspace({ session, csrfToken, onReview }: ScanWorkspaceProps) {
  const { locale, t, formatNumber } = useLocale();
  const [records, setRecords] = useState<ScanRecord[]>([]);
  const [items, setItems] = useState<ItemSummaryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [undoTarget, setUndoTarget] = useState<ScanRecord | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [lastUndoneScanId, setLastUndoneScanId] = useState<string>();
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [undoError, setUndoError] = useState<LocalizedMessage | null>(null);
  const [showUndoSuccess, setShowUndoSuccess] = useState(false);
  const soundKey = useRef<SoundKey>("fail1");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const undoButtonRef = useRef<HTMLButtonElement>(null);
  const summaryButtonRef = useRef<HTMLButtonElement>(null);
  const dialogOpen = undoTarget !== null;

  useEffect(() => {
    let active = true;
    readActivity(session.id)
      .then(([scanResult, itemResult]) => {
        if (!active) return;
        setRecords(scanResult);
        setItems(itemResult);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof ApiError
          ? serverMessage(reason.message, reason.locale, "sessions.review.loadError")
          : catalogMessage("sessions.review.loadError"));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session.id]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dialogOpen && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      dialog.focus();
    } else if (!dialogOpen && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      const nextFocus = undoButtonRef.current?.disabled ? summaryButtonRef.current : undoButtonRef.current;
      nextFocus?.focus();
    }
  }, [dialogOpen]);

  async function handleScanRecord(record: ScanRecord, itemSummary?: ItemSummaryRecord) {
    setRecords((current) => [record, ...current.filter((existing) => existing.id !== record.id)]);
    if (itemSummary) {
      setItems((current) => [itemSummary, ...current.filter((item) => itemSummaryKey(item) !== itemSummaryKey(itemSummary))]);
    } else if (record.status === "matched") {
      await readSessionItems(session.id).then(setItems).catch(() => undefined);
    }
  }

  async function confirmUndo() {
    if (!undoTarget || undoing) return;
    setUndoing(true);
    setUndoError(null);
    let stale = false;
    try {
      await undoScan(session.id, undoTarget.id, csrfToken);
      setRecords((current) => current.filter((record) => record.id !== undoTarget.id));
      setLastUndoneScanId(undoTarget.id);
    } catch (reason) {
      if (!(reason instanceof ApiError) || reason.code !== "scan_undo_stale") {
        setUndoError(reason instanceof ApiError
          ? serverMessage(reason.message, reason.locale, "scan.undo.error")
          : catalogMessage("scan.undo.error"));
        setUndoing(false);
        return;
      }
      stale = true;
    }

    // Reload the server's ordering and item totals after either an undo or a conflicting change.
    try {
      const [scanResult, itemResult] = await readActivity(session.id);
      setRecords(scanResult);
      setItems(itemResult);
      if (stale) setError(catalogMessage(scanResult.length ? "scan.undo.stale" : "scan.undo.staleEmpty"));
    } catch {
      setError(catalogMessage("scan.undo.refreshError"));
    } finally {
      setShowUndoSuccess(!stale);
      setUndoing(false);
      setUndoTarget(null);
    }
  }

  const latest = records[0];

  return (
    <div className="scan-workspace">
      <header className="page-heading page-heading--with-action">
        <div><h1>{session.name}</h1></div>
        <div className="page-heading__actions">
          <Button
            type="button"
            variant="quiet"
            ref={undoButtonRef}
            aria-haspopup="dialog"
            disabled={!latest || scanning}
            onClick={() => {
              setError(null);
              setUndoError(null);
              setShowUndoSuccess(false);
              setUndoTarget(latest);
            }}
          >{t("scan.undo.action")}</Button>
          <Button type="button" variant="secondary" ref={summaryButtonRef} onClick={onReview}>{t("shell.scan.reviewSession")}</Button>
        </div>
      </header>
      {loading && <p className="quiet-message" role="status">{t("sessions.review.loading")}</p>}
      {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
      {showUndoSuccess && <p className="inline-success" role="status">{t("scan.undo.success")}</p>}
      <div className="scan-layout">
        <div className="scan-layout__primary">
          <Scanner
            sessionId={session.id}
            csrfToken={csrfToken}
            onRecord={handleScanRecord}
            paused={loading || dialogOpen}
            lastUndoneScanId={lastUndoneScanId}
            onBusyChange={(busy) => {
              setScanning(busy);
              if (busy) setShowUndoSuccess(false);
            }}
            onUnsuccessfulScan={() => playFailureSound(soundKey.current)}
            headerAccessory={<NotFoundSoundSetting csrfToken={csrfToken} onSoundChange={(key) => { soundKey.current = key; }} />}
          />
          <ItemSummary items={items} view="scan" />
        </div>
        <aside className="scan-layout__aside" aria-label={t("shell.scan.toolsLabel")}>
          <RecentScans records={records} showIntro={false} />
        </aside>
      </div>
      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-modal="true"
        aria-labelledby="undo-scan-title"
        aria-describedby="undo-scan-target"
        tabIndex={-1}
        onCancel={(event) => {
          event.preventDefault();
          if (!undoing) setUndoTarget(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !undoing) setUndoTarget(null);
        }}
      >
        <div className="confirm-dialog__content">
          <h2 id="undo-scan-title">{t("scan.undo.title")}</h2>
          {undoTarget && (
            <p id="undo-scan-target" className="scan-undo__target">
              {undoTarget.quantityContribution !== undefined ? (
                <>
                  {undoTarget.description ?? t("sessions.recentScans.catalogItem")} ·{" "}
                  <span className="number-text">+{formatNumber(undoTarget.quantityContribution)}</span>
                </>
              ) : (
                <>
                  {scanResultLabel(undoTarget, locale)}<br />
                  <span className="number-text">{undoTarget.ean}</span>
                </>
              )}
            </p>
          )}
          {undoError && <p className="form-alert" role="alert">{displayMessage(locale, undoError)}</p>}
          <div className="confirm-dialog__actions">
            <Button type="button" variant="secondary" disabled={undoing} onClick={() => setUndoTarget(null)}>
              {t("scan.undo.cancel")}
            </Button>
            <Button type="button" variant="danger" disabled={undoing} onClick={() => void confirmUndo()}>
              {undoing ? t("scan.undo.pending") : t("scan.undo.action")}
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
