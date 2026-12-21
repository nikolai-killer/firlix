import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../api/client";
import type { CatalogItem, Company } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { CompanyForm } from "./CompanyForm";
import { deleteCompany, listCompanies, listCompanyItems } from "./catalogApi";
import { ImportPanel } from "./ImportPanel";
import { ItemTable } from "./ItemTable";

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

export function CatalogPage({ csrfToken }: CatalogPageProps) {
  const { locale, t } = useLocale();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [removingCompany, setRemovingCompany] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<LocalizedMessage | null>(null);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [status, setStatus] = useState<LocalizedMessage | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogWasOpen = useRef(false);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const companySelectRef = useRef<HTMLSelectElement>(null);
  const focusCompanySelectOnClose = useRef(false);
  const sortedCompanies = useMemo(() => sortCompaniesByPriority(companies), [companies]);
  const selectedCompany = useMemo(
    () => sortedCompanies.find((company) => company.id === selectedCompanyId) ?? null,
    [sortedCompanies, selectedCompanyId],
  );
  const defaultPriority = useMemo(() => nextDefaultPriority(sortedCompanies), [sortedCompanies]);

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
      if (dialogWasOpen.current) {
        if (focusCompanySelectOnClose.current) {
          focusCompanySelectOnClose.current = false;
          companySelectRef.current?.focus();
        } else if (deleteTriggerRef.current?.isConnected) {
          deleteTriggerRef.current.focus();
        }
      }
    }
    dialogWasOpen.current = deleteDialogOpen;
  }, [deleteDialogOpen]);

  useEffect(() => {
    let active = true;
    listCompanies()
      .then((result) => {
        if (!active) return;
        const ordered = sortCompaniesByPriority(result);
        setCompanies(ordered);
        setSelectedCompanyId(ordered[0]?.id ?? null);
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
    if (!selectedCompanyId) {
      setItems([]);
      return () => { active = false; };
    }
    setLoadingItems(true);
    listCompanyItems(selectedCompanyId)
      .then((result) => {
        if (active) setItems(result);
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
  }, [selectedCompanyId]);

  const reloadItems = useCallback(() => {
    if (!selectedCompanyId) return;
    listCompanyItems(selectedCompanyId)
      .then(setItems)
      .catch((reason: unknown) => setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.error.loadItems")
        : catalogMessage("catalog.error.loadItems")));
  }, [selectedCompanyId]);

  async function deleteSelectedCompany() {
    const company = selectedCompany;
    if (!company || removingCompany) return;

    const nextCompany = sortedCompanies.find((item) => item.id !== company.id)
      ?? null;
    setRemovingCompany(true);
    setDeleteError(null);
    setError(null);
    setStatus(null);
    try {
      await deleteCompany(company.id, csrfToken);
      setCompanies((current) => current.filter((item) => item.id !== company.id));
      setSelectedCompanyId((current) => current === company.id ? nextCompany?.id ?? null : current);
      focusCompanySelectOnClose.current = true;
      setDeleteDialogOpen(false);
      setStatus(catalogMessage("catalog.status.companyDeleted"));
    } catch (reason) {
      setDeleteError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.error.deleteCompany")
        : catalogMessage("catalog.error.deleteCompany"));
    } finally {
      setRemovingCompany(false);
    }
  }

  function handleCompanySaved(company: Company, created: boolean) {
    setCompanies((current) => {
      const nextCompanies = current.some((item) => item.id === company.id)
        ? current.map((item) => item.id === company.id ? company : item)
        : [company, ...current];
      return sortCompaniesByPriority(nextCompanies);
    });
    if (created) setSelectedCompanyId(company.id);
    setStatus(catalogMessage(created ? "catalog.status.companyCreated" : "catalog.status.companySaved"));
    setError(null);
  }

  function showStatus(message: LocalizedMessage) {
    setStatus(message);
    setError(null);
  }

  return (
    <div className="catalog-page">
      <header className="page-heading">
        <div>
          <h1>{t("catalog.page.title")}</h1>
          <p>{t("catalog.page.intro")}</p>
        </div>
      </header>
      {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
      {status && <p className="inline-success" role="status" aria-live="polite">{displayMessage(locale, status)}</p>}
      <div className="catalog-company-picker panel">
        <FormField id="company-select" label={t("catalog.companySelect.label")}>
          <select
            ref={companySelectRef}
            id="company-select"
            name="company"
            value={selectedCompanyId ?? ""}
            disabled={loadingCompanies || sortedCompanies.length === 0}
            onChange={(event) => {
              setSelectedCompanyId(event.target.value || null);
              setStatus(null);
              setError(null);
            }}
          >
            {sortedCompanies.length === 0 && <option value="">{t("catalog.companySelect.empty")}</option>}
            {sortedCompanies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        </FormField>
        {selectedCompany && (
          <Button
            type="button"
            variant="danger"
            disabled={removingCompany}
            onClick={(event) => {
              deleteTriggerRef.current = event.currentTarget;
              setDeleteError(null);
              setDeleteDialogOpen(true);
            }}
          >
            {t("catalog.companySelect.delete", { name: selectedCompany.name })}
          </Button>
        )}
      </div>
      {loadingCompanies && <p className="quiet-message" role="status">{t("catalog.loadingCompanies")}</p>}
      <div className="catalog-management-grid">
        <CompanyForm company={selectedCompany} csrfToken={csrfToken} defaultPriority={defaultPriority} onSaved={handleCompanySaved} />
        <ImportPanel companyId={selectedCompany ? selectedCompany.id : null} csrfToken={csrfToken} onCommitted={reloadItems} />
      </div>
      <ItemTable
        companyId={selectedCompany ? selectedCompany.id : null}
        items={items}
        csrfToken={csrfToken}
        onReload={reloadItems}
        onItemRemoved={(itemId) => setItems((current) => current.filter((item) => item.id !== itemId))}
        onStatus={showStatus}
      />
      {loadingItems && <p className="quiet-message" role="status">{t("catalog.loadingItems")}</p>}
      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-modal="true"
        aria-labelledby="delete-company-title"
        aria-describedby="delete-company-description"
        tabIndex={-1}
        onCancel={(event) => {
          event.preventDefault();
          if (!removingCompany) setDeleteDialogOpen(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !removingCompany) setDeleteDialogOpen(false);
        }}
      >
        <div className="confirm-dialog__content">
          <h2 id="delete-company-title">{t("catalog.companySelect.confirmDeleteTitle")}</h2>
          <p id="delete-company-description">
            {selectedCompany && t("catalog.companySelect.confirmDelete", { name: selectedCompany.name })}
          </p>
          {deleteError && <p className="form-alert" role="alert">{displayMessage(locale, deleteError)}</p>}
          <div className="confirm-dialog__actions">
            <Button type="button" variant="secondary" disabled={removingCompany} onClick={() => setDeleteDialogOpen(false)}>
              {t("catalog.companySelect.cancelDelete")}
            </Button>
            <Button type="button" variant="danger" disabled={removingCompany} onClick={() => void deleteSelectedCompany()}>
              {removingCompany ? t("catalog.companySelect.deleting") : t("catalog.companySelect.confirmDeleteAction")}
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
