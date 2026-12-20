import { formatMessage, type Locale, type MessageArguments, type MessageKey } from "./catalogs";

export interface CatalogMessage {
  kind: "catalog";
  key: MessageKey;
  values?: Record<string, string | number>;
}

export interface ServerMessage {
  kind: "server";
  text: string;
  locale: Locale;
  fallbackKey: MessageKey;
  fallbackValues?: Record<string, string | number>;
}

export type LocalizedMessage = CatalogMessage | ServerMessage;

export function catalogMessage<K extends MessageKey>(key: K, ...args: MessageArguments<K>): CatalogMessage {
  return { kind: "catalog", key, values: args[0] };
}

export function serverMessage(
  text: string,
  locale: Locale,
  fallbackKey: MessageKey,
  fallbackValues?: Record<string, string | number>,
): ServerMessage {
  return { kind: "server", text, locale, fallbackKey, fallbackValues };
}

export function displayMessage(locale: Locale, message: LocalizedMessage): string {
  if (message.kind === "catalog") return formatMessage(locale, message.key, message.values);
  return message.locale === locale
    ? message.text
    : formatMessage(locale, message.fallbackKey, message.fallbackValues);
}
