import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import type { InventorySession } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { importSession } from "./sessionApi";

interface SessionImportDialogProps {
  csrfToken: string;
  onClose: () => void;
  onImported: (session: InventorySession) => void;
}

export function SessionImportDialog({ csrfToken, onClose, onImported }: SessionImportDialogProps) {
  const { locale, t } = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<LocalizedMessage | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    fileRef.current?.focus();
    return () => {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  function dismiss() {
    if (!pending) onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setAttempted(true);
    setError(null);
    const trimmed = name.trim();
    if (!file || !trimmed) {
      (file ? nameRef : fileRef).current?.focus();
      return;
    }
    setPending(true);
    try {
      onImported(await importSession(file, trimmed, csrfToken));
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "sessions.import.error")
        : catalogMessage("sessions.import.error"));
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog session-import-dialog"
      aria-modal="true"
      aria-labelledby="session-import-title"
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}
    >
      <form className="confirm-dialog__content" noValidate onSubmit={(event) => void handleSubmit(event)}>
        <h2 id="session-import-title">{t("sessions.import.title")}</h2>
        <div className="session-import-dialog__fields">
          <FormField
            id="session-import-file"
            label={t("sessions.import.file")}
            hint={t("sessions.import.fileHint")}
            error={attempted && !file ? t("sessions.import.fileMissing") : undefined}
          >
            <input ref={fileRef} type="file" accept=".csv,text/csv" required disabled={pending}
              onChange={(event) => { setFile(event.currentTarget.files?.[0] ?? null); setError(null); }} />
          </FormField>
          <FormField
            id="session-import-name"
            label={t("sessions.chooser.name")}
            error={attempted && !name.trim() ? t("sessions.import.nameMissing") : undefined}
          >
            <input ref={nameRef} value={name} autoComplete="off" maxLength={200} required disabled={pending}
              onChange={(event) => { setName(event.currentTarget.value); setError(null); }} />
          </FormField>
        </div>
        {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
        <div className="confirm-dialog__actions">
          <Button type="button" variant="secondary" disabled={pending} onClick={dismiss}>{t("sessions.import.cancel")}</Button>
          <Button type="submit" disabled={pending}>{t(pending ? "sessions.import.pending" : "sessions.import.submit")}</Button>
        </div>
      </form>
    </dialog>
  );
}
