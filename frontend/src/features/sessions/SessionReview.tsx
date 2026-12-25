import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../api/client";
import { itemSummaryKey, type InventorySession, type ItemSummaryRecord } from "../../api/types";
import { Button } from "../../components/Button";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { CountCorrectionDialog } from "./CountCorrectionDialog";
import { countedScanUnits, ItemSummary } from "./ItemSummary";
import { SessionMetrics } from "./SessionMetrics";
import { deleteSession, exportSession, readSession, readSessionItems, readSessionScans } from "./sessionApi";

interface SessionReviewProps {
  session: InventorySession;
  csrfToken: string;
  onContinue: () => void;
  onDeleted: () => void;
}

async function loadReview(sessionId: string) {
  const [sessionDetails, records, items] = await Promise.all([
    readSession(sessionId), readSessionScans(sessionId), readSessionItems(sessionId),
  ]);
  return { sessionDetails, records, items };
}

export function SessionReview({ session, csrfToken, onContinue, onDeleted }: SessionReviewProps) {
  const { locale, t, formatDate, formatNumber } = useLocale();
  const [{ sessionDetails, records, items }, setReview] = useState<Awaited<ReturnType<typeof loadReview>>>({
    sessionDetails: session, records: [], items: [],
  });
  const [correctionItem, setCorrectionItem] = useState<ItemSummaryRecord | null>(null);
  const [correctionStatus, setCorrectionStatus] = useState<LocalizedMessage | null>(null);
  const correctionTriggerRef = useRef<HTMLButtonElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<LocalizedMessage | null>(null);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [exportError, setExportError] = useState<LocalizedMessage | null>(null);
  const [exportStatus, setExportStatus] = useState<LocalizedMessage | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogWasOpen = useRef(false);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);

  const [reloadVersion, setReloadVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    loadReview(session.id)
      .then((review) => {
        if (active) setReview(review);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof ApiError
          ? serverMessage(reason.message, reason.locale, "sessions.review.loadError")
          : catalogMessage("sessions.review.loadError"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [session.id, reloadVersion]);

  useEffect(() => {
    if (!correctionItem && correctionTriggerRef.current) {
      const trigger = correctionTriggerRef.current;
      (trigger.isConnected ? trigger : headingRef.current)?.focus();
      correctionTriggerRef.current = null;
    }
  }, [correctionItem]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (deleteDialogOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
      }
      dialog.focus();
    } else if (dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      if (dialogWasOpen.current) deleteTriggerRef.current?.focus();
    }
    dialogWasOpen.current = deleteDialogOpen;
  }, [deleteDialogOpen]);

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    setExportStatus(null);
    try {
      const { blob, filename } = await exportSession(session.id);
      const fileUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = fileUrl;
      link.download = filename ?? "inventory-session.csv";
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
      setExportStatus(catalogMessage("sessions.review.exportStatus", { name: session.name }));
    } catch (reason) {
      setExportError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "sessions.review.exportError")
        : catalogMessage("sessions.review.exportError"));
    } finally {
      setExporting(false);
    }
  }

  async function handleDelete() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteSession(session.id, csrfToken);
      setDeleteDialogOpen(false);
      onDeleted();
    } catch (reason) {
      setDeleteError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "sessions.review.deleteError")
        : catalogMessage("sessions.review.deleteError"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="session-review">
      <header className="page-heading page-heading--with-action">
        <div>
          <h1 ref={headingRef} tabIndex={-1}>{sessionDetails.name}</h1>
          <p>{t("sessions.review.subtitle", { createdAt: formatDate(sessionDetails.createdAt, { dateStyle: "medium" }) })}</p>
        </div>
        <div className="page-heading__actions">
          <Button type="button" variant="secondary" onClick={onContinue}>{t("sessions.review.continue")}</Button>
          <Button type="button" onClick={() => void handleExport()} disabled={exporting}>
            {exporting ? t("sessions.review.preparing") : t("sessions.review.download")}
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={(event) => {
              deleteTriggerRef.current = event.currentTarget;
              setDeleteError(null);
              setDeleteDialogOpen(true);
            }}
          >
            {t("sessions.review.delete")}
          </Button>
        </div>
      </header>
      {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
      {exportError && <p className="form-alert" role="alert">{displayMessage(locale, exportError)}</p>}
      {exportStatus && <p className="inline-success" role="status" aria-live="polite">{displayMessage(locale, exportStatus)}</p>}
      {correctionStatus && <p className="inline-success" role="status">{displayMessage(locale, correctionStatus)}</p>}
      {loading ? (
        <p className="quiet-message" role="status">{t("sessions.review.loading")}</p>
      ) : (
        <>
          <div className="review-stats" aria-label={t("sessions.review.statsLabel")}>
            <div className="review-stat"><span>{t("sessions.review.stat.scanAttempts")}</span><strong>{formatNumber(sessionDetails.totalScans)}</strong></div>
            <div className="review-stat"><span>{t("sessions.review.stat.matchedScans")}</span><strong>{formatNumber(sessionDetails.matchedScans)}</strong></div>
            <div className="review-stat"><span>{t("sessions.review.stat.distinctItems")}</span><strong>{formatNumber(items.length)}</strong></div>
          </div>
          <ItemSummary items={items} onCorrectCount={error ? undefined : (item, trigger) => {
            correctionTriggerRef.current = trigger;
            setCorrectionStatus(null);
            setCorrectionItem(item);
          }} />
          {!error && (
            <SessionMetrics records={records} countedUnits={items.reduce((total, item) => total + countedScanUnits(item), 0)} />
          )}
        </>
      )}
      {correctionItem && (
        <CountCorrectionDialog
          item={correctionItem}
          available={countedScanUnits(items.find((item) => itemSummaryKey(item) === itemSummaryKey(correctionItem)))}
          sessionId={session.id}
          csrfToken={csrfToken}
          onRefresh={async () => setReview(await loadReview(session.id))}
          onClose={(result) => {
            setCorrectionItem(null);
            if (result === "removed") setCorrectionStatus(catalogMessage("sessions.correction.success", { name: correctionItem.description }));
            if (result === "reload") setReloadVersion((version) => version + 1);
          }}
        />
      )}
      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-modal="true"
        aria-labelledby="delete-session-title"
        aria-describedby="delete-session-description"
        tabIndex={-1}
        onCancel={(event) => {
          event.preventDefault();
          if (!deleting) setDeleteDialogOpen(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !deleting) setDeleteDialogOpen(false);
        }}
      >
        <div className="confirm-dialog__content">
          <h2 id="delete-session-title">{t("sessions.review.confirmDeleteTitle")}</h2>
          <p id="delete-session-description">
            {t("sessions.review.confirmDeleteDescription", { name: sessionDetails.name })}
          </p>
          {deleteError && <p className="form-alert" role="alert">{displayMessage(locale, deleteError)}</p>}
          <div className="confirm-dialog__actions">
            <Button type="button" variant="secondary" disabled={deleting} onClick={() => setDeleteDialogOpen(false)}>
              {t("sessions.review.cancelDelete")}
            </Button>
            <Button type="button" variant="danger" disabled={deleting} onClick={() => void handleDelete()}>
              {deleting ? t("sessions.review.deleting") : t("sessions.review.delete")}
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
