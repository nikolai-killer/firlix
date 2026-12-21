import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import type { CatalogItem, ImportValues } from "../../api/types";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { createItem, deleteCatalogItem, updateItem } from "./catalogApi";

interface ItemTableProps {
  companyId: string | null;
  items: CatalogItem[];
  csrfToken: string;
  onReload: () => void;
  onItemRemoved: (itemId: string) => void;
  onStatus: (message: LocalizedMessage) => void;
}

const PAGE_SIZE = 10;
const emptyItem: ImportValues = { articleNumber: "", description: "", ean: "", nettoPrice: "" };

function itemValues(item: CatalogItem): ImportValues {
  return {
    articleNumber: item.articleNumber,
    description: item.description,
    ean: item.ean,
    nettoPrice: item.nettoPrice,
  };
}

export function ItemTable({ companyId, items, csrfToken, onReload, onItemRemoved, onStatus }: ItemTableProps) {
  const { locale, t } = useLocale();
  const [newItem, setNewItem] = useState<ImportValues>(emptyItem);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<ImportValues>(emptyItem);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [deleteItem, setDeleteItem] = useState<CatalogItem | null>(null);
  const [deleteError, setDeleteError] = useState<LocalizedMessage | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogWasOpen = useRef(false);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const itemHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (deleteItem) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
      }
      dialog.focus();
    } else if (dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      if (dialogWasOpen.current) {
        if (deleteTriggerRef.current?.isConnected) deleteTriggerRef.current.focus();
        else if (searchInputRef.current?.isConnected) searchInputRef.current.focus();
        else itemHeadingRef.current?.focus();
      }
    }
    dialogWasOpen.current = deleteItem !== null;
  }, [deleteItem]);

  useEffect(() => {
    setSearch("");
    setPage(1);
    setEditingId(null);
  }, [companyId]);

  const activeItems = items.filter((item) => item.isActive);
  const normalizedSearch = search.trim().toLocaleLowerCase(locale);
  const filteredItems = normalizedSearch
    ? activeItems.filter((item) => [item.description, item.articleNumber, item.ean, item.nettoPrice]
      .some((value) => value.toLocaleLowerCase(locale).includes(normalizedSearch)))
    : activeItems;
  const pageCount = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filteredItems.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const firstItem = filteredItems.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const lastItem = Math.min(currentPage * PAGE_SIZE, filteredItems.length);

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
    setError(null);
    try {
      await createItem(companyId, newItem, csrfToken);
      setNewItem(emptyItem);
      setSearch("");
      setPage(1);
      onStatus(catalogMessage("catalog.itemTable.status.added"));
      onReload();
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.itemTable.error.add")
        : catalogMessage("catalog.itemTable.error.add"));
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(itemId: string) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await updateItem(itemId, editValues, csrfToken);
      setEditingId(null);
      onStatus(catalogMessage("catalog.itemTable.status.saved"));
      onReload();
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.itemTable.error.save")
        : catalogMessage("catalog.itemTable.error.save"));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate() {
    if (!deleteItem || saving) return;
    setSaving(true);
    setDeleteError(null);
    setError(null);
    try {
      await deleteCatalogItem(deleteItem.id, csrfToken);
      onItemRemoved(deleteItem.id);
      setDeleteItem(null);
      onStatus(catalogMessage("catalog.itemTable.status.removed"));
      onReload();
    } catch (reason) {
      setDeleteError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "catalog.itemTable.error.remove")
        : catalogMessage("catalog.itemTable.error.remove"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="panel item-management" aria-labelledby="item-management-heading">
        <div className="panel-heading">
          <div>
            <h2 id="item-management-heading" ref={itemHeadingRef} tabIndex={-1}>{t("catalog.itemTable.title")}</h2>
            <p>{t("catalog.itemTable.intro")}</p>
          </div>
          <span className="panel-count">{activeItems.length}</span>
        </div>
        {!companyId ? (
          <p className="empty-state">{t("catalog.itemTable.noCompany")}</p>
        ) : (
          <>
            {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
            {activeItems.length === 0 ? (
              <p className="empty-state">{t("catalog.itemTable.empty")}</p>
            ) : (
              <>
                <div className="item-table-toolbar">
                  <FormField id="article-search" label={t("catalog.itemTable.searchLabel")}>
                    <input
                      ref={searchInputRef}
                      id="article-search"
                      type="search"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(1);
                        setEditingId(null);
                      }}
                      placeholder={t("catalog.itemTable.searchPlaceholder")}
                    />
                  </FormField>
                </div>
                {pageItems.length === 0 ? (
                  <p className="empty-state">{t("catalog.itemTable.noResults")}</p>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <caption className="visually-hidden">{t("catalog.itemTable.caption")}</caption>
                      <thead>
                        <tr>
                          <th scope="col">{t("catalog.itemTable.column.item")}</th>
                          <th scope="col">{t("catalog.itemTable.column.articleNumber")}</th>
                          <th scope="col">{t("catalog.itemTable.column.ean")}</th>
                          <th scope="col">{t("catalog.itemTable.column.netto")}</th>
                          <th scope="col"><span className="visually-hidden">{t("catalog.itemTable.column.actions")}</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageItems.map((item) => editingId === item.id ? (
                          <tr key={item.id}>
                            <td colSpan={5}>
                              <div className="item-edit-form" aria-label={t("catalog.itemTable.edit", { description: item.description })}>
                                <FormField id={`edit-description-${item.id}`} label={t("catalog.itemTable.addDescription")}>
                                  <input id={`edit-description-${item.id}`} value={editValues.description} onChange={(event) => updateEdit("description", event.target.value)} />
                                </FormField>
                                <FormField id={`edit-article-${item.id}`} label={t("catalog.itemTable.addArticleNumber")}>
                                  <input id={`edit-article-${item.id}`} value={editValues.articleNumber} onChange={(event) => updateEdit("articleNumber", event.target.value)} />
                                </FormField>
                                <FormField id={`edit-ean-${item.id}`} label={t("catalog.itemTable.addEan")}>
                                  <input id={`edit-ean-${item.id}`} value={editValues.ean} onChange={(event) => updateEdit("ean", event.target.value)} />
                                </FormField>
                                <FormField id={`edit-price-${item.id}`} label={t("catalog.itemTable.addNetto")}>
                                  <input id={`edit-price-${item.id}`} type="number" min="0" step="0.01" value={editValues.nettoPrice} onChange={(event) => updateEdit("nettoPrice", event.target.value)} />
                                </FormField>
                                <Button type="button" onClick={() => void handleSaveEdit(item.id)} disabled={saving}>{t("catalog.itemTable.save")}</Button>
                                <Button type="button" variant="quiet" onClick={() => setEditingId(null)}>{t("catalog.itemTable.cancel")}</Button>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          <tr key={item.id}>
                            <th scope="row" data-label={t("catalog.itemTable.column.item")}>{item.description}</th>
                            <td data-label={t("catalog.itemTable.column.articleNumber")} className="number-text">{item.articleNumber}</td>
                            <td data-label={t("catalog.itemTable.column.ean")} className="number-text">{item.ean}</td>
                            <td data-label={t("catalog.itemTable.column.netto")} className="number-text">{item.nettoPrice} €</td>
                            <td data-label={t("catalog.itemTable.column.actions")} className="table-actions">
                              <Button
                                type="button"
                                variant="quiet"
                                className="icon-button"
                                aria-label={t("catalog.itemTable.edit", { description: item.description })}
                                title={t("catalog.itemTable.edit", { description: item.description })}
                                onClick={() => { setEditingId(item.id); setEditValues(itemValues(item)); }}
                              >
                                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                  <path d="M12 20h9" />
                                  <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
                                </svg>
                              </Button>
                              {item.isActive && (
                                <Button
                                  type="button"
                                  variant="danger"
                                  className="icon-button"
                                  aria-label={t("catalog.itemTable.remove", { description: item.description })}
                                  title={t("catalog.itemTable.remove", { description: item.description })}
                                  onClick={(event) => {
                                    deleteTriggerRef.current = event.currentTarget;
                                    setDeleteError(null);
                                    setDeleteItem(item);
                                  }}
                                  disabled={saving}
                                >
                                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                    <path d="M3 6h18" />
                                    <path d="M8 6V4h8v2" />
                                    <path d="m19 6-1 14H6L5 6" />
                                    <path d="M10 11v5M14 11v5" />
                                  </svg>
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {filteredItems.length > 0 && (
                  <div className="item-table-footer">
                    <p aria-live="polite">
                      {t("catalog.itemTable.pagination.summary", { start: firstItem, end: lastItem, count: filteredItems.length })}
                    </p>
                    {pageCount > 1 && (
                      <nav className="pagination" aria-label={t("catalog.itemTable.pagination.label")}>
                        <Button type="button" variant="secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
                          {t("catalog.itemTable.pagination.previous")}
                        </Button>
                        <span aria-current="page">
                          {t("catalog.itemTable.pagination.page", { page: currentPage, pages: pageCount })}
                        </span>
                        <Button type="button" variant="secondary" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>
                          {t("catalog.itemTable.pagination.next")}
                        </Button>
                      </nav>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </section>
      {companyId && (
        <section className="panel add-item-panel" aria-labelledby="add-item-heading">
          <div className="panel-heading">
            <div>
              <h2 id="add-item-heading">{t("catalog.itemTable.addSummary")}</h2>
              <p>{t("catalog.itemTable.addIntro")}</p>
            </div>
          </div>
          <form className="stack-form add-item-form" onSubmit={handleAdd}>
            <div className="form-grid form-grid--wide">
              <FormField id="new-article-number" label={t("catalog.itemTable.addArticleNumber")}>
                <input id="new-article-number" name="articleNumber" required value={newItem.articleNumber} onChange={(event) => updateNewItem("articleNumber", event.target.value)} />
              </FormField>
              <FormField id="new-description" label={t("catalog.itemTable.addDescription")}>
                <input id="new-description" name="description" required value={newItem.description} onChange={(event) => updateNewItem("description", event.target.value)} />
              </FormField>
              <FormField id="new-ean" label={t("catalog.itemTable.addEan")}>
                <input id="new-ean" name="ean" required value={newItem.ean} onChange={(event) => updateNewItem("ean", event.target.value)} />
              </FormField>
              <FormField id="new-netto-price" label={t("catalog.itemTable.addNetto")}>
                <input id="new-netto-price" name="nettoPrice" type="number" min="0" step="0.01" required value={newItem.nettoPrice} onChange={(event) => updateNewItem("nettoPrice", event.target.value)} />
              </FormField>
            </div>
            <Button type="submit" disabled={saving}>{saving ? t("catalog.itemTable.adding") : t("catalog.itemTable.add")}</Button>
          </form>
        </section>
      )}
      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-modal="true"
        aria-labelledby="remove-item-title"
        aria-describedby="remove-item-description"
        tabIndex={-1}
        onCancel={(event) => {
          event.preventDefault();
          if (!saving) setDeleteItem(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !saving) setDeleteItem(null);
        }}
      >
        <div className="confirm-dialog__content">
          <h2 id="remove-item-title">{t("catalog.itemTable.confirmRemoveTitle")}</h2>
          <p id="remove-item-description">
            {deleteItem && t("catalog.itemTable.confirmRemoveDescription", { description: deleteItem.description })}
          </p>
          {deleteError && <p className="form-alert" role="alert">{displayMessage(locale, deleteError)}</p>}
          <div className="confirm-dialog__actions">
            <Button type="button" variant="secondary" disabled={saving} onClick={() => setDeleteItem(null)}>
              {t("catalog.itemTable.cancelRemove")}
            </Button>
            <Button type="button" variant="danger" disabled={saving} onClick={() => void handleDeactivate()}>
              {saving ? t("catalog.itemTable.removing") : t("catalog.itemTable.confirmRemoveAction")}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
