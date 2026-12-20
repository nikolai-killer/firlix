export function getApiUrl(): string {
  return window.__FIRLIX_CONFIG__?.apiUrl ?? "";
}
