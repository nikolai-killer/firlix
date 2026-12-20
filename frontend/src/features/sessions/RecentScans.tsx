import type { ScanRecord } from "../../api/types";
import { useLocale } from "../../i18n/LocaleContext";

interface RecentScansProps {
  records: ScanRecord[];
}

function scanLabel(record: ScanRecord, t: ReturnType<typeof useLocale>["t"]): string {
  if (record.status === "matched") {
    return record.itemSummary?.description ?? record.description ?? t("sessions.recentScans.catalogItem");
  }
  return record.status === "not_found" ? t("sessions.recentScans.notFound") : t("sessions.recentScans.ambiguous");
}

function scanDetail(record: ScanRecord, t: ReturnType<typeof useLocale>["t"]): string {
  if (record.status === "matched") {
    const company = record.itemSummary?.companyName ?? record.companyName;
    return company ? t("sessions.recentScans.matchedWithCompany", { company }) : t("sessions.recentScans.matched");
  }
  if (record.status === "not_found") return t("sessions.recentScans.noCatalogMatch");
  return t("sessions.recentScans.moreThanOne");
}

export function RecentScans({ records }: RecentScansProps) {
  const { t, formatDate } = useLocale();
  const ordered = [...records].sort((left, right) => {
    const timeDifference = new Date(right.scannedAt).valueOf() - new Date(left.scannedAt).valueOf();
    return Number.isNaN(timeDifference) ? 0 : timeDifference;
  });
  return (
    <section className="panel recent-scans" aria-labelledby="recent-scans-heading">
      <div className="panel-heading">
        <div>
          <h2 id="recent-scans-heading">{t("sessions.recentScans.title")}</h2>
          <p>{t("sessions.recentScans.intro")}</p>
        </div>
        <span className="panel-count">{ordered.length}</span>
      </div>
      {ordered.length === 0 ? (
        <p className="empty-state">{t("sessions.recentScans.empty")}</p>
      ) : (
        <ol className="recent-scans__list">
          {ordered.map((record) => (
            <li className={`scan-entry scan-entry--${record.status}`} key={record.id}>
              <div className="scan-entry__main">
                <span className="scan-entry__ean number-text">{record.ean}</span>
                <span className="scan-entry__result">{scanLabel(record, t)}</span>
                <span className="scan-entry__detail">{scanDetail(record, t)}</span>
              </div>
              <time className="scan-entry__time" dateTime={record.scannedAt}>{formatDate(record.scannedAt, { hour: "2-digit", minute: "2-digit", month: "short", day: "numeric" })}</time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
