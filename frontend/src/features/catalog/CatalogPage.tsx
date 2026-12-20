import { useCallback, useEffect, useMemo, useState } from "react";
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

export function CatalogPage({ csrfToken }: CatalogPageProps) {
  const { locale, t } = useLocale();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [removingCompany, setRemovingCompany] = useState(false);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [status, setStatus] = useState<LocalizedMessage | null>(null);
  const selectedCompany = useMemo(
    () => companies.find((company) => company.id === selectedCompanyId) ?? null,
    [companies, selectedCompanyId],
  );

  useEffect(() => {
    let active = true;
    listCompanies()
      .then((result) => {
        if (!active) return;
        const list = result;
        setCompanies(list);
        setSelectedCompanyId(list.find((company) => company.isActive)?.id ?? list[0]?.id ?? null);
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
    if (!window.confirm(t("catalog.companySelect.confirmDelete", { name: company.name }))) return;

    const nextCompany = companies.find((item) => item.id !== company.id && item.isActive)
      ?? companies.find((item) => item.id !== company.id)
      ?? null;
    setRemovingCompany(true);
    setError(null);
    setStatus(null);
    try {
      await deleteCompany(company.id, csrfToken);
      setCompanies((current) => current.filter((item) => item.id !== company.id));
      setSelectedCompanyId((current) => current === company.id ? nextCompany?.id ?? null : current);
      setStatus(catalogMessage("catalog.status.companyDeleted"));
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.error.deleteCompany")
        : catalogMessage("catalog.error.deleteCompany"));
    } finally {
      setRemovingCompany(false);
    }
  }

  function handleCompanySaved(company: Company, created: boolean) {
    setCompanies((current) => {
      const exists = current.some((item) => item.id === company.id);
      return exists ? current.map((item) => item.id === company.id ? company : item) : [company, ...current];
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
            id="company-select"
            name="company"
            value={selectedCompanyId ?? ""}
            disabled={loadingCompanies || companies.length === 0}
            onChange={(event) => {
              setSelectedCompanyId(event.target.value || null);
              setStatus(null);
              setError(null);
            }}
          >
            {companies.length === 0 && <option value="">{t("catalog.companySelect.empty")}</option>}
            {companies.map((company) => (
              <option key={company.id} value={company.id}>{company.name}{company.isActive ? "" : t("catalog.companySelect.inactiveSuffix")}</option>
            ))}
          </select>
        </FormField>
        {selectedCompany && (
          <Button type="button" variant="danger" disabled={removingCompany} onClick={() => void deleteSelectedCompany()}>
            {t("catalog.companySelect.delete", { name: selectedCompany.name })}
          </Button>
        )}
      </div>
      {loadingCompanies && <p className="quiet-message" role="status">{t("catalog.loadingCompanies")}</p>}
      <div className="catalog-management-grid">
        <CompanyForm company={selectedCompany} csrfToken={csrfToken} onSaved={handleCompanySaved} />
        <ImportPanel companyId={selectedCompany?.isActive ? selectedCompany.id : null} csrfToken={csrfToken} onCommitted={reloadItems} />
      </div>
      <ItemTable
        companyId={selectedCompany?.isActive ? selectedCompany.id : null}
        items={items}
        csrfToken={csrfToken}
        onReload={reloadItems}
        onStatus={showStatus}
      />
      {loadingItems && <p className="quiet-message" role="status">{t("catalog.loadingItems")}</p>}
    </div>
  );
}
