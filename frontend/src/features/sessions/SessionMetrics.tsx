import { useMemo } from "react";
import type { ScanRecord } from "../../api/types";
import { useLocale } from "../../i18n/LocaleContext";
import { ScanTimeline } from "./ScanTimeline";
import { createScanDurationFormatter, summarizeScans } from "./scanMetrics";

export function SessionMetrics({ records }: { records: readonly ScanRecord[] }) {
  const { locale, t, formatNumber } = useLocale();
  const { spanUs, pace, longestGapUs, matchRate, points } = useMemo(() => summarizeScans(records), [records]);
  const formatDuration = useMemo(() => createScanDurationFormatter(locale), [locale]);
  const paceOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
  const values = [
    [t("sessions.metrics.span"), spanUs === null ? null : formatDuration(spanUs)],
    [t("sessions.metrics.pace"), pace === null ? null : pace < 0.05
      ? t("sessions.metrics.lessThan", { value: formatNumber(0.1, paceOptions) })
      : formatNumber(pace, paceOptions)],
    [t("sessions.metrics.longestGap"), longestGapUs === null ? null : formatDuration(longestGapUs)],
    [t("sessions.metrics.matchRate"), matchRate === null ? null : formatNumber(matchRate, { style: "percent", maximumFractionDigits: 1 })],
  ];

  return (
    <section className="session-metrics" aria-labelledby="session-metrics-heading">
      <h2 id="session-metrics-heading">{t("sessions.metrics.title")}</h2>
      <dl className="session-metrics__values">
        {values.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value ?? (
              <><span aria-hidden="true">—</span><span className="visually-hidden">{t("sessions.metrics.unavailable")}</span></>
            )}</dd>
          </div>
        ))}
      </dl>
      {points.length >= 2 && <ScanTimeline points={points} formatDuration={formatDuration} />}
    </section>
  );
}
