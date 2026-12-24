import { apiRequest } from "../../api/client";
import type { ItemSummaryRecord, ScanResponse } from "../../api/types";

interface ApiScanResponse extends Omit<ScanResponse, "itemSummary"> {
  itemSummary?: Omit<ItemSummaryRecord, "id"> & { id?: string; catalogItemId?: string };
}

export async function submitScan(
  sessionId: string,
  requestId: string,
  ean: string,
  csrfToken: string,
  scannerId: string,
  targetScanId?: string,
): Promise<ScanResponse | undefined> {
  const response = await apiRequest<ApiScanResponse | undefined>(`/sessions/${encodeURIComponent(sessionId)}/scans`, {
    method: "POST",
    body: JSON.stringify({ requestId, ean, scannerId, targetScanId }),
  }, csrfToken);
  if (!response) return;
  return {
    ...response,
    itemSummary: response.itemSummary
      ? { ...response.itemSummary, id: response.itemSummary.id ?? response.itemSummary.catalogItemId ?? "" }
      : undefined,
  };
}

export function undoScan(sessionId: string, scanId: string, csrfToken: string): Promise<void> {
  return apiRequest<void>(
    `/sessions/${encodeURIComponent(sessionId)}/scans/${encodeURIComponent(scanId)}`,
    { method: "DELETE" },
    csrfToken,
  );
}
