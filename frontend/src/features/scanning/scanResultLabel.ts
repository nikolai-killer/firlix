import type { ScanRecord } from "../../api/types";
import type { Translate } from "../../i18n/catalogs";

export function scanResultLabel(record: ScanRecord, t: Translate): string {
  if (record.status === "matched") {
    return record.itemSummary?.description ?? record.description ?? t("sessions.recentScans.catalogItem");
  }
  return record.status === "not_found" ? t("sessions.recentScans.notFound") : t("sessions.recentScans.ambiguous");
}
