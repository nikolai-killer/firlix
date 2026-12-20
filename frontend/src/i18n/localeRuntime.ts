export type RuntimeLocale = "de" | "en";

export type ClientMessageKey =
  | "apiConfigurationMissing"
  | "apiConfigurationInvalid"
  | "networkUnavailable"
  | "requestFailed";

let activeLocale: RuntimeLocale = "de";

const clientMessages: Record<RuntimeLocale, Record<ClientMessageKey, string>> = {
  de: {
    apiConfigurationMissing: "Die API-Adresse ist nicht konfiguriert. Bitte wenden Sie sich an die Anwendungsadministration.",
    apiConfigurationInvalid: "Die konfigurierte API-Adresse ist ungültig.",
    networkUnavailable: "Der Dienst ist nicht erreichbar. Prüfen Sie die Verbindung und versuchen Sie es erneut.",
    requestFailed: "Die Anfrage ist fehlgeschlagen (Status {status}).",
  },
  en: {
    apiConfigurationMissing: "The API address is not configured. Contact the application administrator.",
    apiConfigurationInvalid: "The configured API address is invalid.",
    networkUnavailable: "The service could not be reached. Check your connection and try again.",
    requestFailed: "Request failed with status {status}.",
  },
};

export function setRuntimeLocale(locale: RuntimeLocale): void {
  activeLocale = locale;
}

export function getRuntimeLocale(): RuntimeLocale {
  return activeLocale;
}

export function getClientMessage(key: ClientMessageKey, values: { status?: number } = {}, locale: RuntimeLocale = activeLocale): string {
  return clientMessages[locale][key].replace("{status}", String(values.status ?? ""));
}
