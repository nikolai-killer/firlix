import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";

beforeEach(() => {
  window.__FIRLIX_CONFIG__ = { apiUrl: "http://localhost:8000" };
  window.localStorage.removeItem("firlix-theme");
});

afterEach(() => {
  cleanup();
});
