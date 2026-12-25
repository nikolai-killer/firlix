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

export type ScanStatus = "matched" | "not_found" | "ambiguous"
  | "quantity_set" | "quantity_added" | "quantity_zero" | "quantity_no_item";

export interface ItemSummaryRecord {
  companyName: string;
  articleNumber: string;
  description: string;
  ean: string;
  count: number;
  unitPrice: string;
  summedPrice: string;
  latestScanAt?: string | null;
  importedCount?: number;
}

export function itemSummaryKey(item: Pick<ItemSummaryRecord, "companyName" | "articleNumber" | "ean">): string {
  return JSON.stringify([item.companyName, item.articleNumber, item.ean]);
}

export interface ScanRecord {
  id: string;
  sessionId?: string;
  requestId?: string;
  ean: string;
  scannedAt: string;
  status: ScanStatus;
  quantity?: number;
  quantityAfterScan?: number;
  quantityTargetId?: string;
  quantityContribution?: number;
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
  itemCount: number;
}

export interface CatalogItem {
  id: string;
  companyId: string;
  articleNumber: string;
  description: string;
  ean: string;
  nettoPrice: string;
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
