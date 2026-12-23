import { apiDownload, apiRequest } from "../../api/client";
import type { InventorySession, ItemSummaryRecord, ScanRecord } from "../../api/types";

interface SessionListEnvelope { sessions?: InventorySession[] }
interface ScanListEnvelope { records?: ScanRecord[] }
interface ItemListEnvelope { items?: ApiItemSummary[] }
type ApiItemSummary = Omit<ItemSummaryRecord, "id"> & { id?: string; catalogItemId?: string };

function rows<T>(response: unknown, key: string): T[] {
  if (Array.isArray(response)) return response as T[];
  if (typeof response === "object" && response !== null) {
    const value = (response as Record<string, unknown>)[key];
    return Array.isArray(value) ? value as T[] : [];
  }
  return [];
}

export async function listSessions(): Promise<InventorySession[]> {
  const response = await apiRequest<InventorySession[] | SessionListEnvelope>("/sessions");
  return rows<InventorySession>(response, "sessions");
}

export function createSession(name: string, csrfToken: string): Promise<InventorySession> {
  return apiRequest<InventorySession>("/sessions", {
    method: "POST",
    body: JSON.stringify({ name }),
  }, csrfToken);
}

export function importSession(file: File, name: string, csrfToken: string): Promise<InventorySession> {
  const body = new FormData();
  body.set("file", file);
  body.set("name", name);
  return apiRequest<InventorySession>("/sessions/import", { method: "POST", body }, csrfToken);
}

export function deleteSession(sessionId: string, csrfToken: string): Promise<void> {
  return apiRequest<void>(`/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" }, csrfToken);
}

export function readSession(sessionId: string): Promise<InventorySession> {
  return apiRequest<InventorySession>(`/sessions/${encodeURIComponent(sessionId)}`);
}

export async function readSessionScans(sessionId: string): Promise<ScanRecord[]> {
  const response = await apiRequest<ScanRecord[] | ScanListEnvelope>(`/sessions/${encodeURIComponent(sessionId)}/scans`);
  return rows<ScanRecord>(response, "records");
}

export async function readSessionItems(sessionId: string): Promise<ItemSummaryRecord[]> {
  const response = await apiRequest<ApiItemSummary[] | ItemListEnvelope>(`/sessions/${encodeURIComponent(sessionId)}/items`);
  return rows<ApiItemSummary>(response, "items").map((item) => ({
    ...item,
    id: item.id ?? item.catalogItemId ?? "",
  }));
}

export function correctItemCount(
  sessionId: string, itemId: string, quantity: number, requestId: string, csrfToken: string,
): Promise<void> {
  return apiRequest<void>(`/sessions/${encodeURIComponent(sessionId)}/items/${encodeURIComponent(itemId)}/corrections`, {
    method: "POST",
    body: JSON.stringify({ requestId, quantity }),
  }, csrfToken);
}

export function exportSession(sessionId: string) {
  return apiDownload(`/sessions/${encodeURIComponent(sessionId)}/export.csv`);
}
