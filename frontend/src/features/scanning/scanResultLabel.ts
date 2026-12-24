import type { ScanRecord } from "../../api/types";
import type { Locale } from "../../i18n/catalogs";
import { catalogMessage, displayMessage } from "../../i18n/messageState";

export function quantityScanMessage(record: ScanRecord) {
  const item = record.description ?? record.ean;
  const count = record.quantityAfterScan ?? 0;
  switch (record.status) {
    case "quantity_set": return catalogMessage("scan.feedback.quantitySet", { item, count });
    case "quantity_added": return catalogMessage("scan.feedback.quantityAdded", { item, count, quantity: record.quantity ?? 0 });
    case "quantity_zero": return catalogMessage("scan.feedback.quantityZero");
    case "quantity_no_item": return catalogMessage("scan.feedback.quantityNoItem");
    default: return undefined;
  }
}

export function scanResultLabel(record: ScanRecord, locale: Locale): string {
  if (record.status === "matched") {
    return record.itemSummary?.description ?? record.description ?? displayMessage(locale, catalogMessage("sessions.recentScans.catalogItem"));
  }
  const message = quantityScanMessage(record) ?? catalogMessage(
    record.status === "not_found" ? "sessions.recentScans.notFound" : "sessions.recentScans.ambiguous",
  );
  return displayMessage(locale, message);
}
