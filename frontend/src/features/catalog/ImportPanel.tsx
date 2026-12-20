import { useState, type FormEvent } from "react";
import type { ImportRow } from "../../api/types";
import { ApiError } from "../../api/client";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { commitImport, previewImport } from "./catalogApi";

interface ImportPanelProps {
  companyId: string | null;
  csrfToken: string;
  onCommitted?: () => void;
}

export function ImportPanel({ companyId, csrfToken, onCommitted }: ImportPanelProps) {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [previewed, setPreviewed] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!companyId || !file || working) return;
    setWorking(true);
    setError("");
    setStatus("");
    setRows([]);
    setPreviewed(false);
    try {
      const result = await previewImport(companyId, file, csrfToken);
      setRows(result.rows);
      setPreviewed(true);
      if (!result.rows.length) {
        setError(result.errors?.join(" ") || "The file did not contain any data rows to preview.");
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The file could not be previewed.");
    } finally {
      setWorking(false);
    }
  }

  async function handleCommit() {
    if (!companyId || !previewed || working) return;
    const validRows = rows.filter((row) => row.valid);
    if (validRows.length === 0) return;
    setWorking(true);
    setError("");
    setStatus("");
    try {
      const result = await commitImport(companyId, validRows, csrfToken);
      if (Array.isArray(result.rows)) setRows(result.rows);
      const imported = result.importedCount ?? validRows.length;
      const rejected = result.rejectedCount ?? Math.max(0, rows.length - imported);
      const importedLabel = `${imported} ${imported === 1 ? "item" : "items"} imported`;
      const rejectedLabel = rejected > 0 ? `; ${rejected} ${rejected === 1 ? "row" : "rows"} rejected` : "";
      setStatus(`${importedLabel}${rejectedLabel}.`);
      onCommitted?.();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The import could not be committed.");
    } finally {
      setWorking(false);
    }
  }

  const validCount = rows.filter((row) => row.valid).length;

  return (
    <section className="panel import-panel" aria-labelledby="import-panel-heading">
      <div className="panel-heading">
        <div>
          <h2 id="import-panel-heading">Import supplier file</h2>
          <p>Preview the semicolon-delimited file before it changes the catalog.</p>
        </div>
      </div>
      {!companyId && <p className="empty-state">Choose a company before importing a file.</p>}
      <form className="import-form" onSubmit={handlePreview}>
        <FormField id="supplier-file" label="Supplier file" hint="Expected columns: Artikelnummer; Artikelbezeichnung; EAN; Netto.">
          <input
            accept=".csv,.txt,text/csv,text/plain"
            disabled={!companyId || working}
            id="supplier-file"
            name="file"
            type="file"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setRows([]);
              setPreviewed(false);
              setError("");
              setStatus("");
            }}
          />
        </FormField>
        <Button type="submit" variant="secondary" disabled={!companyId || !file || working}>
          {working && !previewed ? "Checking file…" : "Preview import"}
        </Button>
      </form>
      {error && <p className="form-alert" role="alert">{error}</p>}
      {status && <p className="inline-success" role="status" aria-live="polite">{status}</p>}
      {previewed && (
        <div className="import-results">
          <div className="import-results__heading">
            <p role="status">{rows.length} {rows.length === 1 ? "row" : "rows"} checked · {validCount} ready</p>
            <Button type="button" onClick={() => void handleCommit()} disabled={validCount === 0 || working}>
              {working ? "Importing…" : `Import ${validCount} valid ${validCount === 1 ? "row" : "rows"}`}
            </Button>
          </div>
          <div className="table-wrap">
            <table>
              <caption className="visually-hidden">Supplier import preview and row validation outcomes</caption>
              <thead><tr><th scope="col">Line</th><th scope="col">Article no.</th><th scope="col">Description</th><th scope="col">EAN</th><th scope="col">Netto</th><th scope="col">Result</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.lineNumber}>
                    <td data-label="Line">{row.lineNumber}</td>
                    <td data-label="Article no." className="number-text">{row.values.articleNumber}</td>
                    <td data-label="Description">{row.values.description}</td>
                    <td data-label="EAN" className="number-text">{row.values.ean}</td>
                    <td data-label="Netto" className="number-text">{row.values.nettoPrice}</td>
                    <td data-label="Result">
                      {row.valid ? <span className="result-label result-label--valid">{row.outcome ?? "Ready"}</span> : (
                        <div className="row-errors">
                          <span className="result-label result-label--invalid">Rejected</span>
                          <ul>{row.errors.map((message, index) => <li key={`${row.lineNumber}-${index}`}>{message}</li>)}</ul>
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
