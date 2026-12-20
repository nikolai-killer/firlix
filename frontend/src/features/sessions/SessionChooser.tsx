import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import type { InventorySession } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { createSession, listSessions } from "./sessionApi";

interface SessionChooserProps {
  csrfToken: string;
  onSelect: (session: InventorySession) => void;
  onReview?: (session: InventorySession) => void;
}

function displayDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

export function SessionChooser({ csrfToken, onSelect, onReview }: SessionChooserProps) {
  const [name, setName] = useState("");
  const [sessions, setSessions] = useState<InventorySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listSessions()
      .then((result) => {
        if (active) setSessions(result);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof ApiError ? reason.message : "Saved sessions could not be loaded.");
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
      setError("Enter a session name before creating a session.");
      return;
    }
    if (creating) return;
    setError("");
    setCreating(true);
    try {
      const created = await createSession(trimmedName, csrfToken);
      setSessions((current) => [created, ...current]);
      onSelect(created);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The session could not be created.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="session-chooser">
      <header className="page-heading">
        <div>
          <h1>Choose a session</h1>
          <p>Start a new count or continue work already saved.</p>
        </div>
      </header>
      <div className="session-chooser__layout">
        <section className="panel session-create" aria-labelledby="new-session-heading">
          <div className="panel-heading">
            <div>
              <h2 id="new-session-heading">Start a new session</h2>
              <p>Give this inventory count a name you will recognize later.</p>
            </div>
          </div>
          <form className="stack-form" onSubmit={handleCreate}>
            <FormField id="session-name" label="Session name">
              <input
                id="session-name"
                name="sessionName"
                autoComplete="off"
                maxLength={120}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </FormField>
            {error && <p className="form-alert" role="alert">{error}</p>}
            <Button type="submit" disabled={creating}>{creating ? "Creating session…" : "Create session"}</Button>
          </form>
        </section>
        <section className="panel session-list" aria-labelledby="saved-session-heading">
          <div className="panel-heading">
            <div>
              <h2 id="saved-session-heading">Saved sessions</h2>
              <p>Continue a count or open it for review.</p>
            </div>
          </div>
          {loading && <p className="quiet-message" role="status">Loading saved sessions…</p>}
          {!loading && sessions.length === 0 && (
            <p className="empty-state">No saved sessions yet. Create one to begin scanning.</p>
          )}
          {!loading && sessions.length > 0 && (
            <ul className="session-list__items">
              {sessions.map((session) => (
                <li className="session-row" key={session.id}>
                  <div className="session-row__details">
                    <h3>{session.name}</h3>
                    <p>{displayDate(session.createdAt)}</p>
                    <p className="session-row__counts">{session.totalScans} scans · {session.matchedScans} matched</p>
                  </div>
                  <div className="session-row__actions">
                    <Button type="button" variant="secondary" onClick={() => onSelect(session)}>
                      Continue session {session.name}
                    </Button>
                    {onReview && (
                      <Button type="button" variant="quiet" onClick={() => onReview(session)}>
                        Review session {session.name}
                      </Button>
                    )}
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
