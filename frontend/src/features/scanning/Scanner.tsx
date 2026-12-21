import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiError } from "../../api/client";
import type { ItemSummaryRecord, ScanRecord, ScanResponse } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { submitScan } from "./scanApi";

interface ScannerProps {
  sessionId: string;
  csrfToken: string;
  onRecord: (record: ScanRecord, itemSummary?: ItemSummaryRecord) => void;
  onNotFound?: () => void;
  onScanError?: () => void;
  headerAccessory?: ReactNode;
}

function createRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function recordFromResponse(result: ScanResponse, ean: string): ScanRecord {
  return { ...result.record, ean: result.record.ean || ean };
}

export function Scanner({ sessionId, csrfToken, onRecord, onNotFound, onScanError, headerAccessory }: ScannerProps) {
  const { locale, t } = useLocale();
  const [ean, setEan] = useState("");
  const [feedback, setFeedback] = useState<LocalizedMessage | null>(null);
  const [error, setError] = useState<LocalizedMessage[]>([]);
  const [pending, setPending] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const queueGenerationRef = useRef(0);
  const queuedScansRef = useRef(new Map<string, string>());
  const pendingRef = useRef(0);
  const onRecordRef = useRef(onRecord);
  const onNotFoundRef = useRef(onNotFound);
  const onScanErrorRef = useRef(onScanError);
  onRecordRef.current = onRecord;
  onNotFoundRef.current = onNotFound;
  onScanErrorRef.current = onScanError;

  function enqueueScan(rawValue: string) {
    const value = rawValue.trim();
    if (!value) return;
    const requestId = createRequestId();
    const generation = queueGenerationRef.current;
    const wasIdle = pendingRef.current === 0;
    queuedScansRef.current.set(requestId, value);
    pendingRef.current += 1;
    setPending(pendingRef.current);
    setError([]);
    setFeedback(catalogMessage("scan.feedback.pending", { ean: value }));
    const processScan = async () => {
      try {
        if (generation !== queueGenerationRef.current) return;
        queuedScansRef.current.delete(requestId);
        const result = await submitScan(sessionId, requestId, value, csrfToken);
        const record = recordFromResponse(result, value);
        onRecordRef.current(record, result.itemSummary);
        if (record.status === "matched") {
          const description = result.itemSummary?.description ?? record.description ?? t("catalog.itemTable.column.item");
          setError([]);
          setFeedback(catalogMessage("scan.feedback.matched", { description }));
        } else if (record.status === "not_found") {
          setError([]);
          setFeedback(catalogMessage("scan.feedback.notFound", { ean: value }));
          onNotFoundRef.current?.();
        } else {
          setError([]);
          setFeedback(catalogMessage("scan.feedback.ambiguous", { ean: value }));
        }
      } catch (reason) {
        onScanErrorRef.current?.();
        const notSent = [...queuedScansRef.current.values()];
        queuedScansRef.current.clear();
        queueGenerationRef.current += 1;
        setFeedback(null);
        let messages: LocalizedMessage[];
        if (reason instanceof ApiError && reason.status === 503) {
          messages = [catalogMessage("scan.error.unavailable", { ean: value })];
        } else if (reason instanceof ApiError && reason.status === 0) {
          messages = [catalogMessage("scan.error.unconfirmed", { ean: value })];
        } else if (reason instanceof ApiError) {
          messages = [serverMessage(reason.message, reason.locale, "scan.error.generic", { ean: value })];
        } else {
          messages = [catalogMessage("scan.error.generic", { ean: value })];
        }
        if (notSent.length > 0) {
          messages.push(catalogMessage("scan.error.laterScans", { values: notSent.join(", ") }));
        }
        setError(messages);
      } finally {
        pendingRef.current = Math.max(0, pendingRef.current - 1);
        setPending(pendingRef.current);
        inputRef.current?.focus();
      }
    };
    queueRef.current = wasIdle ? processScan() : queueRef.current.then(processScan);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = ean;
    setEan("");
    enqueueScan(submitted);
    inputRef.current?.focus();
  }

  return (
    <section className="scanner-panel" aria-labelledby="scanner-title">
      <div className="scanner-panel__heading">
        <h2 id="scanner-title">{t("scan.title")}</h2>
        <div className="scanner-panel__tools">
          {headerAccessory}
          <span className="scanner-panel__ready" aria-hidden="true">{t("scan.ready")}</span>
        </div>
      </div>
      <form className="scanner-form" onSubmit={handleSubmit}>
        <FormField id="scan-ean" label={t("scan.label")}>
          <input
            autoComplete="off"
            autoFocus
            id="scan-ean"
            inputMode="numeric"
            name="ean"
            ref={inputRef}
            spellCheck={false}
            type="text"
            value={ean}
            onChange={(event) => setEan(event.target.value)}
          />
        </FormField>
        <Button type="submit" className="scanner-form__submit">{t("scan.submit")}</Button>
      </form>
      {pending > 0 && <p className="scanner-panel__pending" role="status" aria-live="polite">{t("scan.pending")}</p>}
      {feedback && <p className={`scan-feedback${feedback.kind === "catalog" && feedback.key === "scan.feedback.notFound" ? " scan-feedback--not-found" : ""}`} role="status" aria-live="polite">{displayMessage(locale, feedback)}</p>}
      {error.length > 0 && <p className="form-alert" role="alert" aria-live="assertive">{error.map((message) => displayMessage(locale, message)).join(" ")}</p>}
    </section>
  );
}
