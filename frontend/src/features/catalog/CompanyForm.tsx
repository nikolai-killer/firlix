import { useEffect, useState, type FormEvent } from "react";
import type { Company } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { saveCompany } from "./catalogApi";

interface CompanyFormProps {
  company: Company | null;
  csrfToken: string;
  onSaved: (company: Company, created: boolean) => void;
}

export function CompanyForm({ company, csrfToken, onSaved }: CompanyFormProps) {
  const [name, setName] = useState(company?.name ?? "");
  const [discountPercent, setDiscountPercent] = useState(company ? String(company.discountPercent) : "0");
  const [priority, setPriority] = useState(company ? String(company.priority) : "0");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(company?.name ?? "");
    setDiscountPercent(company ? String(company.discountPercent) : "0");
    setPriority(company ? String(company.priority) : "0");
    setError("");
  }, [company?.id, company?.name, company?.discountPercent, company?.priority]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    const discount = Number(discountPercent);
    const order = Number(priority);
    if (!cleanName) {
      setError("Enter a company name.");
      return;
    }
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
      setError("Discount must be a number from 0 to 100.");
      return;
    }
    if (!Number.isFinite(order)) {
      setError("Priority must be a finite number.");
      return;
    }
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      const saved = await saveCompany(company?.id ?? null, {
        name: cleanName,
        discountPercent: discountPercent.trim(),
        priority: priority.trim(),
      }, csrfToken);
      onSaved(saved, !company);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Company details could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel company-form-panel" aria-labelledby="company-form-heading">
      <div className="panel-heading">
        <div>
          <h2 id="company-form-heading">{company ? "Company terms" : "Add a company"}</h2>
          <p>{company ? "Changes apply to future scans only." : "Set supplier terms before adding catalog items."}</p>
        </div>
      </div>
      <form className="stack-form" onSubmit={handleSubmit}>
        <FormField id="company-name" label="Company name">
          <input id="company-name" name="companyName" required value={name} onChange={(event) => setName(event.target.value)} />
        </FormField>
        <div className="form-grid">
          <FormField id="discount-percent" label="Discount (%)" hint="From 0 to 100.">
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
          <FormField id="company-priority" label="Priority" hint="Lower numbers are preferred.">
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
        {error && <p className="form-alert" role="alert">{error}</p>}
        <Button type="submit" disabled={saving}>{saving ? "Saving company…" : company ? "Save company" : "Create company"}</Button>
      </form>
    </section>
  );
}
