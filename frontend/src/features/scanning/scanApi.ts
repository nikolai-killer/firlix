import { apiRequest } from "../../api/client";
import type { ScanResponse } from "../../api/types";

export function submitScan(
  sessionId: string,
  requestId: string,
  ean: string,
  csrfToken: string,
  scannerId: string,
  targetScanId?: string,
): Promise<ScanResponse | undefined> {
  return apiRequest<ScanResponse | undefined>(`/sessions/${encodeURIComponent(sessionId)}/scans`, {
    method: "POST",
    body: JSON.stringify({ requestId, ean, scannerId, targetScanId }),
  }, csrfToken);
}

export function undoScan(sessionId: string, scanId: string, csrfToken: string): Promise<void> {
  return apiRequest<void>(
    `/sessions/${encodeURIComponent(sessionId)}/scans/${encodeURIComponent(scanId)}`,
    { method: "DELETE" },
    csrfToken,
  );
}
