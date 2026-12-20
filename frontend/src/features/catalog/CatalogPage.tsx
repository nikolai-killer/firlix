import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError } from "../../api/client";
import type { CatalogItem, Company } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { CompanyForm } from "./CompanyForm";
import { deactivateCompany, listCompanies, listCompanyItems } from "./catalogApi";
import { ImportPanel } from "./ImportPanel";
import { ItemTable } from "./ItemTable";

interface CatalogPageProps {
  csrfToken: string;
}

export function CatalogPage({ csrfToken }: CatalogPageProps) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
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
        if (active) setError(reason instanceof ApiError ? reason.message : "Companies could not be loaded.");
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
        if (active) setError(reason instanceof ApiError ? reason.message : "Company items could not be loaded.");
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
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Company items could not be loaded."));
  }, [selectedCompanyId]);

  async function removeCompany() {
    if (!selectedCompany || !selectedCompany.isActive) return;
    try {
      await deactivateCompany(selectedCompany.id, csrfToken);
      setCompanies((current) => current.map((company) => company.id === selectedCompany.id ? { ...company, isActive: false } : company));
      setStatus("Company removed from future scans. Existing session history is unchanged.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The company could not be removed.");
    }
  }

  function handleCompanySaved(company: Company, created: boolean) {
    setCompanies((current) => {
      const exists = current.some((item) => item.id === company.id);
      return exists ? current.map((item) => item.id === company.id ? company : item) : [company, ...current];
    });
    if (created) setSelectedCompanyId(company.id);
    setStatus(created ? "Company created." : "Company details saved. Changes apply to future scans.");
    setError("");
  }

  function showStatus(message: string) {
    setStatus(message);
    setError("");
  }

  return (
    <div className="catalog-page">
      <header className="page-heading">
        <div>
          <h1>Supplier catalog</h1>
          <p>Manage company terms and the item records used for future barcode scans.</p>
        </div>
      </header>
      {error && <p className="form-alert" role="alert">{error}</p>}
      {status && <p className="inline-success" role="status" aria-live="polite">{status}</p>}
      <div className="catalog-company-picker panel">
        <FormField id="company-select" label="Company">
          <select
            id="company-select"
            name="company"
            value={selectedCompanyId ?? ""}
            disabled={loadingCompanies || companies.length === 0}
            onChange={(event) => {
              setSelectedCompanyId(event.target.value || null);
              setStatus("");
              setError("");
            }}
          >
            {companies.length === 0 && <option value="">No companies yet</option>}
            {companies.map((company) => (
              <option key={company.id} value={company.id}>{company.name}{company.isActive ? "" : " (inactive)"}</option>
            ))}
          </select>
        </FormField>
        {selectedCompany?.isActive && (
          <Button type="button" variant="danger" onClick={() => void removeCompany()}>
            Remove {selectedCompany.name} from future scans
          </Button>
        )}
      </div>
      {loadingCompanies && <p className="quiet-message" role="status">Loading companies…</p>}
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
      {loadingItems && <p className="quiet-message" role="status">Loading company items…</p>}
    </div>
  );
}
