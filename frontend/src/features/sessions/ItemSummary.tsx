import type { ItemSummaryRecord } from "../../api/types";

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
  const ordered = sortedItems(items, order);
  return (
    <section className="panel item-summary" aria-labelledby="item-summary-heading">
      <div className="panel-heading">
        <div>
          <h2 id="item-summary-heading">Items in this session</h2>
          <p>{order === "recent" ? "Items are ordered by their latest scan." : "Items are listed alphabetically."} Prices use the values recorded at scan time.</p>
        </div>
        <span className="panel-count">{ordered.length} {ordered.length === 1 ? "item" : "items"}</span>
      </div>
      {ordered.length === 0 ? (
        <p className="empty-state">No matched items yet. Scan a catalog barcode to add the first item.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Matched items and scan-time price totals for this session</caption>
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Article no.</th>
                <th scope="col">EAN</th>
                <th scope="col">Company</th>
                <th scope="col" className="numeric">Count</th>
                <th scope="col" className="numeric">Unit price</th>
                <th scope="col" className="numeric">Total</th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((item) => (
                <tr key={item.id}>
                  <th scope="row" data-label="Item">{item.description}</th>
                  <td data-label="Article no.">{item.articleNumber}</td>
                  <td data-label="EAN" className="number-text">{item.ean}</td>
                  <td data-label="Company">{item.companyName}</td>
                  <td data-label="Count" className="numeric number-text">{item.count}</td>
                  <td data-label="Unit price" className="numeric number-text">
                    <span>{item.unitPrice}</span>{item.unitPrice !== "Varies" && <span className="currency"> €</span>}
                  </td>
                  <td data-label="Total" className="numeric number-text">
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
