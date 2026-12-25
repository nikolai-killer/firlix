import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { ApiError } from "../../api/client";
import type { CatalogItem, Company } from "../../api/types";
import { Button } from "../../components/Button";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { CompanyForm } from "./CompanyForm";
import { deleteCompany, deleteCompanyItems, getDuplicateEanCount, listCompanies, listCompanyItems } from "./catalogApi";
import { ImportPanel, type ImportSummary } from "./ImportPanel";
import { ItemTable } from "./ItemTable";
import { parseCatalogRoute } from "./catalogRoutes";
import { TableDeleteButton } from "../../components/TableDeleteButton";

interface CatalogPageProps {
  csrfToken: string;
}

function sortCompaniesByPriority(companies: Company[]): Company[] {
  return [...companies].sort((left, right) => {
    const priorityDelta = Number(left.priority) - Number(right.priority);
    if (priorityDelta !== 0) return priorityDelta;
    return left.name.localeCompare(right.name) || left.id.localeCompare(right.id);
  });
}

function nextDefaultPriority(companies: Company[]): string {
  if (companies.length === 0) return "1";
  const highestPriority = Math.max(...companies.map((company) => Number(company.priority)));
  if (!Number.isFinite(highestPriority)) return "1";
  return String(Math.floor(highestPriority) + 1);
}

function supplierIdFromLocation(): string | null {
  const route = parseCatalogRoute(window.location.pathname);
  return route?.kind === "supplier-detail" ? route.supplierId : null;
}

function supplierDetailPath(companyId: string): string {
  return `/catalog/suppliers/${encodeURIComponent(companyId)}`;
}

function isUnmodifiedClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

function CatalogDuplicateEanCount() {
  const { t, formatNumber } = useLocale();
  const [count, setCount] = useState<number | "unavailable" | null>(null);

  useEffect(() => {
    const request = new AbortController();
    getDuplicateEanCount(request.signal)
      .then((result) => {
        if (!request.signal.aborted) setCount(result);
      })
      .catch(() => {
        if (!request.signal.aborted) setCount("unavailable");
      });
    return () => request.abort();
  }, []);

  if (count === null) return null;
  return (
    <p className="catalog-duplicate-count">
      {count === "unavailable"
        ? t("catalog.overview.duplicateEansUnavailable")
        : t(count === 1 ? "catalog.overview.duplicateEans.one" : "catalog.overview.duplicateEans.other", {
          count: formatNumber(count),
        })}
    </p>
  );
}

