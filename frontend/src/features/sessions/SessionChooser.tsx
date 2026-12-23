import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import type { InventorySession } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { SessionImportDialog } from "./SessionImportDialog";
import { createSession, listSessions } from "./sessionApi";

interface SessionChooserProps {
  csrfToken: string;
  onSelect: (session: InventorySession) => void;
  onReview?: (session: InventorySession) => void;
}

export function SessionChooser({ csrfToken, onSelect, onReview }: SessionChooserProps) {
  const { locale, t, formatDate, formatNumber } = useLocale();
  const [name, setName] = useState("");
  const [sessions, setSessions] = useState<InventorySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [error, setError] = useState<LocalizedMessage | null>(null);

  useEffect(() => {
    let active = true;
    listSessions()
      .then((result) => {
        if (active) setSessions(result);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof ApiError
          ? serverMessage(reason.message, reason.locale, "sessions.chooser.loadError")
          : catalogMessage("sessions.chooser.loadError"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(catalogMessage("sessions.chooser.createError"));
      return;
    }
    if (creating) return;
    setError(null);
    setCreating(true);
    try {
      const created = await createSession(trimmedName, csrfToken);
      setSessions((current) => [created, ...current]);
      onSelect(created);
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "sessions.chooser.createFailed")
        : catalogMessage("sessions.chooser.createFailed"));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="session-chooser">
      <header className="page-heading">
        <div>
          <h1>{t("sessions.chooser.title")}</h1>
          <p>{t("sessions.chooser.intro")}</p>
        </div>
      </header>
      {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
      <div className="session-chooser__layout">
        <div className="session-chooser__actions">
          <section className="panel session-create" aria-labelledby="new-session-heading">
            <div className="panel-heading">
              <div>
                <h2 id="new-session-heading">{t("sessions.chooser.createTitle")}</h2>
                <p>{t("sessions.chooser.createIntro")}</p>
              </div>
            </div>
            <form className="stack-form" onSubmit={handleCreate}>
              <FormField id="session-name" label={t("sessions.chooser.name")}>
                <input
                  id="session-name"
                  name="sessionName"
                  autoComplete="off"
                  maxLength={120}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </FormField>
              <Button type="submit" disabled={creating}>{creating ? t("sessions.chooser.creating") : t("sessions.chooser.create")}</Button>
            </form>
          </section>
          <section className="panel session-import" aria-labelledby="session-import-heading">
            <h2 id="session-import-heading">{t("sessions.import.title")}</h2>
            <Button type="button" variant="secondary" aria-haspopup="dialog" onClick={() => setImportOpen(true)}>
              {t("sessions.import.open")}
            </Button>
          </section>
        </div>
        <section className="panel session-list" aria-labelledby="saved-session-heading">
          <div className="panel-heading">
            <h2 id="saved-session-heading">{t("sessions.chooser.savedTitle")}</h2>
          </div>
          {loading && <p className="quiet-message" role="status">{t("sessions.chooser.loading")}</p>}
          {!loading && sessions.length === 0 && (
            <p className="empty-state">{t("sessions.chooser.empty")}</p>
          )}
          {!loading && sessions.length > 0 && (
            <ul className="session-list__items">
              {sessions.map((session) => (
                <li className="session-row" key={session.id}>
                  <button
                    type="button"
                    className="session-row__resume"
                    aria-label={t("sessions.chooser.continue", { name: session.name })}
                    aria-describedby={`session-meta-${session.id}`}
                    onClick={() => onSelect(session)}
                  >
                    <span className="session-row__name">{session.name}</span>
                    <span className="session-row__meta" id={`session-meta-${session.id}`}>
                      {formatDate(session.createdAt, { dateStyle: "medium" })} · {t(
                        session.matchedScans === 1 ? "sessions.chooser.itemCount.one" : "sessions.chooser.itemCount.other",
                        { count: formatNumber(session.matchedScans) },
                      )}
                    </span>
                  </button>
                  {onReview && (
                    <Button type="button" variant="quiet" className="session-row__review" onClick={() => onReview(session)}>
                      {t("sessions.chooser.review")}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {importOpen && (
        <SessionImportDialog
          csrfToken={csrfToken}
          onClose={() => setImportOpen(false)}
          onImported={(session) => {
            setImportOpen(false);
            (onReview ?? onSelect)(session);
          }}
        />
      )}
    </div>
  );
}
