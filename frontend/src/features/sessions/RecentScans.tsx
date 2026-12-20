import type { ScanRecord } from "../../api/types";

interface RecentScansProps {
  records: ScanRecord[];
}

function scanLabel(record: ScanRecord): string {
  if (record.status === "matched") {
    return record.itemSummary?.description ?? record.description ?? "Catalog item";
  }
  return record.status === "not_found" ? "Not found" : "Ambiguous match";
}

function scanDetail(record: ScanRecord): string {
  if (record.status === "matched") {
    const company = record.itemSummary?.companyName ?? record.companyName;
    return company ? `Matched · ${company}` : "Matched";
  }
  if (record.status === "not_found") return "No catalog match";
  return "More than one supplier matches this code";
}

function timeLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", month: "short", day: "numeric" }).format(date);
}

export function RecentScans({ records }: RecentScansProps) {
  const ordered = [...records].sort((left, right) => {
    const timeDifference = new Date(right.scannedAt).valueOf() - new Date(left.scannedAt).valueOf();
    return Number.isNaN(timeDifference) ? 0 : timeDifference;
  });
  return (
    <section className="panel recent-scans" aria-labelledby="recent-scans-heading">
      <div className="panel-heading">
        <div>
          <h2 id="recent-scans-heading">Recent scans</h2>
          <p>Newest scans appear first.</p>
        </div>
        <span className="panel-count">{ordered.length}</span>
      </div>
      {ordered.length === 0 ? (
        <p className="empty-state">Scans from this session will appear here.</p>
      ) : (
        <ol className="recent-scans__list">
          {ordered.map((record) => (
            <li className={`scan-entry scan-entry--${record.status}`} key={record.id}>
              <div className="scan-entry__main">
                <span className="scan-entry__ean number-text">{record.ean}</span>
                <span className="scan-entry__result">{scanLabel(record)}</span>
                <span className="scan-entry__detail">{scanDetail(record)}</span>
              </div>
              <time className="scan-entry__time" dateTime={record.scannedAt}>{timeLabel(record.scannedAt)}</time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
