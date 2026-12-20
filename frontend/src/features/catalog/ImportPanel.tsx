import { useState, type FormEvent } from "react";
import type { ImportRow } from "../../api/types";
import { ApiError } from "../../api/client";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import type { Locale } from "../../i18n/catalogs";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { commitImport, previewImport } from "./catalogApi";

interface ImportPanelProps {
  companyId: string | null;
  csrfToken: string;
  onCommitted?: () => void;
}

export function ImportPanel({ companyId, csrfToken, onCommitted }: ImportPanelProps) {
  const { locale, t, formatNumber } = useLocale();
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [previewed, setPreviewed] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [status, setStatus] = useState<LocalizedMessage | null>(null);
  const [rowMessageLocale, setRowMessageLocale] = useState<Locale | null>(null);

  async function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!companyId || !file || working) return;
    setWorking(true);
    setError(null);
    setStatus(null);
    setRows([]);
    setRowMessageLocale(null);
    setPreviewed(false);
    const requestLocale = locale;
    try {
      const result = await previewImport(companyId, file, csrfToken);
      setRows(result.rows);
      setRowMessageLocale(requestLocale);
      setPreviewed(true);
      if (!result.rows.length) {
        setError(result.errors?.length
          ? serverMessage(result.errors.join(" "), requestLocale, "catalog.import.emptyFile")
          : catalogMessage("catalog.import.emptyFile"));
      }
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.import.error.preview")
        : catalogMessage("catalog.import.error.preview"));
    } finally {
      setWorking(false);
    }
  }

  async function handleCommit() {
    if (!companyId || !previewed || working) return;
    const validRows = rows.filter((row) => row.valid);
    if (validRows.length === 0) return;
    setWorking(true);
    setError(null);
    setStatus(null);
    const requestLocale = locale;
    try {
      const result = await commitImport(companyId, validRows, csrfToken);
      if (Array.isArray(result.rows)) {
        setRows(result.rows);
        setRowMessageLocale(requestLocale);
      }
      const imported = result.importedCount ?? validRows.length;
      const rejected = result.rejectedCount ?? Math.max(0, rows.length - imported);
      const rejectedPart = rejected > 0
        ? t(rejected === 1 ? "catalog.import.status.rejectedPart.one" : "catalog.import.status.rejectedPart.other", {
            rejected: formatNumber(rejected),
          })
        : "";
      setStatus(catalogMessage(imported === 1 ? "catalog.import.status.imported.one" : "catalog.import.status.imported.other", {
        imported: formatNumber(imported),
        rejectedPart,
      }));
      onCommitted?.();
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.import.error.commit")
        : catalogMessage("catalog.import.error.commit"));
    } finally {
      setWorking(false);
    }
  }

  const validCount = rows.filter((row) => row.valid).length;
  const rowCount = formatNumber(rows.length);
  const readyCount = formatNumber(validCount);

  return (
    <section className="panel import-panel" aria-labelledby="import-panel-heading">
      <div className="panel-heading">
        <div>
          <h2 id="import-panel-heading">{t("catalog.import.title")}</h2>
          <p>{t("catalog.import.intro")}</p>
        </div>
      </div>
      {!companyId && <p className="empty-state">{t("catalog.import.noCompany")}</p>}
      <form className="import-form" onSubmit={handlePreview}>
        <FormField
          id="supplier-file"
          label={t("catalog.import.file")}
          hint={t("catalog.import.fileHint")}
          action={(
            <Button type="submit" variant="secondary" disabled={!companyId || !file || working}>
              {working && !previewed ? t("catalog.import.previewing") : t("catalog.import.preview")}
            </Button>
          )}
        >
          <input
            accept=".csv,.txt,text/csv,text/plain"
            disabled={!companyId || working}
            id="supplier-file"
            name="file"
            type="file"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setRows([]);
              setRowMessageLocale(null);
              setPreviewed(false);
              setError(null);
              setStatus(null);
            }}
          />
        </FormField>
      </form>
      {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
      {status && <p className="inline-success" role="status" aria-live="polite">{displayMessage(locale, status)}</p>}
      {previewed && (
        <div className="import-results">
          <div className="import-results__heading">
            <p role="status">{t("catalog.import.rowsChecked", { rows: rowCount, ready: readyCount })}</p>
            <Button type="button" onClick={() => void handleCommit()} disabled={validCount === 0 || working}>
              {working ? t("catalog.import.importing") : t(validCount === 1 ? "catalog.import.importValidRows.one" : "catalog.import.importValidRows.other", { count: validCount })}
            </Button>
          </div>
          <div className="table-wrap">
            <table>
              <caption className="visually-hidden">{t("catalog.import.tableCaption")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("catalog.import.line")}</th>
                  <th scope="col">{t("catalog.itemTable.column.articleNumber")}</th>
                  <th scope="col">{t("catalog.itemTable.column.item")}</th>
                  <th scope="col">{t("catalog.itemTable.column.ean")}</th>
                  <th scope="col">{t("catalog.itemTable.column.netto")}</th>
                  <th scope="col">{t("catalog.import.result.ready")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.lineNumber}>
                    <td data-label={t("catalog.import.line")}>{row.lineNumber}</td>
                    <td data-label={t("catalog.itemTable.column.articleNumber")} className="number-text">{row.values.articleNumber}</td>
                    <td data-label={t("catalog.itemTable.column.item")}>{row.values.description}</td>
                    <td data-label={t("catalog.itemTable.column.ean")} className="number-text">{row.values.ean}</td>
                    <td data-label={t("catalog.itemTable.column.netto")} className="number-text">{row.values.nettoPrice}</td>
                    <td data-label={t("catalog.import.result.ready")}>
                      {row.valid ? <span className="result-label result-label--valid">{t(row.outcome === "imported" ? "catalog.import.result.imported" : "catalog.import.result.ready")}</span> : (
                        <div className="row-errors">
                          <span className="result-label result-label--invalid">{t("catalog.import.result.rejected")}</span>
                          <ul>{(rowMessageLocale !== null && rowMessageLocale !== locale
                            ? [t("catalog.import.reasonLocaleChanged")]
                            : row.errors).map((message, index) => <li key={`${row.lineNumber}-${index}`}>{message}</li>)}</ul>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
