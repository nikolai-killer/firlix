import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiDownload, apiRequest, getApiEndpoint } from "./client";
import { getRuntimeLocale, setRuntimeLocale } from "../i18n/localeRuntime";

describe("API endpoint configuration", () => {
  afterEach(() => {
    window.__FIRLIX_CONFIG__ = { apiUrl: "" };
  });

  it("fails closed when runtime API configuration is missing", () => {
    window.__FIRLIX_CONFIG__ = { apiUrl: "" };

    expect(() => getApiEndpoint("/auth/session")).toThrowError(ApiError);
    try {
      getApiEndpoint("/auth/session");
    } catch (error) {
      expect(error).toMatchObject({ code: "api_configuration_missing", status: 0 });
    }
  });

  it("uses the configured API origin and versioned path", () => {
    window.__FIRLIX_CONFIG__ = { apiUrl: "https://api.example.test/" };
    expect(getApiEndpoint("/auth/login")).toBe("https://api.example.test/api/v1/auth/login");
  });

  it("rejects non-HTTP or credential-bearing runtime URLs", () => {
    window.__FIRLIX_CONFIG__ = { apiUrl: "javascript:alert(1)" };
    expect(() => getApiEndpoint("/auth/session")).toThrowError(ApiError);

    window.__FIRLIX_CONFIG__ = { apiUrl: "https://operator:secret@api.example.test" };
    expect(() => getApiEndpoint("/auth/session")).toThrowError(ApiError);
  });
});

describe("locale-aware API requests", () => {
  beforeEach(() => {
    window.__FIRLIX_CONFIG__ = { apiUrl: "https://api.example.test" };
    setRuntimeLocale("de");
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    setRuntimeLocale("de");
    vi.unstubAllGlobals();
    window.__FIRLIX_CONFIG__ = { apiUrl: "" };
  });

  it("localizes API configuration failures", () => {
    setRuntimeLocale("en");
    window.__FIRLIX_CONFIG__ = { apiUrl: "" };
    expect(() => getApiEndpoint("/health")).toThrow("The API address is not configured.");

    setRuntimeLocale("de");
    expect(() => getApiEndpoint("/health")).toThrow("Die API-Adresse ist nicht konfiguriert.");

    setRuntimeLocale("en");
    window.__FIRLIX_CONFIG__ = { apiUrl: "ftp://api.example.test" };
    expect(() => getApiEndpoint("/health")).toThrow("The configured API address is invalid.");
  });

  it("sends the active locale on JSON and blob requests", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } }),
    );
    await expect(apiRequest("/health")).resolves.toEqual({ ok: true });
    expect(new Headers(vi.mocked(fetch).mock.calls[0]?.[1]?.headers).get("Accept-Language")).toBe("de");

    setRuntimeLocale("en");
    vi.mocked(fetch).mockResolvedValueOnce(new Response("file"));
    await expect(apiDownload("/export")).resolves.toEqual({ blob: expect.any(Blob), filename: null });
    expect(new Headers(vi.mocked(fetch).mock.calls[1]?.[1]?.headers).get("Accept-Language")).toBe("en");
    expect(getRuntimeLocale()).toBe("en");
  });

  it("uses the ASCII filename if the extended filename cannot be decoded", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("file", {
      headers: { "Content-Disposition": `attachment; filename="Count-2026-12-20.csv"; filename*=UTF-8''%C3` },
    }));
    await expect(apiDownload("/export")).resolves.toMatchObject({ filename: "Count-2026-12-20.csv" });
  });

  it("uses the active language for client-side network failures", async () => {
    setRuntimeLocale("en");
    vi.mocked(fetch).mockRejectedValueOnce(new Error("browser-generated text"));
    await expect(apiRequest("/health")).rejects.toMatchObject({
      message: "The service could not be reached. Check your connection and try again.",
    });

    setRuntimeLocale("de");
    vi.mocked(fetch).mockRejectedValueOnce(new Error("browser-generated text"));
    await expect(apiDownload("/export")).rejects.toMatchObject({
      message: "Der Dienst ist nicht erreichbar. Prüfe die Verbindung und versuche es erneut.",
    });
  });
});
