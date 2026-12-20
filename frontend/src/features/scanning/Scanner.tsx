import { useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import type { ItemSummaryRecord, ScanRecord, ScanResponse } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { submitScan } from "./scanApi";

interface ScannerProps {
  sessionId: string;
  csrfToken: string;
  onRecord: (record: ScanRecord, itemSummary?: ItemSummaryRecord) => void;
  onNotFound?: () => void;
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

export function Scanner({ sessionId, csrfToken, onRecord, onNotFound }: ScannerProps) {
  const [ean, setEan] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const queueGenerationRef = useRef(0);
  const queuedScansRef = useRef(new Map<string, string>());
  const pendingRef = useRef(0);
  const onRecordRef = useRef(onRecord);
  const onNotFoundRef = useRef(onNotFound);
  onRecordRef.current = onRecord;
  onNotFoundRef.current = onNotFound;

  function enqueueScan(rawValue: string) {
    const value = rawValue.trim();
    if (!value) return;
    const requestId = createRequestId();
    const generation = queueGenerationRef.current;
    const wasIdle = pendingRef.current === 0;
    queuedScansRef.current.set(requestId, value);
    pendingRef.current += 1;
    setPending(pendingRef.current);
    setError("");
    setFeedback(`Waiting to save EAN ${value}.`);
    const processScan = async () => {
      try {
        if (generation !== queueGenerationRef.current) return;
        queuedScansRef.current.delete(requestId);
        const result = await submitScan(sessionId, requestId, value, csrfToken);
        const record = recordFromResponse(result, value);
        onRecordRef.current(record, result.itemSummary);
        if (record.status === "matched") {
          const description = result.itemSummary?.description ?? record.description ?? "Item";
          setError("");
          setFeedback(`${description} scanned. The item summary is updated.`);
        } else if (record.status === "not_found") {
          setError("");
          setFeedback(`EAN ${value} was not found in the catalog.`);
          onNotFoundRef.current?.();
        } else {
          setError("");
          setFeedback(`EAN ${value} has an ambiguous match: more than one supplier matches this code. Review the catalog; no item was counted.`);
        }
      } catch (reason) {
        const notSent = [...queuedScansRef.current.values()];
        queuedScansRef.current.clear();
        queueGenerationRef.current += 1;
        setFeedback("");
        let message: string;
        if (reason instanceof ApiError && reason.status === 503) {
          message = `The scan for EAN ${value} was not saved. Rescan it when service returns.`;
        } else if (reason instanceof ApiError && reason.status === 0) {
          message = `The scan for EAN ${value} could not be confirmed. Check the service before you rescan.`;
        } else {
          message = reason instanceof Error ? reason.message : `The scan for EAN ${value} could not be saved.`;
        }
        if (notSent.length > 0) {
          message += ` Later scans were not sent (${notSent.join(", ")}). Rescan them manually after service returns.`;
        }
        setError(message);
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
        <div>
          <h2 id="scanner-title">Scan a barcode</h2>
          <p>Scan a code and press Enter. Leading zeroes are kept.</p>
        </div>
        <span className="scanner-panel__ready" aria-hidden="true">Ready</span>
      </div>
      <form className="scanner-form" onSubmit={handleSubmit}>
        <FormField id="scan-ean" label="Scan barcode (EAN)" hint="The scanner sends the code as text; press Enter to save one scan.">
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
        <Button type="submit" className="scanner-form__submit">Scan EAN</Button>
      </form>
      {pending > 0 && <p className="scanner-panel__pending" role="status" aria-live="polite">Saving scans in Enter order…</p>}
      {feedback && <p className="scan-feedback" role="status" aria-live="polite">{feedback}</p>}
      {error && <p className="form-alert" role="alert" aria-live="assertive">{error}</p>}
    </section>
  );
}
