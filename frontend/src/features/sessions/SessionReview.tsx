import { useEffect, useState } from "react";
import { ApiError } from "../../api/client";
import type { InventorySession, ItemSummaryRecord, ScanRecord } from "../../api/types";
import { Button } from "../../components/Button";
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
  const [sessionDetails, setSessionDetails] = useState(session);
  const [records, setRecords] = useState<ScanRecord[]>([]);
  const [items, setItems] = useState<ItemSummaryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [exportError, setExportError] = useState("");
  const [exportStatus, setExportStatus] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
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
        if (active) setError(reason instanceof ApiError ? reason.message : "Session history could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [session.id]);

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    setExportError("");
    setExportStatus("");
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
      setExportStatus(`CSV for ${session.name} is ready to download.`);
    } catch (reason) {
      setExportError(reason instanceof Error ? reason.message : "The session export could not be downloaded.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="session-review">
      <header className="page-heading page-heading--with-action">
        <div>
          <h1>{sessionDetails.name}</h1>
          <p>Saved session review · created {new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(sessionDetails.createdAt))}</p>
        </div>
        <div className="page-heading__actions">
          <Button type="button" variant="secondary" onClick={onBack}>Back to sessions</Button>
          <Button type="button" onClick={() => void handleExport()} disabled={exporting}>
            {exporting ? "Preparing CSV…" : "Download CSV"}
          </Button>
        </div>
      </header>
      {error && <p className="form-alert" role="alert">{error}</p>}
      {exportError && <p className="form-alert" role="alert">{exportError}</p>}
      {exportStatus && <p className="inline-success" role="status" aria-live="polite">{exportStatus}</p>}
      {loading ? (
        <p className="quiet-message" role="status">Loading saved session…</p>
      ) : (
        <>
          <div className="review-stats" aria-label="Session totals">
            <div className="review-stat"><span>Scan attempts</span><strong>{sessionDetails.totalScans}</strong></div>
            <div className="review-stat"><span>Matched scans</span><strong>{sessionDetails.matchedScans}</strong></div>
            <div className="review-stat"><span>Distinct items</span><strong>{items.length}</strong></div>
          </div>
          <ItemSummary items={items} />
          <RecentScans records={records} />
        </>
      )}
    </div>
  );
}
