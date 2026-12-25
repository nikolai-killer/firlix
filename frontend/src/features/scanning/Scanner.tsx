import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiError } from "../../api/client";
import { createRequestId } from "../../api/requestId";
import type { ItemSummaryRecord, ScanRecord, ScanResponse } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, type LocalizedMessage } from "../../i18n/messageState";
import { submitScan } from "./scanApi";
import { quantityScanMessage } from "./scanResultLabel";

interface ScannerProps {
  sessionId: string;
  csrfToken: string;
  onRecord: (record: ScanRecord, itemSummary?: ItemSummaryRecord) => void | Promise<void>;
  onUnsuccessfulScan?: () => void;
  headerAccessory?: ReactNode;
  paused?: boolean;
  lastUndoneScanId?: string;
  onBusyChange?: (busy: boolean) => void;
}

function recordFromResponse(result: ScanResponse, ean: string): ScanRecord {
  return { ...result.record, ean: result.record.ean || ean };
}

export function Scanner({
  sessionId, csrfToken, onRecord, onUnsuccessfulScan, headerAccessory, paused = false, lastUndoneScanId, onBusyChange,
}: ScannerProps) {
  const { locale, t } = useLocale();
  const [scannerInput, setScannerInput] = useState("");
  const [feedback, setFeedback] = useState<LocalizedMessage | null>(null);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [pending, setPending] = useState(0);
  const [scannerId] = useState(createRequestId);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const queueGenerationRef = useRef(0);
  const queuedScansRef = useRef(new Map<string, string>());
  const pendingRef = useRef(0);
  // Only item lookups submitted from this view can become (or clear) the target.
  const itemLookupsRef = useRef<{ id: string; matched: boolean }[]>([]);
  const onRecordRef = useRef(onRecord);
  const onUnsuccessfulScanRef = useRef(onUnsuccessfulScan);
  onRecordRef.current = onRecord;
  onUnsuccessfulScanRef.current = onUnsuccessfulScan;

  useEffect(() => {
    if (!lastUndoneScanId) return;
    itemLookupsRef.current = itemLookupsRef.current.filter(({ id }) => id !== lastUndoneScanId);
    setFeedback(null);
  }, [lastUndoneScanId]);

  function enqueueScan(rawValue: string) {
    const value = rawValue.trim();
    if (!value) return;
    const requestId = createRequestId();
    const generation = queueGenerationRef.current;
    const wasIdle = pendingRef.current === 0;
    queuedScansRef.current.set(requestId, value);
    pendingRef.current += 1;
    setPending(pendingRef.current);
    if (wasIdle) onBusyChange?.(true);
    setError(null);
    setFeedback(null);
    const processScan = async () => {
      try {
        if (generation !== queueGenerationRef.current) return;
        queuedScansRef.current.delete(requestId);
        const target = itemLookupsRef.current.at(-1);
        const result = await submitScan(sessionId, requestId, value, csrfToken, scannerId, target?.matched ? target.id : undefined);
        if (!result) {
          setFeedback(catalogMessage("scan.feedback.alreadyRemoved"));
          return;
        }
        const record = recordFromResponse(result, value);
        const quantityMessage = quantityScanMessage(record);
        if (!quantityMessage) itemLookupsRef.current.push({ id: record.id, matched: record.status === "matched" });
        await onRecordRef.current(record, result.itemSummary);
        setError(null);
        switch (record.status) {
          case "matched":
          case "quantity_set":
          case "quantity_added":
            setFeedback(catalogMessage("scan.feedback.matched"));
            break;
          default:
            onUnsuccessfulScanRef.current?.();
            setFeedback(quantityMessage ?? (record.status === "not_found"
              ? catalogMessage("scan.feedback.notFound", { ean: value })
              : catalogMessage("scan.feedback.ambiguous", { ean: value })));
        }
      } catch (reason) {
        itemLookupsRef.current = []; // A failed request may have changed the server-side target.
        onUnsuccessfulScanRef.current?.();
        const notSent = [...queuedScansRef.current.values()];
        queuedScansRef.current.clear();
        queueGenerationRef.current += 1;
        notSent.forEach(() => onUnsuccessfulScanRef.current?.());
        console.error("Barcode scan submission failed", {
          requestId,
          ean: value,
          reason,
          unsentEans: notSent,
        });
        setFeedback(null);
        let summary: LocalizedMessage;
        if (notSent.length > 0) {
          summary = catalogMessage("scan.error.laterScans");
        } else if (reason instanceof ApiError && reason.status === 503) {
          summary = catalogMessage("scan.error.unavailable", { ean: value });
        } else if (reason instanceof ApiError && reason.status === 0) {
          summary = catalogMessage("scan.error.unconfirmed");
        } else {
          summary = catalogMessage("scan.error.generic");
        }
        setError(summary);
      } finally {
        pendingRef.current = Math.max(0, pendingRef.current - 1);
        setPending(pendingRef.current);
        if (pendingRef.current === 0) onBusyChange?.(false);
        inputRef.current?.focus();
      }
    };
    queueRef.current = wasIdle ? processScan() : queueRef.current.then(processScan);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (paused) return;
    setScannerInput("");
    scannerInput.split(/\r\n?|\n/).forEach(enqueueScan);
    inputRef.current?.focus();
  }

  const feedbackKey = feedback?.kind === "catalog" ? feedback.key : undefined;
  const feedbackStyle = feedbackKey === "scan.feedback.notFound" ? " scan-feedback--not-found"
    : feedbackKey === "scan.feedback.quantityZero" || feedbackKey === "scan.feedback.quantityNoItem" ? " scan-feedback--rejected"
    : "";

  return (
    <section className="scanner-panel" aria-labelledby="scanner-title">
      <div className="scanner-panel__heading">
        <h2 id="scanner-title">{t("scan.title")}</h2>
        <div className="scanner-panel__tools">
          {headerAccessory}
        </div>
      </div>
      <form className="scanner-form" onSubmit={handleSubmit}>
        <FormField id="scan-ean" label={t("scan.title")} labelClassName="visually-hidden">
          <textarea
            autoComplete="off"
            autoFocus
            data-1p-ignore
            inputMode="numeric"
            name="ean"
            readOnly={paused}
            ref={inputRef}
            rows={1}
            spellCheck={false}
            value={scannerInput}
            wrap="off"
            onChange={(event) => setScannerInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }}
          />
        </FormField>
        <Button type="submit" className="scanner-form__submit" disabled={paused}>{t("scan.submit")}</Button>
      </form>
      {(error || pending > 0 || feedback) && (
        <div className="scanner-feedback-region">
          {error ? (
            <p className="form-alert" role="alert" aria-live="assertive">{displayMessage(locale, error)}</p>
          ) : pending > 0 ? (
            <p className="scan-feedback" role="status" aria-live="polite">{t("scan.pending")}</p>
          ) : feedback ? (
            <p className={`scan-feedback${feedbackStyle}`} role="status" aria-live="polite">{displayMessage(locale, feedback)}</p>
          ) : null}
        </div>
      )}
    </section>
  );
}
