import { useState, type FormEvent } from "react";
import { ApiError, apiRequest, setCsrfToken } from "../../api/client";
import { Button } from "../../components/Button";
import { LanguageSwitch } from "../../components/LanguageSwitch";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";

interface LoginResponse {
  authenticated: boolean;
  csrfToken: string;
}

interface AuthPageProps {
  onAuthenticated: (csrfToken: string) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const { locale, t } = useLocale();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: username.trim(), password }),
      }, null);
      if (!result.authenticated || !result.csrfToken) {
        setError(catalogMessage("auth.signIn.invalidSession"));
        return;
      }
      setCsrfToken(result.csrfToken);
      setPassword("");
      onAuthenticated(result.csrfToken);
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "auth.signIn.failed")
        : catalogMessage("auth.signIn.failed"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page auth-page--status" id="main-content" tabIndex={-1}>
      <div className="auth-page__topbar">
        <LanguageSwitch className="auth-page__locale-switch" />
      </div>
      <section className="auth-panel" aria-labelledby="signin-title">
        <div className="brand-lockup" aria-label={t("shell.brand.lockup")}>
          <span className="brand-lockup__mark" aria-hidden="true">F</span>
          <span className="brand-lockup__name">{t("shell.brand.name")}</span>
        </div>
        <h1 id="signin-title">{t("auth.signIn.title")}</h1>
        <p className="auth-panel__intro">{t("auth.signIn.intro")}</p>
        <form className="stack-form" onSubmit={signIn}>
          <FormField id="username" label={t("auth.signIn.username")}>
            <input
              autoComplete="username"
              autoCapitalize="none"
              id="username"
              name="username"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </FormField>
          <FormField id="password" label={t("auth.signIn.password")}>
            <input
              autoComplete="current-password"
              id="password"
              name="password"
              required
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </FormField>
          {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
          <Button type="submit" disabled={submitting}>
            {submitting ? t("auth.signIn.submitting") : t("auth.signIn.submit")}
          </Button>
        </form>
        <p className="auth-panel__footnote">{t("auth.signIn.footnote")}</p>
      </section>
    </main>
  );
}
