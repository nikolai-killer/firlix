export interface Operator {
  username?: string;
  displayName?: string;
}

export interface InventorySession {
  id: string;
  name: string;
  createdAt: string;
  totalScans: number;
  matchedScans: number;
}

export type ScanStatus = "matched" | "not_found" | "ambiguous";

export interface ItemSummaryRecord {
  id: string;
  companyName: string;
  articleNumber: string;
  description: string;
  ean: string;
  count: number;
  unitPrice: string;
  summedPrice: string;
  latestScanAt?: string;
}

export interface ScanRecord {
  id: string;
  sessionId?: string;
  requestId?: string;
  ean: string;
  scannedAt: string;
  status: ScanStatus;
  itemSummary?: Partial<ItemSummaryRecord>;
  companyName?: string;
  articleNumber?: string;
  description?: string;
  unitPrice?: string;
}

export interface ScanResponse {
  record: ScanRecord;
  itemSummary?: ItemSummaryRecord;
}

export interface Company {
  id: string;
  name: string;
  discountPercent: string | number;
  priority: string | number;
  isActive: boolean;
  itemCount: number;
}

export interface CatalogItem {
  id: string;
  companyId: string;
  articleNumber: string;
  description: string;
  ean: string;
  nettoPrice: string;
  isActive: boolean;
}

export interface ImportValues {
  articleNumber: string;
  description: string;
  ean: string;
  nettoPrice: string;
}

export interface ImportRow {
  lineNumber: number;
  valid: boolean;
  values: ImportValues;
  errors: string[];
  outcome?: string;
}
