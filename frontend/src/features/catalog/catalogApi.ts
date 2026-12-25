import { apiRequest } from "../../api/client";
import type { CatalogItem, Company, ImportRow, ImportValues } from "../../api/types";

function unwrapList<T>(response: unknown, key: string): T[] {
  if (Array.isArray(response)) return response as T[];
  if (typeof response === "object" && response !== null) {
    const value = (response as Record<string, unknown>)[key];
    if (Array.isArray(value)) return value as T[];
  }
  return [];
}

interface ApiImportRow {
  lineNumber: number;
  accepted?: boolean;
  valid?: boolean;
  values: ImportValues;
  reason?: string | null;
  errors?: string[];
  outcome?: string;
}

interface ApiImportResult {
  rows?: ApiImportRow[];
  acceptedCount?: number;
  eanOverlapCount?: number;
  importedCount?: number;
  rejectedCount?: number;
  errors?: string[];
}

export interface ImportResult {
  rows?: ImportRow[];
  importedCount?: number;
  rejectedCount?: number;
  errors?: string[];
}

function normalizeImportRow(row: ApiImportRow): ImportRow {
  const valid = row.accepted ?? row.valid ?? false;
  const errors = row.errors ?? (row.reason ? [row.reason] : []);
  return {
    lineNumber: row.lineNumber,
    valid,
    values: row.values,
    errors,
    outcome: row.outcome ?? (valid ? "Ready" : undefined),
  };
}

export async function listCompanies(): Promise<Company[]> {
  const response = await apiRequest<unknown>("/companies");
  return unwrapList<Company>(response, "companies");
}

export async function getDuplicateEanCount(signal: AbortSignal): Promise<number> {
  const response = await apiRequest<{ duplicateEanCount: number }>("/catalog/duplicate-ean-count", {
    cache: "no-store",
    signal,
  });
  return response.duplicateEanCount;
}

export async function listCompanyItems(companyId: string): Promise<CatalogItem[]> {
  const response = await apiRequest<unknown>(`/companies/${encodeURIComponent(companyId)}/items`);
  return unwrapList<CatalogItem>(response, "items");
}

export function saveCompany(
  companyId: string | null,
  values: { name: string; discountPercent: string; priority: string },
  csrfToken: string,
): Promise<Company> {
  return apiRequest<Company>(companyId ? `/companies/${encodeURIComponent(companyId)}` : "/companies", {
    method: companyId ? "PATCH" : "POST",
    body: JSON.stringify(values),
  }, csrfToken);
}

export function deleteCompany(companyId: string, csrfToken: string): Promise<void> {
  return apiRequest<void>(`/companies/${encodeURIComponent(companyId)}`, { method: "DELETE" }, csrfToken);
}

export function deleteCompanyItems(companyId: string, csrfToken: string): Promise<void> {
  return apiRequest<void>(`/companies/${encodeURIComponent(companyId)}/items`, { method: "DELETE" }, csrfToken);
}

export function createItem(companyId: string, values: ImportValues, csrfToken: string): Promise<CatalogItem> {
  return apiRequest<CatalogItem>(`/companies/${encodeURIComponent(companyId)}/items`, {
    method: "POST",
    body: JSON.stringify(values),
  }, csrfToken);
}

export function updateItem(itemId: string, values: ImportValues, csrfToken: string): Promise<CatalogItem> {
  return apiRequest<CatalogItem>(`/items/${encodeURIComponent(itemId)}`, {
    method: "PATCH",
    body: JSON.stringify(values),
  }, csrfToken);
}

export function deleteCatalogItem(itemId: string, csrfToken: string): Promise<void> {
  return apiRequest<void>(`/items/${encodeURIComponent(itemId)}`, { method: "DELETE" }, csrfToken);
}

export async function previewImport(companyId: string, file: File, csrfToken: string): Promise<{
  rows: ImportRow[];
  eanOverlapCount?: number;
  errors?: string[];
}> {
  const body = new FormData();
  body.append("file", file);
  const response = await apiRequest<ApiImportResult>(
    `/companies/${encodeURIComponent(companyId)}/imports/preview`,
    { method: "POST", body },
    csrfToken,
  );
  return {
    rows: (response.rows ?? []).map(normalizeImportRow),
    eanOverlapCount: response.eanOverlapCount,
    errors: response.errors,
  };
}

export async function commitImport(companyId: string, rows: ImportRow[], csrfToken: string): Promise<ImportResult> {
  const payloadRows = rows.map((row) => ({ lineNumber: row.lineNumber, ...row.values }));
  const response = await apiRequest<ApiImportResult>(`/companies/${encodeURIComponent(companyId)}/imports/commit`, {
    method: "POST",
    body: JSON.stringify({ rows: payloadRows }),
  }, csrfToken);
  return {
    rows: response.rows?.map(normalizeImportRow),
    importedCount: response.acceptedCount ?? response.importedCount,
    rejectedCount: response.rejectedCount,
    errors: response.errors,
  };
}
