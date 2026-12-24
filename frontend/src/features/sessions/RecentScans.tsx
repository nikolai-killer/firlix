import type { ScanRecord } from "../../api/types";
import { useLocale } from "../../i18n/LocaleContext";
import { scanResultLabel } from "../scanning/scanResultLabel";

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
  const quantityByTarget = new Map<string, number>();
  for (const { quantityTargetId, quantityContribution } of records) {
    if (quantityTargetId && quantityContribution !== undefined) {
      quantityByTarget.set(quantityTargetId, (quantityByTarget.get(quantityTargetId) ?? 0) + quantityContribution);
    }
  }

  const groups: ScanGroup[] = [];
  for (const record of ordered) {
    // Applied quantity scans show up as units on their matched item, not as separate rows.
    if (record.status === "quantity_set" || record.status === "quantity_added") continue;
    const count = 1 + (quantityByTarget.get(record.id) ?? 0);
    const previous = groups[groups.length - 1];
    if (previous && !record.status.startsWith("quantity_") && previous.record.status === record.status && previous.record.ean === record.ean) {
      previous.count += count;
    } else {
      groups.push({ record, count });
    }
  }

  return groups;
}

function scanDetail(record: ScanRecord, t: ReturnType<typeof useLocale>["t"]): string | undefined {
  if (record.status === "matched") {
    return record.itemSummary?.companyName ?? record.companyName;
  }
  return record.status === "ambiguous" ? t("sessions.recentScans.moreThanOne") : undefined;
}

export function RecentScans({ records, showIntro = true }: RecentScansProps) {
  const { locale, t, formatDate, formatNumber } = useLocale();
  const groups = groupScans(records);
  return (
    <section className="panel recent-scans" aria-labelledby="recent-scans-heading">
      <div className="panel-heading">
        <div>
          <h2 id="recent-scans-heading">{t("sessions.recentScans.title")}</h2>
          {showIntro && <p>{t("sessions.recentScans.intro")}</p>}
        </div>
        <span className="panel-count">{formatNumber(groups.reduce((total, { count }) => total + count, 0))}</span>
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
                  {record.status === "matched" && <span className="scan-entry__result">{scanResultLabel(record, locale)}</span>}
                  {record.status === "matched" && detail && <span className="scan-entry__detail">{detail}</span>}
                  <span className="scan-entry__ean number-text">{record.ean}</span>
                  {record.status !== "matched" && <span className="scan-entry__result">{scanResultLabel(record, locale)}</span>}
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
