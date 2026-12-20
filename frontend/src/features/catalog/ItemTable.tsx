import { useState, type FormEvent } from "react";
import type { CatalogItem, ImportValues } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { createItem, deactivateItem, updateItem } from "./catalogApi";

interface ItemTableProps {
  companyId: string | null;
  items: CatalogItem[];
  csrfToken: string;
  onReload: () => void;
  onStatus: (message: string) => void;
}

const emptyItem: ImportValues = { articleNumber: "", description: "", ean: "", nettoPrice: "" };

function itemValues(item: CatalogItem): ImportValues {
  return {
    articleNumber: item.articleNumber,
    description: item.description,
    ean: item.ean,
    nettoPrice: item.nettoPrice,
  };
}

export function ItemTable({ companyId, items, csrfToken, onReload, onStatus }: ItemTableProps) {
  const [newItem, setNewItem] = useState<ImportValues>(emptyItem);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<ImportValues>(emptyItem);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function updateNewItem(field: keyof ImportValues, value: string) {
    setNewItem((current) => ({ ...current, [field]: value }));
  }

  function updateEdit(field: keyof ImportValues, value: string) {
    setEditValues((current) => ({ ...current, [field]: value }));
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!companyId || saving) return;
    setSaving(true);
    setError("");
    try {
      await createItem(companyId, newItem, csrfToken);
      setNewItem(emptyItem);
      onStatus("Item added to the company catalog.");
      onReload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The item could not be added.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(itemId: string) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await updateItem(itemId, editValues, csrfToken);
      setEditingId(null);
      onStatus("Item details saved for future scans.");
      onReload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The item could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(item: CatalogItem) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await deactivateItem(item.id, csrfToken);
      onStatus("Item removed from future scans. Existing session history is unchanged.");
      onReload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The item could not be removed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel item-management" aria-labelledby="item-management-heading">
      <div className="panel-heading">
        <div>
          <h2 id="item-management-heading">Company items</h2>
          <p>Article numbers and EANs stay as text so leading zeroes are preserved.</p>
        </div>
        <span className="panel-count">{items.length}</span>
      </div>
      {!companyId ? (
        <p className="empty-state">Choose a company to manage its items.</p>
      ) : (
        <>
          {error && <p className="form-alert" role="alert">{error}</p>}
          {items.length === 0 && <p className="empty-state">No catalog items for this company yet.</p>}
          {items.length > 0 && (
            <div className="table-wrap">
              <table>
                <caption className="visually-hidden">Items belonging to the selected company</caption>
                <thead><tr><th scope="col">Item</th><th scope="col">Article no.</th><th scope="col">EAN</th><th scope="col">Netto</th><th scope="col">State</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
                <tbody>
                  {items.map((item) => editingId === item.id ? (
                    <tr key={item.id}>
                      <td colSpan={6}>
                        <div className="item-edit-form" aria-label={`Edit ${item.description}`}>
                          <FormField id={`edit-description-${item.id}`} label="Description">
                            <input id={`edit-description-${item.id}`} value={editValues.description} onChange={(event) => updateEdit("description", event.target.value)} />
                          </FormField>
                          <FormField id={`edit-article-${item.id}`} label="Article number">
                            <input id={`edit-article-${item.id}`} value={editValues.articleNumber} onChange={(event) => updateEdit("articleNumber", event.target.value)} />
                          </FormField>
                          <FormField id={`edit-ean-${item.id}`} label="EAN">
                            <input id={`edit-ean-${item.id}`} value={editValues.ean} onChange={(event) => updateEdit("ean", event.target.value)} />
                          </FormField>
                          <FormField id={`edit-price-${item.id}`} label="Netto price (€)">
                            <input id={`edit-price-${item.id}`} type="number" min="0" step="0.01" value={editValues.nettoPrice} onChange={(event) => updateEdit("nettoPrice", event.target.value)} />
                          </FormField>
                          <Button type="button" onClick={() => void handleSaveEdit(item.id)} disabled={saving}>Save item</Button>
                          <Button type="button" variant="quiet" onClick={() => setEditingId(null)}>Cancel edit</Button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    <tr key={item.id}>
                      <th scope="row" data-label="Item">{item.description}</th>
                      <td data-label="Article no." className="number-text">{item.articleNumber}</td>
                      <td data-label="EAN" className="number-text">{item.ean}</td>
                      <td data-label="Netto" className="number-text">{item.nettoPrice} €</td>
                      <td data-label="State">{item.isActive ? "Active" : "Inactive"}</td>
                      <td data-label="Actions" className="table-actions">
                        <Button type="button" variant="quiet" onClick={() => { setEditingId(item.id); setEditValues(itemValues(item)); }}>
                          Edit {item.description}
                        </Button>
                        {item.isActive && (
                          <Button type="button" variant="danger" onClick={() => void handleDeactivate(item)} disabled={saving}>
                            Remove {item.description}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <details className="add-item-details">
            <summary>Add an item</summary>
            <form className="stack-form add-item-form" onSubmit={handleAdd}>
              <div className="form-grid form-grid--wide">
                <FormField id="new-article-number" label="Article number">
                  <input id="new-article-number" name="articleNumber" required value={newItem.articleNumber} onChange={(event) => updateNewItem("articleNumber", event.target.value)} />
                </FormField>
                <FormField id="new-description" label="Description">
                  <input id="new-description" name="description" required value={newItem.description} onChange={(event) => updateNewItem("description", event.target.value)} />
                </FormField>
                <FormField id="new-ean" label="EAN">
                  <input id="new-ean" name="ean" required value={newItem.ean} onChange={(event) => updateNewItem("ean", event.target.value)} />
                </FormField>
                <FormField id="new-netto-price" label="Netto price (€)">
                  <input id="new-netto-price" name="nettoPrice" type="number" min="0" step="0.01" required value={newItem.nettoPrice} onChange={(event) => updateNewItem("nettoPrice", event.target.value)} />
                </FormField>
              </div>
              <Button type="submit" disabled={saving}>{saving ? "Adding item…" : "Add item"}</Button>
            </form>
          </details>
        </>
      )}
    </section>
  );
}
