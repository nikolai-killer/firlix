import { getApiUrl } from "./runtimeConfig";
import { getClientMessage, getRuntimeLocale } from "../i18n/localeRuntime";

const API_PREFIX = "/api/v1";
let currentCsrfToken: string | null = null;

export interface ApiErrorPayload {
  code: string;
  message: string;
  details: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly locale: ReturnType<typeof getRuntimeLocale>;

  constructor(status: number, payload: ApiErrorPayload, locale = getRuntimeLocale()) {
    super(payload.message || getClientMessage("requestFailed", { status }, locale));
    this.name = "ApiError";
    this.status = status;
    this.code = payload.code;
    this.details = payload.details;
    this.locale = locale;
  }
}

export function setCsrfToken(token: string | null): void {
  currentCsrfToken = token;
}

export function getApiEndpoint(path: string, locale = getRuntimeLocale()): string {
  const configuredUrl = getApiUrl().trim();
  if (!configuredUrl) {
    throw new ApiError(0, {
      code: "api_configuration_missing",
      message: getClientMessage("apiConfigurationMissing", {}, locale),
      details: null,
    }, locale);
  }

  let parsed: URL;
  try {
    parsed = new URL(configuredUrl);
  } catch {
    throw new ApiError(0, {
      code: "api_configuration_invalid",
      message: getClientMessage("apiConfigurationInvalid", {}, locale),
      details: null,
    }, locale);
  }
  if (!new Set(["http:", "https:"]).has(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new ApiError(0, {
      code: "api_configuration_invalid",
      message: getClientMessage("apiConfigurationInvalid", {}, locale),
      details: null,
    }, locale);
  }

  const origin = parsed.origin.replace(/\/+$/, "");
  const basePath = parsed.pathname.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (basePath.endsWith(API_PREFIX)) return `${origin}${basePath}${normalizedPath}`;
  if (basePath && basePath !== "/") return `${origin}${basePath}${API_PREFIX}${normalizedPath}`;
  return `${origin}${API_PREFIX}${normalizedPath}`;
}

function parseError(status: number, payload: unknown, locale: ReturnType<typeof getRuntimeLocale>): ApiError {
  if (typeof payload === "object" && payload !== null) {
    const error = payload as Partial<ApiErrorPayload>;
    return new ApiError(status, {
      code: error.code ?? "request_failed",
      message: error.message ?? getClientMessage("requestFailed", { status }, locale),
      details: error.details ?? null,
    }, locale);
  }
  return new ApiError(status, {
    code: "request_failed",
    message: getClientMessage("requestFailed", { status }, locale),
    details: null,
  }, locale);
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  csrfToken?: string | null,
): Promise<T> {
  const locale = getRuntimeLocale();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Accept-Language", locale);
  const bodyIsFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body !== undefined && !bodyIsFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const method = (init.method ?? "GET").toUpperCase();
  const token = csrfToken === undefined ? currentCsrfToken : csrfToken;
  if (!new Set(["GET", "HEAD", "OPTIONS"]).has(method) && token) {
    headers.set("X-CSRF-Token", token);
  }

  const endpoint = getApiEndpoint(path, locale);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiError(0, {
      code: "network_error",
      message: getClientMessage("networkUnavailable", {}, locale),
      details: null,
    }, locale);
  }

  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    throw parseError(response.status, payload, locale);
  }

  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get("Content-Type") ?? "";
  if (!contentType.includes("json")) return undefined as T;
  return (await response.json()) as T;
}

function attachmentFilename(disposition: string): string | null {
  const encoded = /(?:^|;)\s*filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded.trim());
    } catch {
      // Fall back to the ASCII name if the extended parameter is malformed.
    }
  }
  return /(?:^|;)\s*filename="([^"]+)"/i.exec(disposition)?.[1] ?? null;
}

export async function apiDownload(path: string): Promise<{ blob: Blob; filename: string | null }> {
  const locale = getRuntimeLocale();
  const endpoint = getApiEndpoint(path, locale);
  const headers = new Headers({ "Accept-Language": locale });
  let response: Response;
  try {
    response = await fetch(endpoint, { headers, credentials: "include" });
  } catch {
    throw new ApiError(0, {
      code: "network_error",
      message: getClientMessage("networkUnavailable", {}, locale),
      details: null,
    }, locale);
  }
  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    throw parseError(response.status, payload, locale);
  }
  const disposition = response.headers.get("Content-Disposition");
  return {
    blob: await response.blob(),
    filename: disposition ? attachmentFilename(disposition) : null,
  };
}
