import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import type { InventorySession } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { createSession, deleteSession, listSessions } from "./sessionApi";

interface SessionChooserProps {
  csrfToken: string;
  onSelect: (session: InventorySession) => void;
  onReview?: (session: InventorySession) => void;
  onSessionRemoved?: (sessionId: string) => void;
}

export function SessionChooser({ csrfToken, onSelect, onReview, onSessionRemoved }: SessionChooserProps) {
  const { locale, t, formatDate, formatNumber } = useLocale();
  const [name, setName] = useState("");
  const [sessions, setSessions] = useState<InventorySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [removingSessionId, setRemovingSessionId] = useState<string | null>(null);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [status, setStatus] = useState<LocalizedMessage | null>(null);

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

  async function handleRemoveSession(session: InventorySession) {
    if (removingSessionId !== null) return;
    if (!window.confirm(t("sessions.chooser.confirmRemove", { name: session.name }))) return;

    setError(null);
    setStatus(null);
    setRemovingSessionId(session.id);
    try {
      await deleteSession(session.id, csrfToken);
      setSessions((current) => current.filter((item) => item.id !== session.id));
      setStatus(catalogMessage("sessions.chooser.removeStatus"));
      onSessionRemoved?.(session.id);
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "sessions.chooser.removeError")
        : catalogMessage("sessions.chooser.removeError"));
    } finally {
      setRemovingSessionId(null);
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
      {status && <p className="inline-success" role="status" aria-live="polite">{displayMessage(locale, status)}</p>}
      <div className="session-chooser__layout">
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
        <section className="panel session-list" aria-labelledby="saved-session-heading">
          <div className="panel-heading">
            <div>
              <h2 id="saved-session-heading">{t("sessions.chooser.savedTitle")}</h2>
              <p>{t("sessions.chooser.savedIntro")}</p>
            </div>
          </div>
          {loading && <p className="quiet-message" role="status">{t("sessions.chooser.loading")}</p>}
          {!loading && sessions.length === 0 && (
            <p className="empty-state">{t("sessions.chooser.empty")}</p>
          )}
          {!loading && sessions.length > 0 && (
            <ul className="session-list__items">
              {sessions.map((session) => (
                <li className="session-row" key={session.id}>
                  <div className="session-row__details">
                    <h3>{session.name}</h3>
                    <p>{formatDate(session.createdAt, { dateStyle: "medium" })}</p>
                    <p className="session-row__counts">{t(session.totalScans === 1 ? "sessions.chooser.counts.one" : "sessions.chooser.counts.other", { total: formatNumber(session.totalScans), matched: formatNumber(session.matchedScans) })}</p>
                  </div>
                  <div className="session-row__actions">
                    <Button type="button" variant="secondary" disabled={removingSessionId !== null} onClick={() => onSelect(session)}>
                      {t("sessions.chooser.continue", { name: session.name })}
                    </Button>
                    {onReview && (
                      <Button type="button" variant="quiet" disabled={removingSessionId !== null} onClick={() => onReview(session)}>
                        {t("sessions.chooser.review", { name: session.name })}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="danger"
                      disabled={removingSessionId !== null}
                      onClick={() => void handleRemoveSession(session)}
                    >
                      {removingSessionId === session.id
                        ? t("sessions.chooser.removing")
                        : t("sessions.chooser.remove", { name: session.name })}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
