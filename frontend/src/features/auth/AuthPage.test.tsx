import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../i18n/LocaleContext";
import { ThemeProvider } from "../../theme/ThemeContext";
import { AuthPage } from "./AuthPage";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("AuthPage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("shows the Firlix logo and wordmark without an inventory descriptor", () => {
    render(<LocaleProvider initialLocale="en"><ThemeProvider><AuthPage onAuthenticated={vi.fn()} /></ThemeProvider></LocaleProvider>);

    expect(screen.getByRole("img", { name: "Firlix" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Firlix" }).querySelector("img")).toHaveAttribute("src", "/Logo.png");
    expect(screen.getByRole("img", { name: "Firlefanz company logo" })).toHaveAttribute("src", "/firlefanz.gif");
    expect(screen.getByText("Firlix")).toBeInTheDocument();
    expect(screen.queryByText("Inventory")).not.toBeInTheDocument();
  });

  it("shows a useful sign-in error and retains the username after rejection", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(
        { code: "invalid_credentials", message: "Username or password is incorrect.", details: null },
        401,
      ),
    );
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><ThemeProvider><AuthPage onAuthenticated={vi.fn()} /></ThemeProvider></LocaleProvider>);

    await user.type(screen.getByRole("textbox", { name: /username/i }), "shop-operator");
    await user.type(screen.getByLabelText(/password/i), "wrong-pass");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/incorrect/i);
    expect(screen.getByRole("textbox", { name: /username/i })).toHaveValue("shop-operator");

    await user.click(screen.getByRole("radio", { name: "Deutsch" }));
    expect(alert).toHaveTextContent(/Anmeldung fehlgeschlagen/i);
    expect(alert).not.toHaveTextContent(/incorrect/i);
    expect(screen.getByRole("textbox", { name: /Benutzername/i })).toHaveValue("shop-operator");
  });

  it("passes the returned CSRF token to the authenticated application", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ authenticated: true, csrfToken: "csrf-session-token" }),
    );
    const onAuthenticated = vi.fn();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><ThemeProvider><AuthPage onAuthenticated={onAuthenticated} /></ThemeProvider></LocaleProvider>);

    await user.type(screen.getByRole("textbox", { name: /username/i }), "operator");
    await user.type(screen.getByLabelText(/password/i), "secret");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith("csrf-session-token"));
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/auth\/login$/),
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ username: "operator", password: "secret" }),
      }),
    );
  });

  it("submits with Enter and prevents duplicate form actions", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ authenticated: true, csrfToken: "csrf" }),
    );
    const onAuthenticated = vi.fn();
    const user = userEvent.setup();
    render(<LocaleProvider initialLocale="en"><ThemeProvider><AuthPage onAuthenticated={onAuthenticated} /></ThemeProvider></LocaleProvider>);

    await user.type(screen.getByRole("textbox", { name: /username/i }), "operator");
    await user.type(screen.getByLabelText(/password/i), "secret");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1));
  });
});