export function CatalogPage({ csrfToken }: CatalogPageProps) {
  const { locale, t, formatNumber } = useLocale();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(() => supplierIdFromLocation());
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [companiesLoaded, setCompaniesLoaded] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [removingCompany, setRemovingCompany] = useState(false);
  const [removingCompanyItems, setRemovingCompanyItems] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [deleteCompanyId, setDeleteCompanyId] = useState<string | null>(null);
  const [deleteCompanyItemsId, setDeleteCompanyItemsId] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteCompanyItemsOpen, setDeleteCompanyItemsOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<LocalizedMessage | null>(null);
  const [deleteCompanyItemsError, setDeleteCompanyItemsError] = useState<LocalizedMessage | null>(null);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [status, setStatus] = useState<LocalizedMessage | null>(null);
  const addDialogRef = useRef<HTMLDialogElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const itemsDialogRef = useRef<HTMLDialogElement>(null);
  const dialogWasOpen = useRef(false);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const deleteItemsFocusRef = useRef<{ trigger: HTMLButtonElement; fallback: HTMLElement | null }>(null);
  const sortedCompanies = useMemo(() => sortCompaniesByPriority(companies), [companies]);
  const selectedCompany = useMemo(
    () => sortedCompanies.find((company) => company.id === selectedCompanyId) ?? null,
    [sortedCompanies, selectedCompanyId],
  );
  const detailCompanyId = selectedCompany?.id;
  const companyToDelete = companies.find((company) => company.id === deleteCompanyId) ?? null;
  const companyItemsToDelete = companies.find((company) => company.id === deleteCompanyItemsId) ?? null;
  const defaultPriority = useMemo(() => nextDefaultPriority(sortedCompanies), [sortedCompanies]);
  const missingSupplier = companiesLoaded && selectedCompanyId !== null && !selectedCompany;

  useEffect(() => {
    if (!missingSupplier) return;
    window.history.replaceState(null, "", "/catalog");
    setSelectedCompanyId(null);
  }, [missingSupplier]);

  useEffect(() => {
    const dialog = addDialogRef.current;
    if (!dialog) return;

    if (addDialogOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
      }
      dialog.focus();
    } else if (dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [addDialogOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (deleteDialogOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
      }
      dialog.focus();
    } else if (dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      if (dialogWasOpen.current && deleteTriggerRef.current?.isConnected) {
        deleteTriggerRef.current.focus();
      }
    }
    dialogWasOpen.current = deleteDialogOpen;
  }, [deleteDialogOpen]);

  useEffect(() => {
    const dialog = itemsDialogRef.current;
    if (!dialog) return;

    if (deleteCompanyItemsOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
      }
      dialog.focus();
    } else if (dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      const focus = deleteItemsFocusRef.current;
      if (focus?.trigger.isConnected && !focus.trigger.disabled) focus.trigger.focus();
      else if (focus?.fallback?.isConnected) focus.fallback.focus();
      deleteItemsFocusRef.current = null;
    }
  }, [deleteCompanyItemsOpen]);

  useEffect(() => {
    function restoreSupplierFromHistory() {
      setSelectedCompanyId(supplierIdFromLocation());
      setImportSummary(null);
      setStatus(null);
      setError(null);
    }
    window.addEventListener("popstate", restoreSupplierFromHistory);
    return () => window.removeEventListener("popstate", restoreSupplierFromHistory);
  }, []);

  useEffect(() => {
    let active = true;
    listCompanies()
      .then((result) => {
        if (!active) return;
        setCompanies(sortCompaniesByPriority(result));
        setCompaniesLoaded(true);
        setSelectedCompanyId(supplierIdFromLocation());
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof ApiError
          ? serverMessage(reason.message, reason.locale, "catalog.error.loadCompanies")
          : catalogMessage("catalog.error.loadCompanies"));
      })
      .finally(() => {
        if (active) setLoadingCompanies(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!detailCompanyId) {
      setItems([]);
      setLoadingItems(false);
      return;
    }
    setLoadingItems(true);
    listCompanyItems(detailCompanyId)
      .then((result) => {
        if (!active) return;
        setItems(result);
        setCompanyItemCount(detailCompanyId, result.length);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof ApiError
          ? serverMessage(reason.message, reason.locale, "catalog.error.loadItems")
          : catalogMessage("catalog.error.loadItems"));
      })
      .finally(() => {
        if (active) setLoadingItems(false);
      });
    return () => { active = false; };
  }, [detailCompanyId, catalogRevision]);

  const reloadCatalog = useCallback(() => setCatalogRevision((current) => current + 1), []);

  function setCompanyItemCount(companyId: string, itemCount: number) {
    setCompanies((current) => current.map((company) => company.id === companyId
      ? { ...company, itemCount: Math.max(0, itemCount) }
      : company));
  }

  function handleImportResult(summary: ImportSummary | null) {
    if (summary) reloadCatalog();
    if (supplierIdFromLocation() !== selectedCompanyId) return;
    setImportSummary(summary);
  }

  function requestCompanyDeletion(company: Company, trigger: HTMLButtonElement) {
    deleteTriggerRef.current = trigger;
    setDeleteCompanyId(company.id);
    setDeleteError(null);
    setDeleteDialogOpen(true);
  }

  function requestCompanyItemsDeletion(company: Company, trigger: HTMLButtonElement, fallback: HTMLElement | null) {
    if (company.itemCount <= 0 || removingCompanyItems) return;
    deleteItemsFocusRef.current = { trigger, fallback };
    setDeleteCompanyItemsId(company.id);
    setDeleteCompanyItemsError(null);
    setDeleteCompanyItemsOpen(true);
  }

  function cancelCompanyDeletion() {
    if (removingCompany) return;
    setDeleteDialogOpen(false);
    setDeleteCompanyId(null);
    setDeleteError(null);
  }

  function cancelCompanyItemsDeletion() {
    if (removingCompanyItems) return;
    setDeleteCompanyItemsOpen(false);
    setDeleteCompanyItemsId(null);
    setDeleteCompanyItemsError(null);
  }

  async function deletePendingCompany() {
    const company = companyToDelete;
    if (!company || removingCompany) return;

    const deletingFromDetail = selectedCompanyId === company.id;
    setRemovingCompany(true);
    setDeleteError(null);
    setError(null);
    setStatus(null);
    try {
      await deleteCompany(company.id, csrfToken);
      setCompanies((current) => current.filter((item) => item.id !== company.id));
      reloadCatalog();
      if (deletingFromDetail) {
        window.history.pushState(null, "", "/catalog");
        setSelectedCompanyId(null);
      }
      setDeleteDialogOpen(false);
      setDeleteCompanyId(null);
      setStatus(catalogMessage("catalog.status.companyDeleted"));
    } catch (reason) {
      setDeleteError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.error.deleteCompany")
        : catalogMessage("catalog.error.deleteCompany"));
    } finally {
      setRemovingCompany(false);
    }
  }

  async function deletePendingCompanyItems() {
    const company = companyItemsToDelete;
    if (!company || removingCompanyItems) return;

    setRemovingCompanyItems(true);
    setDeleteCompanyItemsError(null);
    setError(null);
    setStatus(null);
    try {
      await deleteCompanyItems(company.id, csrfToken);
      setCompanyItemCount(company.id, 0);
      if (supplierIdFromLocation() === company.id) {
        setItems([]);
      }
      reloadCatalog();
      setDeleteCompanyItemsOpen(false);
      setDeleteCompanyItemsId(null);
      setStatus(catalogMessage("catalog.status.companyItemsDeleted", { name: company.name }));
    } catch (reason) {
      setDeleteCompanyItemsError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.error.deleteCompanyItems")
        : catalogMessage("catalog.error.deleteCompanyItems"));
    } finally {
      setRemovingCompanyItems(false);
    }
  }

  function handleCompanySaved(company: Company, created: boolean) {
    setCompanies((current) => {
      const nextCompanies = current.some((item) => item.id === company.id)
        ? current.map((item) => item.id === company.id ? company : item)
        : [company, ...current];
      return sortCompaniesByPriority(nextCompanies);
    });
    if (created) {
      window.history.pushState(null, "", supplierDetailPath(company.id));
      setSelectedCompanyId(company.id);
    }
    setStatus(catalogMessage(created ? "catalog.status.companyCreated" : "catalog.status.companySaved"));
    setError(null);
  }

  function openAddSupplier() {
    setError(null);
    setStatus(null);
    setAddDialogOpen(true);
  }

  function openSupplier(companyId: string) {
    window.history.pushState(null, "", supplierDetailPath(companyId));
    setSelectedCompanyId(companyId);
    setImportSummary(null);
    setError(null);
    setStatus(null);
  }

  function showSupplierOverview() {
    window.history.pushState(null, "", "/catalog");
    setSelectedCompanyId(null);
    setImportSummary(null);
    setError(null);
    setStatus(null);
  }

  function showStatus(message: LocalizedMessage) {
    setStatus(message);
    setError(null);
  }

  const isDetailRequest = selectedCompanyId !== null;
  const showOverview = !isDetailRequest && companiesLoaded;
  const priorityFormat = new Intl.NumberFormat(locale);
  const discountFormat = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });

  return (
    <div className="catalog-page">
      <header className={`page-heading${selectedCompany || showOverview ? " page-heading--with-action" : ""}`}>
        <div>
          {isDetailRequest && (
            <a
              className="catalog-back-link"
              href="/catalog"
              onClick={(event) => {
                if (!isUnmodifiedClick(event)) return;
                event.preventDefault();
                showSupplierOverview();
              }}
            >
              {t("catalog.detail.back")}
            </a>
          )}
          <h1>{selectedCompany?.name ?? t("catalog.page.title")}</h1>
        </div>
        {showOverview && (
          <div className="page-heading__actions">
            <CatalogDuplicateEanCount key={catalogRevision} />
            <Button type="button" onClick={openAddSupplier}>{t("catalog.overview.addSupplier")}</Button>
          </div>
        )}
        {selectedCompany && (
          <Button
            type="button"
            variant="danger"
            disabled={removingCompany}
            onClick={(event) => requestCompanyDeletion(selectedCompany, event.currentTarget)}
          >
            {t("catalog.companySelect.delete", { name: selectedCompany.name })}
          </Button>
        )}
      </header>
      {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
      {status && <p className="inline-success" role="status" aria-live="polite">{displayMessage(locale, status)}</p>}
      {loadingCompanies && <p className="quiet-message" role="status">{t("catalog.loadingCompanies")}</p>}
      {showOverview && (
        <div className="supplier-overview panel">
          {sortedCompanies.length > 0 ? (
            <div className="table-wrap">
              <table>
                <caption className="visually-hidden">{t("catalog.overview.caption")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("catalog.overview.column.supplier")}</th>
                    <th scope="col" className="numeric">{t("catalog.overview.column.discount")}</th>
                    <th scope="col" className="numeric">{t("catalog.overview.column.priority")}</th>
                    <th scope="col" className="numeric">{t("catalog.overview.column.items")}</th>
                    <th scope="col" className="supplier-overview__action-cell">
                      <span className="visually-hidden">{t("catalog.overview.column.actions")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedCompanies.map((company) => (
                    <tr key={company.id} onClick={(event) => {
                      if (!isUnmodifiedClick(event) || (event.target instanceof Element && event.target.closest("button"))) return;
                      event.preventDefault();
                      openSupplier(company.id);
                    }}>
                      <th scope="row">
                        <a className="supplier-overview__link" href={supplierDetailPath(company.id)}>{company.name}</a>
                      </th>
                      <td className="numeric">{discountFormat.format(Number(company.discountPercent) / 100)}</td>
                      <td className="numeric">{priorityFormat.format(Number(company.priority))}</td>
                      <td className="numeric">{formatNumber(company.itemCount)}</td>
                      <td>
                        <div className="table-actions">
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={removingCompanyItems || company.itemCount === 0}
                            onClick={(event) => requestCompanyItemsDeletion(
                              company, event.currentTarget, event.currentTarget.closest("tr")?.querySelector("a") ?? null,
                            )}
                          >
                            {t("catalog.companySelect.deleteItems")}
                          </Button>
                          <TableDeleteButton
                            label={t("catalog.companySelect.delete", { name: company.name })}
                            disabled={removingCompany}
                            onClick={(event) => requestCompanyDeletion(company, event.currentTarget)}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-state">{t("catalog.overview.empty")}</p>
          )}
        </div>
      )}
      {selectedCompany && (
        <>
          <div className="catalog-management-grid">
            <CompanyForm company={selectedCompany} csrfToken={csrfToken} defaultPriority={defaultPriority} onSaved={handleCompanySaved} />
            <ImportPanel key={selectedCompany.id} companyId={selectedCompany.id} csrfToken={csrfToken} onImportResult={handleImportResult} />
          </div>
          {importSummary && (
            <p className="inline-success" role="status">
              {t(importSummary.imported === 1 ? "catalog.import.status.imported.one" : "catalog.import.status.imported.other", {
                imported: formatNumber(importSummary.imported),
                rejectedPart: importSummary.rejected === 0 ? "" : t(importSummary.rejected === 1
                  ? "catalog.import.status.rejectedPart.one" : "catalog.import.status.rejectedPart.other", {
                  rejected: formatNumber(importSummary.rejected),
                }),
              })}
            </p>
          )}
          <ItemTable
            companyId={selectedCompany.id}
            items={items}
            csrfToken={csrfToken}
            onReload={reloadCatalog}
            onItemRemoved={(itemId) => setItems((current) => current.filter((item) => item.id !== itemId))}
            onStatus={showStatus}
            deleteAllDisabled={loadingItems || removingCompanyItems || selectedCompany.itemCount === 0}
            onDeleteAll={(trigger, fallback) => requestCompanyItemsDeletion(selectedCompany, trigger, fallback)}
          />
          {loadingItems && <p className="quiet-message" role="status">{t("catalog.loadingItems")}</p>}
        </>
      )}
      <dialog
        ref={addDialogRef}
        className="confirm-dialog supplier-create-dialog"
        aria-modal="true"
        aria-labelledby="company-form-heading"
        tabIndex={-1}
        onCancel={(event) => {
          event.preventDefault();
          setAddDialogOpen(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setAddDialogOpen(false);
        }}
      >
        {addDialogOpen && (
          <CompanyForm
            company={null}
            csrfToken={csrfToken}
            defaultPriority={defaultPriority}
            onSaved={(company, created) => {
              setAddDialogOpen(false);
              handleCompanySaved(company, created);
            }}
            onCancel={() => setAddDialogOpen(false)}
          />
        )}
      </dialog>
      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-modal="true"
        aria-labelledby="delete-company-title"
        aria-describedby="delete-company-description"
        tabIndex={-1}
        onCancel={(event) => {
          event.preventDefault();
          cancelCompanyDeletion();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) cancelCompanyDeletion();
        }}
      >
        <div className="confirm-dialog__content">
          <h2 id="delete-company-title">{t("catalog.companySelect.confirmDeleteTitle")}</h2>
          <p id="delete-company-description">
            {companyToDelete && t("catalog.companySelect.confirmDelete", { name: companyToDelete.name })}
          </p>
          {deleteError && <p className="form-alert" role="alert">{displayMessage(locale, deleteError)}</p>}
          <div className="confirm-dialog__actions">
            <Button type="button" variant="secondary" disabled={removingCompany} onClick={cancelCompanyDeletion}>
              {t("catalog.companySelect.cancelDelete")}
            </Button>
            <Button type="button" variant="danger" disabled={removingCompany} onClick={() => void deletePendingCompany()}>
              {removingCompany ? t("catalog.companySelect.deleting") : t("catalog.companySelect.confirmDeleteAction")}
            </Button>
          </div>
        </div>
      </dialog>
      <dialog
        ref={itemsDialogRef}
        className="confirm-dialog"
        aria-modal="true"
        aria-labelledby="delete-company-items-title"
        aria-describedby="delete-company-items-description"
        tabIndex={-1}
        onCancel={(event) => {
          event.preventDefault();
          cancelCompanyItemsDeletion();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) cancelCompanyItemsDeletion();
        }}
      >
        <div className="confirm-dialog__content">
          <h2 id="delete-company-items-title">{t("catalog.companySelect.confirmDeleteItemsTitle")}</h2>
          <p id="delete-company-items-description">
            {companyItemsToDelete && t(
              companyItemsToDelete.itemCount === 1 ? "catalog.companySelect.confirmDeleteItems.one" : "catalog.companySelect.confirmDeleteItems.other",
              { name: companyItemsToDelete.name, count: formatNumber(companyItemsToDelete.itemCount) },
            )}
          </p>
          {deleteCompanyItemsError && <p className="form-alert" role="alert">{displayMessage(locale, deleteCompanyItemsError)}</p>}
          <div className="confirm-dialog__actions">
            <Button type="button" variant="secondary" disabled={removingCompanyItems} onClick={cancelCompanyItemsDeletion}>
              {t("catalog.companySelect.cancelDeleteItems")}
            </Button>
            <Button type="button" variant="danger" disabled={removingCompanyItems} onClick={() => void deletePendingCompanyItems()}>
              {removingCompanyItems ? t("catalog.companySelect.deletingItems") : t("catalog.companySelect.confirmDeleteItemsAction")}
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
