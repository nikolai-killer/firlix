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
  defaultPriority?: string;
  onSaved: (company: Company, created: boolean) => void;
  onCancel?: () => void;
}

function isValidPriorityValue(value: string) {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return false;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0;
}

export function CompanyForm({ company, csrfToken, defaultPriority = "1", onSaved, onCancel }: CompanyFormProps) {
  const { locale, t, formatNumber } = useLocale();
  const [name, setName] = useState(company?.name ?? "");
  const [discountPercent, setDiscountPercent] = useState(company ? String(company.discountPercent) : "0");
  const [priorityDraft, setPriorityDraft] = useState<string | null>(null);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [saving, setSaving] = useState(false);
  // Keep all stored fractional digits without displaying insignificant zero padding.
  const priority = priorityDraft ?? (company
    ? formatNumber(company.priority, { useGrouping: false, maximumFractionDigits: 4 })
    : defaultPriority);

  useEffect(() => {
    setName(company?.name ?? "");
    setDiscountPercent(company ? String(company.discountPercent) : "0");
    setPriorityDraft(null);
    setError(null);
  }, [company?.id, company?.name, company?.discountPercent, company?.priority, defaultPriority]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    const discount = Number(discountPercent);
    const priorityValue = priority.trim().replace(",", ".");
    if (!cleanName) {
      setError(catalogMessage("catalog.companyForm.error.name"));
      return;
    }
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
      setError(catalogMessage("catalog.companyForm.error.discount"));
      return;
    }
    if (!isValidPriorityValue(priorityValue)) {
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
        priority: priorityValue,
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
          <h2 id="company-form-heading">{company ? t("catalog.companyForm.existingTitle") : t("catalog.companyForm.newTitle")}</h2>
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
              type="text"
              inputMode="decimal"
              required
              value={priority}
              onChange={(event) => setPriorityDraft(event.target.value)}
            />
          </FormField>
        </div>
        {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
        {onCancel ? (
          <div className="company-form__actions">
            <Button type="submit" disabled={saving}>{saving ? t("catalog.companyForm.save") : t("catalog.companyForm.create")}</Button>
            <Button type="button" variant="secondary" disabled={saving} onClick={onCancel}>{t("catalog.companyForm.cancel")}</Button>
          </div>
        ) : (
          <Button type="submit" disabled={saving}>{saving ? t("catalog.companyForm.save") : company ? t("catalog.companyForm.save") : t("catalog.companyForm.create")}</Button>
        )}
      </form>
    </section>
  );
}
