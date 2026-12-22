import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import { createRequestId } from "../../api/requestId";
import type { ItemSummaryRecord } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { correctItemCount } from "./sessionApi";

interface CountCorrectionDialogProps {
  item: ItemSummaryRecord;
  available: number;
  sessionId: string;
  csrfToken: string;
  onRefresh: () => Promise<void>;
  onClose: (result?: "removed" | "reload") => void;
}

type Outcome = "removed" | "stale";
type CorrectionAttempt = { type: "retry"; quantity: number; requestId: string };
type Phase =
  | { type: "edit"; stale?: boolean }
  | CorrectionAttempt
  | { type: "refresh"; outcome: Outcome };

export function CountCorrectionDialog({ item, available, sessionId, csrfToken, onRefresh, onClose }: CountCorrectionDialogProps) {
  const { locale, t, formatNumber } = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const [quantity, setQuantity] = useState("1");
  const [invalid, setInvalid] = useState(false);
  const [pending, setPending] = useState(false);
  const [phase, setPhase] = useState<Phase>({ type: "edit" });
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const availableText = formatNumber(available);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    return () => {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    };
  }, []);

  useEffect(() => {
    if (!pending && phase.type === "edit" && available > 0) fieldRef.current?.focus();
  }, [pending, phase, available]);

  function dismiss() {
    if (!pending) onClose(phase.type === "edit" ? undefined : "reload");
  }

  async function refresh(outcome: Outcome) {
    setPhase({ type: "refresh", outcome });
    try {
      await onRefresh();
      if (outcome === "removed") onClose("removed");
      else setPhase({ type: "edit", stale: true });
    } catch {
      setError(catalogMessage("sessions.correction.refreshError"));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (phase.type === "edit" && available === 0)) return;
    const amount = Number(quantity);
    if (phase.type === "edit" && (!Number.isSafeInteger(amount) || amount < 1 || amount > available)) {
      setInvalid(true);
      fieldRef.current?.focus();
      return;
    }

    setError(null);
    setPending(true);
    try {
      if (phase.type === "refresh") {
        await refresh(phase.outcome);
        return;
      }

      const attempt: CorrectionAttempt = phase.type === "retry"
        ? phase
        : { type: "retry", quantity: amount, requestId: createRequestId() };
      setPhase(attempt);
      try {
        await correctItemCount(sessionId, item.id, attempt.quantity, attempt.requestId, csrfToken);
      } catch (reason) {
        if (reason instanceof ApiError && reason.code === "count_correction_stale") {
          await refresh("stale");
        } else {
          setError(reason instanceof ApiError
            ? serverMessage(reason.message, reason.locale, "sessions.correction.error")
            : catalogMessage("sessions.correction.error"));
        }
        return;
      }
      await refresh("removed");
    } finally {
      setPending(false);
    }
  }

  const stale = phase.type === "edit" && phase.stale;
  const action = phase.type === "refresh"
    ? (pending ? t("sessions.correction.refreshing") : t("sessions.correction.refresh"))
    : (pending ? t("sessions.correction.pending") : phase.type === "retry" ? t("sessions.correction.retry") : t("sessions.correction.submit"));

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog count-correction-dialog"
      aria-modal="true"
      aria-labelledby="count-correction-title"
      aria-describedby="count-correction-item count-correction-permanent"
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}
    >
      <form className="confirm-dialog__content" noValidate onSubmit={(event) => void handleSubmit(event)}>
        <h2 id="count-correction-title">{t("sessions.correction.title")}</h2>
        <p id="count-correction-item" className="count-correction-dialog__item"><strong>{item.description}</strong><br />{item.articleNumber} · {item.companyName}</p>
        <FormField
          id="count-correction-quantity"
          label={t("sessions.correction.quantity")}
          hint={t("sessions.correction.available", { count: availableText })}
          error={invalid && available > 0 ? t("sessions.correction.invalid", { count: availableText }) : undefined}
        >
          <input
            ref={fieldRef}
            className="number-text"
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={available}
            step={1}
            value={quantity}
            disabled={pending || phase.type !== "edit" || available === 0}
            onChange={(event) => { setQuantity(event.currentTarget.value); setInvalid(false); }}
          />
        </FormField>
        <p id="count-correction-permanent">{t("sessions.correction.permanent")}</p>
        {stale && <p className="form-alert" role="alert">{t(available > 0 ? "sessions.correction.stale" : "sessions.correction.empty")}</p>}
        {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
        <div className="confirm-dialog__actions">
          <Button type="button" variant="secondary" disabled={pending} onClick={dismiss}>
            {phase.type === "edit" ? t("sessions.correction.cancel") : t("sessions.correction.close")}
          </Button>
          <Button type="submit" variant={phase.type === "refresh" ? "secondary" : "danger"} disabled={pending || (phase.type === "edit" && available === 0)}>
            {action}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
