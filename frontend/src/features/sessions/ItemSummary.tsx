import type { ItemSummaryRecord } from "../../api/types";
import { useLocale } from "../../i18n/LocaleContext";

interface ItemSummaryProps {
  items: ItemSummaryRecord[];
  order?: "recent" | "alphabetical";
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

export function ItemSummary({ items, order = "alphabetical" }: ItemSummaryProps) {
  const { t, formatNumber } = useLocale();
  const ordered = sortedItems(items, order);
  const itemCount = `${formatNumber(ordered.length)} ${ordered.length === 1 ? t("sessions.itemSummary.count.one") : t("sessions.itemSummary.count.other")}`;

  return (
    <section className="panel item-summary" aria-labelledby="item-summary-heading">
      <div className="panel-heading">
        <div>
          <h2 id="item-summary-heading">{t("sessions.itemSummary.title")}</h2>
          <p>{order === "recent" ? t("sessions.itemSummary.recentIntro") : t("sessions.itemSummary.alphabeticalIntro")} {t("sessions.itemSummary.priceNote")}</p>
        </div>
        <span className="panel-count">{itemCount}</span>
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
                <th scope="col">{t("sessions.itemSummary.column.articleNumber")}</th>
                <th scope="col">{t("sessions.itemSummary.column.ean")}</th>
                <th scope="col">{t("sessions.itemSummary.column.company")}</th>
                <th scope="col" className="numeric">{t("sessions.itemSummary.column.count")}</th>
                <th scope="col" className="numeric">{t("sessions.itemSummary.column.unitPrice")}</th>
                <th scope="col" className="numeric">{t("sessions.itemSummary.column.total")}</th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((item) => (
                <tr key={item.id}>
                  <th scope="row" data-label={t("sessions.itemSummary.column.item")}>{item.description}</th>
                  <td data-label={t("sessions.itemSummary.column.articleNumber")}>{item.articleNumber}</td>
                  <td data-label={t("sessions.itemSummary.column.ean")} className="number-text">{item.ean}</td>
                  <td data-label={t("sessions.itemSummary.column.company")}>{item.companyName}</td>
                  <td data-label={t("sessions.itemSummary.column.count")} className="numeric number-text">{formatNumber(item.count)}</td>
                  <td data-label={t("sessions.itemSummary.column.unitPrice")} className="numeric number-text">
                    <span>{item.unitPrice}</span>{item.unitPrice !== "Varies" && <span className="currency"> €</span>}
                  </td>
                  <td data-label={t("sessions.itemSummary.column.total")} className="numeric number-text">
                    <span>{item.summedPrice}</span><span className="currency"> €</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
