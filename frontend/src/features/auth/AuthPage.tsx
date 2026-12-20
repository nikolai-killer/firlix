import { useState, type FormEvent } from "react";
import { apiRequest, setCsrfToken } from "../../api/client";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";

interface LoginResponse {
  authenticated: boolean;
  csrfToken: string;
}

interface AuthPageProps {
  onAuthenticated: (csrfToken: string) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const result = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: username.trim(), password }),
      }, null);
      if (!result.authenticated || !result.csrfToken) {
        throw new Error("Sign-in did not return an authenticated session. Check the service configuration.");
      }
      setCsrfToken(result.csrfToken);
      setPassword("");
      onAuthenticated(result.csrfToken);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sign-in failed. Check your credentials and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page" id="main-content" tabIndex={-1}>
      <section className="auth-panel" aria-labelledby="signin-title">
        <div className="brand-lockup" aria-label="Firlix inventory">
          <span className="brand-lockup__mark" aria-hidden="true">F</span>
          <span className="brand-lockup__name">Firlix</span>
        </div>
        <h1 id="signin-title">Sign in to Firlix</h1>
        <p className="auth-panel__intro">Use your operator account to open the inventory workspace.</p>
        <form className="stack-form" onSubmit={signIn}>
          <FormField id="username" label="Username">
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
          <FormField id="password" label="Password">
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
          {error && <p className="form-alert" role="alert">{error}</p>}
          <Button type="submit" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        <p className="auth-panel__footnote">Only the configured store operator can access this workspace.</p>
      </section>
    </main>
  );
}
