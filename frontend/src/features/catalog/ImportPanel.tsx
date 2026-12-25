import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../api/client";
import type { ImportRow } from "../../api/types";
import { Button } from "../../components/Button";
import type { Locale } from "../../i18n/catalogs";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { commitImport, previewImport } from "./catalogApi";

export interface ImportSummary {
  imported: number;
  rejected: number;
}

interface ImportPanelProps {
  companyId: string;
  csrfToken: string;
  onImportResult: (summary: ImportSummary | null) => void;
}

interface PreviewRow extends ImportRow {
  reasonLocale: Locale;
}

export function ImportPanel({ companyId, csrfToken, onImportResult }: ImportPanelProps) {
  const { locale, t, formatNumber } = useLocale();
  const pickerRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [previewEanOverlapCount, setPreviewEanOverlapCount] = useState<number>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const previewOpen = rows !== null;
  const rejectedRows = rows?.filter((row) => !row.valid) ?? [];
  const readyCount = (rows?.length ?? 0) - rejectedRows.length;
  const eanOverlapCount = readyCount === 0 ? 0 : previewEanOverlapCount;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!previewOpen || !dialog) return;
    const trigger = triggerRef.current;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    titleRef.current?.focus();
    return () => {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      if (trigger?.isConnected) trigger.focus();
    };
  }, [previewOpen]);

  function dismissPreview() {
    if (pending) return;
    setRows(null);
    setError(null);
  }

  async function handlePreview(file: File) {
    if (pending) return;
    setPending(true);
    setError(null);
    onImportResult(null);
    try {
      const result = await previewImport(companyId, file, csrfToken);
      if (result.rows.length > 0) {
        setPreviewEanOverlapCount(result.eanOverlapCount);
        setRows(result.rows.map((row) => ({ ...row, reasonLocale: locale })));
      } else {
        setError(result.errors?.length
          ? serverMessage(result.errors.join(" "), locale, "catalog.import.emptyFile")
          : catalogMessage("catalog.import.emptyFile"));
      }
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.import.error.preview")
        : catalogMessage("catalog.import.error.preview"));
    } finally {
      setPending(false);
    }
  }

  async function handleCommit() {
    if (!rows || pending || readyCount === 0) return;
    const validRows = rows.filter((row) => row.valid);
    setPending(true);
    setError(null);
    try {
      const result = await commitImport(companyId, validRows, csrfToken);
      const imported = result.importedCount ?? result.rows?.filter((row) => row.valid).length ?? validRows.length;
      if (imported === 0) {
        const failures = new Map(result.rows?.map((row) => [row.lineNumber, row.errors]));
        setRows(rows.map((row) => row.valid
          ? { ...row, valid: false, errors: failures.get(row.lineNumber) ?? [], reasonLocale: locale }
          : row));
        setError(result.errors?.length
          ? serverMessage(result.errors.join(" "), locale, "catalog.import.noneImported")
          : catalogMessage("catalog.import.noneImported"));
        return;
      }

      const previewRejected = rows.length - validRows.length;
      const commitRejected = result.rejectedCount ?? (validRows.length - imported);
      setRows(null);
      onImportResult({ imported, rejected: previewRejected + commitRejected });
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.import.error.commit")
        : catalogMessage("catalog.import.error.commit"));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="panel import-panel" aria-labelledby="import-panel-heading">
      <h2 id="import-panel-heading">{t("catalog.import.title")}</h2>
      <Button
        ref={triggerRef}
        type="button"
        variant="secondary"
        aria-haspopup="dialog"
        disabled={pending && !previewOpen}
        onClick={() => pickerRef.current?.click()}
      >
        {t(pending && !previewOpen ? "catalog.import.previewing" : "catalog.import.pickFile")}
      </Button>
      <input
        ref={pickerRef}
        aria-label={t("catalog.import.file")}
        accept=".csv,.txt,text/csv,text/plain"
        type="file"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void handlePreview(file);
        }}
      />
      {!previewOpen && error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
      <dialog
        ref={dialogRef}
        className="confirm-dialog supplier-import-dialog"
        aria-modal="true"
        aria-labelledby="supplier-import-title"
        onCancel={(event) => {
          event.preventDefault();
          dismissPreview();
        }}
      >
        {rows && (
          <div className="confirm-dialog__content import-results">
            <header>
              <h2 ref={titleRef} id="supplier-import-title" tabIndex={-1}>{t("catalog.import.preview")}</h2>
              <div role="status">
                <p className="import-results__summary">{t("catalog.import.rowsChecked", {
                  rows: formatNumber(rows.length),
                  ready: formatNumber(readyCount),
                })}</p>
                {eanOverlapCount !== undefined && (
                  <p className="import-results__summary">
                    {t(eanOverlapCount === 1 ? "catalog.import.eanOverlap.one" : "catalog.import.eanOverlap.other", {
                      count: formatNumber(eanOverlapCount),
                    })}
                  </p>
                )}
              </div>
              {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
            </header>
            {rejectedRows.length > 0 && (
              <div className="table-wrap" role="region" aria-label={t("catalog.import.tableCaption")} tabIndex={0}>
                <table>
                  <caption className="visually-hidden">{t("catalog.import.tableCaption")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("catalog.import.line")}</th>
                      <th scope="col">{t("catalog.itemTable.column.articleNumber")}</th>
                      <th scope="col">{t("catalog.itemTable.column.item")}</th>
                      <th scope="col">{t("catalog.itemTable.column.ean")}</th>
                      <th scope="col">{t("catalog.itemTable.column.netto")}</th>
                      <th scope="col">{t("catalog.import.result.column")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rejectedRows.map((row) => (
                      <tr key={row.lineNumber}>
                        <td data-label={t("catalog.import.line")}>{row.lineNumber}</td>
                        <td data-label={t("catalog.itemTable.column.articleNumber")} className="number-text">{row.values.articleNumber}</td>
                        <td data-label={t("catalog.itemTable.column.item")}>{row.values.description}</td>
                        <td data-label={t("catalog.itemTable.column.ean")} className="number-text">{row.values.ean}</td>
                        <td data-label={t("catalog.itemTable.column.netto")} className="number-text">{row.values.nettoPrice}</td>
                        <td data-label={t("catalog.import.result.column")}>
                          <div className="row-errors">
                            <span className="result-label result-label--invalid">{t("catalog.import.result.rejected")}</span>
                            {row.errors.length > 0 && <ul>{(row.reasonLocale !== locale
                              ? [t("catalog.import.reasonLocaleChanged")]
                              : row.errors).map((message, index) => <li key={index}>{message}</li>)}</ul>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="confirm-dialog__actions">
              <Button type="button" variant="secondary" onClick={dismissPreview} disabled={pending}>
                {t("catalog.import.cancel")}
              </Button>
              <Button type="button" onClick={() => void handleCommit()} disabled={readyCount === 0 || pending}>
                {t(pending ? "catalog.import.importing" : "catalog.import.confirm")}
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
