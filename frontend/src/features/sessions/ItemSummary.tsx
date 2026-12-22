import type { ItemSummaryRecord } from "../../api/types";
import { TableDeleteButton } from "../../components/TableDeleteButton";
import { useLocale } from "../../i18n/LocaleContext";

interface ItemSummaryProps {
  items: ItemSummaryRecord[];
  view?: "scan" | "review";
  onCorrectCount?: (item: ItemSummaryRecord, trigger: HTMLButtonElement) => void;
}

function compareAlphabetically(left: ItemSummaryRecord, right: ItemSummaryRecord): number {
  return left.description.localeCompare(right.description, undefined, { sensitivity: "base" });
}

function sortedItems(items: ItemSummaryRecord[], order: "recent" | "alphabetical"): ItemSummaryRecord[] {
  return [...items].sort((left, right) => {
    if (order === "recent") {
      const leftTime = left.latestScanAt ? Date.parse(left.latestScanAt) : Number.NaN;
      const rightTime = right.latestScanAt ? Date.parse(right.latestScanAt) : Number.NaN;
      if (Number.isFinite(leftTime) && Number.isFinite(rightTime) && leftTime !== rightTime) {
        return rightTime - leftTime;
      }
    }
    return compareAlphabetically(left, right);
  });
}

export function ItemSummary({ items, view = "review", onCorrectCount }: ItemSummaryProps) {
  const { t, formatNumber } = useLocale();
  const isScanView = view === "scan";
  const ordered = sortedItems(items, isScanView ? "recent" : "alphabetical");
  const itemCount = `${formatNumber(ordered.length)} ${ordered.length === 1 ? t("sessions.itemSummary.count.one") : t("sessions.itemSummary.count.other")}`;
  const totalPrice = isScanView ? formatNumber(
    items.reduce((cents, item) => cents + Math.round(Number(item.summedPrice) * 100), 0) / 100,
    { style: "currency", currency: "EUR" },
  ) : null;

  return (
    <section className="panel item-summary" aria-labelledby="item-summary-heading">
      <div className="panel-heading">
        <div>
          <h2 id="item-summary-heading">{t("sessions.itemSummary.title")}</h2>
          {!isScanView && <p>{t("sessions.itemSummary.alphabeticalIntro")} {t("sessions.itemSummary.priceNote")}</p>}
        </div>
        <div className="item-summary__stats">
          <span className="panel-count">{itemCount}</span>
          {totalPrice !== null && <span className="panel-count">{t("sessions.itemSummary.sessionTotal", { amount: totalPrice })}</span>}
        </div>
      </div>
      {ordered.length === 0 ? (
        <p className="empty-state">{t("sessions.itemSummary.empty")}</p>
      ) : (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">{t("sessions.review.tableCaption")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("sessions.itemSummary.column.item")}</th>
                {!isScanView && <th scope="col">{t("sessions.itemSummary.column.articleNumber")}</th>}
                <th scope="col">{t("sessions.itemSummary.column.ean")}</th>
                <th scope="col">{t("sessions.itemSummary.column.company")}</th>
                <th scope="col" className="numeric">{t("sessions.itemSummary.column.count")}</th>
                <th scope="col" className="numeric">{t("sessions.itemSummary.column.unitPrice")}</th>
                <th scope="col" className="numeric">{t("sessions.itemSummary.column.total")}</th>
                {onCorrectCount && <th scope="col" className="numeric">{t("sessions.itemSummary.column.actions")}</th>}
              </tr>
            </thead>
            <tbody>
              {ordered.map((item) => (
                <tr key={item.id}>
                  <th scope="row" data-label={t("sessions.itemSummary.column.item")}>{item.description}</th>
                  {!isScanView && <td data-label={t("sessions.itemSummary.column.articleNumber")}>{item.articleNumber}</td>}
                  <td data-label={t("sessions.itemSummary.column.ean")} className="number-text">{item.ean}</td>
                  <td data-label={t("sessions.itemSummary.column.company")} className="item-summary__supplier">{item.companyName}</td>
                  <td data-label={t("sessions.itemSummary.column.count")} className="numeric number-text">{formatNumber(item.count)}</td>
                  <td data-label={t("sessions.itemSummary.column.unitPrice")} className="numeric number-text">
                    <span>{item.unitPrice}</span>{item.unitPrice !== "Varies" && <span className="currency"> €</span>}
                  </td>
                  <td data-label={t("sessions.itemSummary.column.total")} className="numeric number-text">
                    <span>{item.summedPrice}</span><span className="currency"> €</span>
                  </td>
                  {onCorrectCount && (
                    <td className="item-summary__action-cell">
                      <div className="table-actions">
                        <TableDeleteButton
                          label={t("sessions.correction.open", { name: item.description, articleNumber: item.articleNumber })}
                          disabled={false}
                          onClick={(event) => onCorrectCount(item, event.currentTarget)}
                        />
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
