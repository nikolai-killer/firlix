import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import type { Company } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { saveCompany } from "./catalogApi";

interface CompanyFormProps {
  company: Company | null;
  csrfToken: string;
  onSaved: (company: Company, created: boolean) => void;
}

function titleForCompany(company: Company | null, t: ReturnType<typeof useLocale>["t"]) {
  return company ? t("catalog.companyForm.existingTitle") : t("catalog.companyForm.newTitle");
}

export function CompanyForm({ company, csrfToken, onSaved }: CompanyFormProps) {
  const { locale, t } = useLocale();
  const [name, setName] = useState(company?.name ?? "");
  const [discountPercent, setDiscountPercent] = useState(company ? String(company.discountPercent) : "0");
  const [priority, setPriority] = useState(company ? String(company.priority) : "1");
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(company?.name ?? "");
    setDiscountPercent(company ? String(company.discountPercent) : "0");
    setPriority(company ? String(company.priority) : "1");
    setError(null);
  }, [company?.id, company?.name, company?.discountPercent, company?.priority]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    const discount = Number(discountPercent);
    const order = Number(priority);
    if (!cleanName) {
      setError(catalogMessage("catalog.companyForm.error.name"));
      return;
    }
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
      setError(catalogMessage("catalog.companyForm.error.discount"));
      return;
    }
    if (!Number.isFinite(order) || order <= 0 || Math.floor(order * 100) !== order * 100) {
      setError(catalogMessage("catalog.companyForm.error.priority"));
      return;
    }
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      const saved = await saveCompany(company?.id ?? null, {
        name: cleanName,
        discountPercent: discountPercent.trim(),
        priority: priority.trim(),
      }, csrfToken);
      onSaved(saved, !company);
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.companyForm.error.generic")
        : catalogMessage("catalog.companyForm.error.generic"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel company-form-panel" aria-labelledby="company-form-heading">
      <div className="panel-heading">
        <div>
          <h2 id="company-form-heading">{titleForCompany(company, t)}</h2>
          <p>{company ? t("catalog.companyForm.existingIntro") : t("catalog.companyForm.newIntro")}</p>
        </div>
      </div>
      <form className="stack-form" onSubmit={handleSubmit}>
        <FormField id="company-name" label={t("catalog.companyForm.name")}>
          <input id="company-name" name="companyName" required value={name} onChange={(event) => setName(event.target.value)} />
        </FormField>
        <div className="form-grid">
          <FormField id="discount-percent" label={t("catalog.companyForm.discount")} hint={t("catalog.companyForm.discountHint")}>
            <input
              id="discount-percent"
              name="discountPercent"
              type="number"
              min="0"
              max="100"
              step="any"
              required
              value={discountPercent}
              onChange={(event) => setDiscountPercent(event.target.value)}
            />
          </FormField>
          <FormField id="company-priority" label={t("catalog.companyForm.priority")} hint={t("catalog.companyForm.priorityHint")}>
            <input
              id="company-priority"
              name="priority"
              type="number"
              step="any"
              required
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            />
          </FormField>
        </div>
        {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
        <Button type="submit" disabled={saving}>{saving ? t("catalog.companyForm.save") : company ? t("catalog.companyForm.save") : t("catalog.companyForm.create")}</Button>
      </form>
    </section>
  );
}
