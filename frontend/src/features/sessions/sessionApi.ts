import { apiDownload, apiRequest } from "../../api/client";
import type { InventorySession, ItemSummaryRecord, ScanRecord } from "../../api/types";

interface SessionListEnvelope { sessions?: InventorySession[] }
interface ScanListEnvelope { records?: ScanRecord[] }
interface ItemListEnvelope { items?: ItemSummaryRecord[] }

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
  const response = await apiRequest<ItemSummaryRecord[] | ItemListEnvelope>(`/sessions/${encodeURIComponent(sessionId)}/items`);
  return rows<ItemSummaryRecord>(response, "items");
}

export function correctItemCount(
  sessionId: string,
  { companyName, articleNumber, ean }: Pick<ItemSummaryRecord, "companyName" | "articleNumber" | "ean">,
  quantity: number,
  requestId: string,
  csrfToken: string,
): Promise<void> {
  return apiRequest<void>(`/sessions/${encodeURIComponent(sessionId)}/items/corrections`, {
    method: "POST",
    body: JSON.stringify({ requestId, quantity, companyName, articleNumber, ean }),
  }, csrfToken);
}

export function exportSession(sessionId: string) {
  return apiDownload(`/sessions/${encodeURIComponent(sessionId)}/export.csv`);
}
