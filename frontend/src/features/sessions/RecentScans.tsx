import type { ScanRecord } from "../../api/types";
import { useLocale } from "../../i18n/LocaleContext";

interface RecentScansProps {
  records: ScanRecord[];
  showIntro?: boolean;
}

interface ScanGroup {
  record: ScanRecord;
  count: number;
}

function groupScans(records: ScanRecord[]): ScanGroup[] {
  const ordered = [...records].sort((left, right) => {
    const timeDifference = new Date(right.scannedAt).valueOf() - new Date(left.scannedAt).valueOf();
    return Number.isNaN(timeDifference) ? 0 : timeDifference;
  });
  const groups: ScanGroup[] = [];

  for (const record of ordered) {
    const previous = groups[groups.length - 1];
    if (previous && previous.record.status === record.status && previous.record.ean === record.ean) {
      previous.count += 1;
    } else {
      groups.push({ record, count: 1 });
    }
  }

  return groups;
}

function scanLabel(record: ScanRecord, t: ReturnType<typeof useLocale>["t"]): string {
  if (record.status === "matched") {
    return record.itemSummary?.description ?? record.description ?? t("sessions.recentScans.catalogItem");
  }
  return record.status === "not_found" ? t("sessions.recentScans.notFound") : t("sessions.recentScans.ambiguous");
}

function scanDetail(record: ScanRecord, t: ReturnType<typeof useLocale>["t"]): string | undefined {
  if (record.status === "matched") {
    return record.itemSummary?.companyName ?? record.companyName;
  }
  if (record.status === "not_found") return undefined;
  return t("sessions.recentScans.moreThanOne");
}

export function RecentScans({ records, showIntro = true }: RecentScansProps) {
  const { t, formatDate, formatNumber } = useLocale();
  const groups = groupScans(records);
  return (
    <section className="panel recent-scans" aria-labelledby="recent-scans-heading">
      <div className="panel-heading">
        <div>
          <h2 id="recent-scans-heading">{t("sessions.recentScans.title")}</h2>
          {showIntro && <p>{t("sessions.recentScans.intro")}</p>}
        </div>
        <span className="panel-count">{formatNumber(records.length)}</span>
      </div>
      {groups.length === 0 ? (
        <p className="empty-state">{t("sessions.recentScans.empty")}</p>
      ) : (
        <ol className="recent-scans__list">
          {groups.map(({ record, count }) => {
            const detail = scanDetail(record, t);
            return (
              <li className={`scan-entry scan-entry--${record.status}`} key={record.id}>
                <div className="scan-entry__main">
                  {record.status === "matched" && <span className="scan-entry__result">{scanLabel(record, t)}</span>}
                  {record.status === "matched" && detail && <span className="scan-entry__detail">{detail}</span>}
                  <span className="scan-entry__ean number-text">{record.ean}</span>
                  {record.status !== "matched" && <span className="scan-entry__result">{scanLabel(record, t)}</span>}
                  {record.status !== "matched" && count > 1 && (
                    <span className="scan-entry__count">
                      {t("sessions.recentScans.count.other", { count: formatNumber(count) })}
                    </span>
                  )}
                  {record.status !== "matched" && detail && <span className="scan-entry__detail">{detail}</span>}
                </div>
                {record.status === "matched" ? (
                  <span className="scan-entry__quantity">{t(count === 1 ? "sessions.recentScans.itemCount.one" : "sessions.recentScans.itemCount.other", { count: formatNumber(count) })}</span>
                ) : (
                  <time className="scan-entry__time" dateTime={record.scannedAt}>{formatDate(record.scannedAt, { hour: "2-digit", minute: "2-digit", month: "short", day: "numeric" })}</time>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
