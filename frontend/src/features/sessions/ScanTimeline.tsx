import { useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useLocale } from "../../i18n/LocaleContext";
import type { ScanTimelinePoint } from "./scanMetrics";

type FormatDuration = (elapsedUs: number, precise?: boolean) => string;
interface ScanTimelineProps {
  points: readonly ScanTimelinePoint[];
  formatDuration: FormatDuration;
}

function nearestPoint(points: readonly ScanTimelinePoint[], elapsedUs: number) {
  let low = 0;
  let high = points.length - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (points[middle].elapsedUs < elapsedUs) low = middle + 1;
    else high = middle;
  }
  return low > 0 && elapsedUs - points[low - 1].elapsedUs <= points[low].elapsedUs - elapsedUs ? low - 1 : low;
}

function TimelinePlot({ points, formatDuration }: ScanTimelineProps) {
  const { t, formatNumber } = useLocale();
  const [inspected, setInspected] = useState<number | null>(null);
  const { elapsedUs: spanUs, attempts: total } = points[points.length - 1];
  const ticks = [total, Math.floor(total / 2), 0];
  const selectedIndex = Math.min(inspected ?? 0, points.length - 1);
  const selected = points[selectedIndex];
  const x = 100 * (selected.elapsedUs / spanUs);
  const y = 100 * (1 - selected.attempts / total);
  const readoutTime = formatDuration(selected.elapsedUs, true);
  const readoutCount = formatNumber(selected.attempts);
  const path = useMemo(() => "M0 100" + points.map(({ elapsedUs, attempts }) =>
    `H${(100 * elapsedUs / spanUs).toFixed(6)}V${(100 * (1 - attempts / total)).toFixed(6)}`,
  ).join(""), [points, spanUs, total]);

  function inspectPointer(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (width > 0) setInspected(nearestPoint(points, (event.clientX - left) / width * spanUs));
  }

  function inspectKey(event: KeyboardEvent<HTMLDivElement>) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft": case "ArrowDown": next = selectedIndex - 1; break;
      case "ArrowRight": case "ArrowUp": next = selectedIndex + 1; break;
      case "Home": next = 0; break;
      case "End": next = points.length - 1; break;
      case "Escape": setInspected(null); return;
      default: return;
    }
    event.preventDefault();
    setInspected(Math.max(0, Math.min(next, points.length - 1)));
  }

  return (
    <>
      <p className="scan-timeline__axis-name">{t("sessions.metrics.chart.attempts")}</p>
      <div className="scan-timeline__layout">
        <div className="scan-timeline__count-ticks" aria-hidden="true" data-max={formatNumber(total)}>
          {ticks.map((tick) => <span key={tick} style={{ top: `${100 * (1 - tick / total)}%` }}>{formatNumber(tick)}</span>)}
        </div>
        <div
          className="scan-timeline__plot"
          role="slider"
          tabIndex={0}
          aria-label={t("sessions.metrics.chart.inspect")}
          aria-valuemin={1}
          aria-valuemax={points.length}
          aria-valuenow={selectedIndex + 1}
          aria-valuetext={t("sessions.metrics.chart.readout", { elapsed: readoutTime, count: readoutCount })}
          onFocus={() => setInspected((index) => index ?? 0)}
          onBlur={() => setInspected(null)}
          onKeyDown={inspectKey}
          onPointerMove={(event) => { if (event.pointerType !== "touch") inspectPointer(event); }}
          onPointerDown={inspectPointer}
          onPointerLeave={(event) => {
            if (event.pointerType !== "touch" && event.currentTarget !== document.activeElement) setInspected(null);
          }}
        >
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
            {ticks.map((tick) => {
              const row = 100 * (1 - tick / total);
              return <line className="scan-timeline__gridline" key={tick} x1="0" x2="100" y1={row} y2={row} vectorEffect="non-scaling-stroke" />;
            })}
            <path className="scan-timeline__series" d={path} vectorEffect="non-scaling-stroke" />
          </svg>
          {inspected !== null && (
            <div className="scan-timeline__inspection" aria-hidden="true">
              <span className="scan-timeline__crosshair" style={{ left: `${x}%` }} />
              <span className="scan-timeline__point" style={{ left: `${x}%`, top: `${y}%` }} />
              <span className={`scan-timeline__readout${x > 50 ? " scan-timeline__readout--start" : ""}`}>
                <span>{readoutTime}</span>
                <span>{t("sessions.metrics.chart.attempts")}: <strong>{readoutCount}</strong></span>
              </span>
            </div>
          )}
        </div>
        <div className="scan-timeline__time-ticks" aria-hidden="true">
          <span>{formatDuration(0)}</span>
          <span>{formatDuration(spanUs)}</span>
        </div>
      </div>
      <p className="scan-timeline__axis-name scan-timeline__axis-name--time">{t("sessions.metrics.chart.elapsed")}</p>
    </>
  );
}

export function ScanTimeline({ points, formatDuration }: ScanTimelineProps) {
  const { t } = useLocale();

  return (
    <figure className="scan-timeline" aria-labelledby="scan-timeline-title">
      <figcaption>
        <h3 id="scan-timeline-title">{t("sessions.metrics.chart.title")}</h3>
        <p>{t("sessions.metrics.chart.description")}</p>
      </figcaption>
      <TimelinePlot points={points} formatDuration={formatDuration} />
    </figure>
  );
}
