import "./styles/tokens.css";
import { AuthenticatedApp } from "./app/AuthenticatedApp";
import { LocaleProvider } from "./i18n/LocaleContext";

export function App() {
  return (
    <LocaleProvider>
      <AuthenticatedApp />
    </LocaleProvider>
  );
}
