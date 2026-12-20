import "./styles/tokens.css";
import { AuthenticatedApp } from "./app/AuthenticatedApp";
import { LocaleProvider } from "./i18n/LocaleContext";
import { ThemeProvider } from "./theme/ThemeContext";

export function App() {
  return (
    <LocaleProvider>
      <ThemeProvider>
        <AuthenticatedApp />
      </ThemeProvider>
    </LocaleProvider>
  );
}
