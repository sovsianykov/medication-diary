import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { LocalDate } from "../lib/domain";
import { parseDosageMg, type MedicationDay, type WellbeingDay } from "../lib/domain/statistics";
import { usePreferences } from "../lib/ui/PreferencesContext";
import { formatDosage } from "../lib/ui/statistics";
import type { Language } from "../lib/ui/preferences";

function clock(language: Language, timeZone: string) {
  return new Intl.DateTimeFormat(language, {
    timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "shortOffset",
  });
}

interface ChartProps<Day> {
  dates: LocalDate[];
  days: ReadonlyMap<LocalDate, Day>;
  timeZone: string;
}

interface ChartDay {
  date: LocalDate;
  value: number | null;
  min?: number | null;
  max?: number | null;
  summary: string;
  details?: ReactNode;
}

export function WellbeingChart({ dates, days, timeZone }: ChartProps<WellbeingDay>) {
  const { copy, language } = usePreferences();
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const time = clock(language, timeZone);
  const points = dates.map((date) => {
    const day = days.get(date);
    if (!day) return { date, value: null, summary: copy.statsMissing };
    const summary = day.average === null || day.min === null || day.max === null ? copy.unknownTime :
      `${copy.statsAverage} ${number.format(day.average)} · ${copy.statsMin} ${number.format(day.min)} · ${copy.statsMax} ${number.format(day.max)}`;
    const details = day.records.map((record) => <div key={record.id} className="stats-record">
      <strong>{number.format(record.score)}/10</strong>{" "}
      {record.recordedAt ? <time dateTime={record.recordedAt}>{time.format(new Date(record.recordedAt))}</time> :
        <span>{copy.unknownTime}</span>}
      {record.note && <p className="wellbeing-note">{record.note}</p>}
    </div>);
    return { date, value: day.average, min: day.min, max: day.max, summary, details };
  });
  return <DailyChart kind="line" points={points} />;
}

export function MedicationChart({ dates, days, timeZone }: ChartProps<MedicationDay>) {
  const { copy, language } = usePreferences();
  const dose = (millionths: bigint) => `${formatDosage(millionths, language)} ${copy.statsMg}`;
  const time = clock(language, timeZone);
  const points = dates.map((date) => {
    const day = days.get(date);
    if (!day) return { date, value: null, summary: copy.statsMissing };
    const summary = day.totalMillionths === null ? copy.statsUnsupported :
      dose(day.totalMillionths) + (day.excludedCount ? ` · ${copy.statsUnsupported}` : "");
    const details = day.records.map((record) => {
      const amount = parseDosageMg(record.dosage);
      return <div key={record.id} className="stats-record">
        <strong>{amount === null ? `${record.dosage} (${copy.statsUnsupported})` : dose(amount)}</strong>{" "}
        <time dateTime={record.takenAt}>{time.format(new Date(record.takenAt))}</time>
      </div>;
    });
    // Only the plotted height uses a floating-point approximation.
    return { date, value: day.totalMillionths === null ? null : Number(day.totalMillionths) / 1e6, summary, details };
  });
  return <DailyChart kind="bar" points={points} />;
}

const top = 14;
const baseline = 194;
const plotHeight = baseline - top;

function DailyChart({ points, kind }: { points: ChartDay[]; kind: "line" | "bar" }) {
  const { copy, language } = usePreferences();
  const [selected, setSelected] = useState<ChartDay["date"] | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = scroll.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, []);
  const current = points.find((point) => point.date === selected);
  const full = new Intl.DateTimeFormat(language, { timeZone: "UTC", dateStyle: "medium" });
  const short = new Intl.DateTimeFormat(language, { timeZone: "UTC", day: "2-digit", month: "2-digit" });
  const isLine = kind === "line";
  const min = isLine ? 1 : 0;
  const max = isLine ? 10 : Math.max(...points.map((point) => point.value ?? 0)) || 1;
  const ticks = isLine ? [10, 8, 6, 4, 2, 1] : [max, max / 2, 0];
  const axis = new Intl.NumberFormat(language, max >= 100000 || max < 0.001 ?
    { notation: "scientific", maximumFractionDigits: 2 } : { maximumFractionDigits: 6 });
  const x = (index: number) => `${(index + 0.5) * 100 / points.length}%`;
  const y = (value: number) => baseline - (value - min) / (max - min) * plotHeight;
  const title = isLine ? copy.wellbeing : `${copy.statsDosage} (${copy.statsMg})`;

  return <>
    <div className="stats-plot" role="group" aria-label={title}>
      <div className="stats-axis" aria-hidden="true">
        {ticks.map((tick) => <span key={tick} style={{ top: y(tick) }}>{axis.format(tick)}</span>)}
      </div>
      <div className="stats-scroll" ref={scroll}>
        <div className="stats-canvas" style={{ minWidth: points.length * 46 }}>
          <svg width="100%" height={baseline + 14} aria-hidden="true">
            {ticks.map((tick) => <line key={tick} x1={0} x2="100%" y1={y(tick)} y2={y(tick)} stroke="var(--border)" />)}
            {points.map(({ date, value, min, max, details }, index) => {
              const center = x(index);
              const previous = points[index - 1]?.value;
              if (value === null) return <text key={date} x={center} y={baseline - 9} textAnchor="middle"
                fill="var(--muted)" fontSize="16">{details ? "!" : "—"}</text>;
              if (!isLine) return value === 0 ?
                <circle key={date} cx={center} cy={baseline} r="5" stroke="currentColor" strokeWidth="2" fill="var(--card)" /> :
                <rect key={date} x={center} transform="translate(-13 0)" width="26"
                  height={Math.max(1, baseline - y(value))} y={Math.min(baseline - 1, y(value))} rx="4" fill="currentColor" />;
              return <g key={date} stroke="currentColor">
                {previous != null && <line x1={x(index - 1)} x2={center} y1={y(previous)} y2={y(value)} strokeWidth="2.5" />}
                {min != null && max != null && min !== max &&
                  <g strokeWidth="2">
                    <line x1={center} x2={center} y1={y(min)} y2={y(max)} />
                    {[min, max].map((score) => <rect key={score} x={center} y={y(score) - 1} width={10} height={2}
                      fill="currentColor" stroke="none" transform="translate(-5 0)" />)}
                  </g>}
                <circle cx={center} cy={y(value)} r="5" strokeWidth="3" fill="var(--card)" />
              </g>;
            })}
          </svg>
          <div className="stats-targets">
            {points.map((point) => <button key={point.date} type="button" aria-pressed={selected === point.date}
              aria-label={`${full.format(new Date(point.date))} · ${point.summary}`}
              onClick={() => setSelected(point.date)}>{short.format(new Date(point.date))}</button>)}
          </div>
        </div>
      </div>
    </div>
    <p className="stats-hint">
      {isLine ? copy.statsScoreLegend : copy.statsDoseLegend} {copy.statsSelectDay}
    </p>
    <div aria-live="polite">
      {current && <div className="stats-selection">
        <h3>{full.format(new Date(current.date))}</h3>
        <span>{current.summary}</span>{current.details}
      </div>}
    </div>
    <details className="stats-table">
      <summary>{copy.statsTable}</summary>
      <table aria-label={title}>
        <thead><tr><th scope="col">{copy.date}</th><th scope="col">{title}</th></tr></thead>
        <tbody>{points.map((point) => <tr key={point.date}>
          <th scope="row">{full.format(new Date(point.date))}</th>
          <td>{point.summary}{point.details}</td>
        </tr>)}</tbody>
      </table>
    </details>
  </>;
}
