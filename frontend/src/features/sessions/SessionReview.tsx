import { useEffect, useState } from "react";
import { ApiError } from "../../api/client";
import type { InventorySession, ItemSummaryRecord, ScanRecord } from "../../api/types";
import { Button } from "../../components/Button";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { ItemSummary } from "./ItemSummary";
import { RecentScans } from "./RecentScans";
import { exportSession, readSession, readSessionItems, readSessionScans } from "./sessionApi";

interface SessionReviewProps {
  session: InventorySession;
  csrfToken: string;
  onBack: () => void;
}

function safeFilename(name: string): string {
  const base = name.normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  return `${base || "inventory-session"}.csv`;
}

export function SessionReview({ session, onBack }: SessionReviewProps) {
  const { locale, t, formatDate, formatNumber } = useLocale();
  const [sessionDetails, setSessionDetails] = useState(session);
  const [records, setRecords] = useState<ScanRecord[]>([]);
  const [items, setItems] = useState<ItemSummaryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [exportError, setExportError] = useState<LocalizedMessage | null>(null);
  const [exportStatus, setExportStatus] = useState<LocalizedMessage | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      readSession(session.id),
      readSessionScans(session.id),
      readSessionItems(session.id),
    ])
      .then(([details, scanResult, itemResult]) => {
        if (!active) return;
        setSessionDetails(details);
        setRecords(scanResult);
        setItems(itemResult);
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
  }, [session.id]);

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    setExportStatus(null);
    try {
      const file = await exportSession(session.id);
      const fileUrl = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = fileUrl;
      link.download = safeFilename(session.name);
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

  return (
    <div className="session-review">
      <header className="page-heading page-heading--with-action">
        <div>
          <h1>{sessionDetails.name}</h1>
          <p>{t("sessions.review.subtitle", { createdAt: formatDate(sessionDetails.createdAt, { dateStyle: "medium" }) })}</p>
        </div>
        <div className="page-heading__actions">
          <Button type="button" variant="secondary" onClick={onBack}>{t("sessions.review.back")}</Button>
          <Button type="button" onClick={() => void handleExport()} disabled={exporting}>
            {exporting ? t("sessions.review.preparing") : t("sessions.review.download")}
          </Button>
        </div>
      </header>
      {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
      {exportError && <p className="form-alert" role="alert">{displayMessage(locale, exportError)}</p>}
      {exportStatus && <p className="inline-success" role="status" aria-live="polite">{displayMessage(locale, exportStatus)}</p>}
      {loading ? (
        <p className="quiet-message" role="status">{t("sessions.review.loading")}</p>
      ) : (
        <>
          <div className="review-stats" aria-label={t("sessions.review.statsLabel")}>
            <div className="review-stat"><span>{t("sessions.review.stat.scanAttempts")}</span><strong>{formatNumber(sessionDetails.totalScans)}</strong></div>
            <div className="review-stat"><span>{t("sessions.review.stat.matchedScans")}</span><strong>{formatNumber(sessionDetails.matchedScans)}</strong></div>
            <div className="review-stat"><span>{t("sessions.review.stat.distinctItems")}</span><strong>{formatNumber(items.length)}</strong></div>
          </div>
          <ItemSummary items={items} />
          <RecentScans records={records} />
        </>
      )}
    </div>
  );
}
