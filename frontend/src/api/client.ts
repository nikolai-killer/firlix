import { getApiUrl } from "./runtimeConfig";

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

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message || `Request failed with status ${status}.`);
    this.name = "ApiError";
    this.status = status;
    this.code = payload.code;
    this.details = payload.details;
  }
}

export function setCsrfToken(token: string | null): void {
  currentCsrfToken = token;
}

export function getApiEndpoint(path: string): string {
  const configuredUrl = getApiUrl().trim();
  if (!configuredUrl) {
    throw new ApiError(0, {
      code: "api_configuration_missing",
      message: "The API address is not configured. Contact the application administrator.",
      details: null,
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(configuredUrl);
  } catch {
    throw new ApiError(0, {
      code: "api_configuration_invalid",
      message: "The configured API address is invalid.",
      details: null,
    });
  }
  if (!new Set(["http:", "https:"]).has(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new ApiError(0, {
      code: "api_configuration_invalid",
      message: "The configured API address is invalid.",
      details: null,
    });
  }

  const origin = parsed.origin.replace(/\/+$/, "");
  const basePath = parsed.pathname.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (basePath.endsWith(API_PREFIX)) return `${origin}${basePath}${normalizedPath}`;
  if (basePath && basePath !== "/") return `${origin}${basePath}${API_PREFIX}${normalizedPath}`;
  return `${origin}${API_PREFIX}${normalizedPath}`;
}

function parseError(status: number, payload: unknown): ApiError {
  if (typeof payload === "object" && payload !== null) {
    const error = payload as Partial<ApiErrorPayload>;
    return new ApiError(status, {
      code: error.code ?? "request_failed",
      message: error.message ?? `Request failed with status ${status}.`,
      details: error.details ?? null,
    });
  }
  return new ApiError(status, {
    code: "request_failed",
    message: `Request failed with status ${status}.`,
    details: null,
  });
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  csrfToken?: string | null,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const bodyIsFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body !== undefined && !bodyIsFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const method = (init.method ?? "GET").toUpperCase();
  const token = csrfToken === undefined ? currentCsrfToken : csrfToken;
  if (!new Set(["GET", "HEAD", "OPTIONS"]).has(method) && token) {
    headers.set("X-CSRF-Token", token);
  }

  const endpoint = getApiEndpoint(path);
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
      message: "The service could not be reached. Check your connection and try again.",
      details: null,
    });
  }

  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    throw parseError(response.status, payload);
  }

  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get("Content-Type") ?? "";
  if (!contentType.includes("json")) return undefined as T;
  return (await response.json()) as T;
}

export async function apiBlob(path: string): Promise<Blob> {
  const endpoint = getApiEndpoint(path);
  let response: Response;
  try {
    response = await fetch(endpoint, { credentials: "include" });
  } catch {
    throw new ApiError(0, {
      code: "network_error",
      message: "The service could not be reached. Check your connection and try again.",
      details: null,
    });
  }
  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    throw parseError(response.status, payload);
  }
  return response.blob();
}
