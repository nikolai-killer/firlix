import { afterEach, describe, expect, it } from "vitest";
import { ApiError, getApiEndpoint } from "./client";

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
