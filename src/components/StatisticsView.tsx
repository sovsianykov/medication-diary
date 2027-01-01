import { useEffect, useMemo, useState } from "react";
import { isWellbeingDate, type LocalDate } from "../lib/domain";
import {
  aggregateMedication, aggregateWellbeing, presetRange, statisticsPage, type StatisticsRange,
} from "../lib/domain/statistics";
import type { LocalMedicationRepository } from "../lib/storage";
import { MEDICATION_OPTIONS } from "../lib/ui/medication-options";
import { usePreferences } from "../lib/ui/PreferencesContext";
import { formatDosage } from "../lib/ui/statistics";
import type { DataMode } from "../lib/ui/preferences";
import { PdfExportSettings } from "./PdfExportSettings";
import { MedicationChart, WellbeingChart } from "./StatisticsCharts";

type Report = Awaited<ReturnType<LocalMedicationRepository["listReportData"]>>;
type Reader = (range: StatisticsRange) => Promise<Report>;
type Period = 7 | 14 | 30 | "custom";

interface StatisticsProps {
  today: LocalDate;
  timeZone: string;
  onBack: () => void;
  mode: DataMode;
  isModeCurrent: () => boolean;
  readNames: () => Promise<string[]>;
  readStatistics: Reader;
}

export function StatisticsView({ today, timeZone, readNames, readStatistics, onBack, mode, isModeCurrent }: StatisticsProps) {
  const { copy, language } = usePreferences();
  const [exportOpen, setExportOpen] = useState(false);
  const [period, setPeriod] = useState<Period>(7);
  const [custom, setCustom] = useState(() => presetRange(today, 7, timeZone));
  const [medication, setMedication] = useState<string>(MEDICATION_OPTIONS[0]);
  const [names, setNames] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const range = useMemo(() => period === "custom" ? { ...custom, timeZone } :
    presetRange(today, period, timeZone), [custom, period, timeZone, today]);
  const valid = isWellbeingDate(range.start) && isWellbeingDate(range.end) && range.start <= range.end;
  const format = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" });

  useEffect(() => {
    let active = true;
    readNames().then((stored) => {
      if (active) setNames([...new Set([...MEDICATION_OPTIONS, ...stored])]);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [readNames, retry]);

  return <section aria-labelledby="statistics-heading" className="statistics">
    <div className="section-heading">
      <h1 id="statistics-heading">{copy.statistics}</h1>
      <div className="stats-actions"><button type="button" className="secondary" onClick={() => setExportOpen(!exportOpen)} aria-expanded={exportOpen} aria-controls="pdf-export-panel">{copy.pdfExport}</button>
      <button type="button" className="secondary" onClick={onBack}>‹ {copy.backToHistory}</button></div>
    </div>
    {exportOpen && <div id="pdf-export-panel"><PdfExportSettings today={today} initialRange={range} initialPeriod={period}
      mode={mode} isModeCurrent={isModeCurrent} readStatistics={readStatistics} onClose={() => setExportOpen(false)} /></div>}
    <div className="panel stats-range">
      <div role="group" aria-label={copy.statsPeriod} className="stats-presets">
        {([7, 14, 30, "custom"] as const).map((value) =>
          <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}
            className={period === value ? "" : "text-button"}>
            {value === "custom" ? copy.statsCustom : copy[`stats${value}`]}
          </button>)}
      </div>
      {period === "custom" ? <div className="stats-dates">
        {(["start", "end"] as const).map((key) => <label className="field" key={key}>
          {key === "start" ? copy.statsFrom : copy.statsTo}
          <input type="date" min="0001-01-01" max="9999-12-31" required value={custom[key]}
            aria-invalid={!valid} onChange={(event) => setCustom({ ...custom, [key]: event.target.value })} />
        </label>)}
      </div> : <strong>{format.format(new Date(range.start))} – {format.format(new Date(range.end))}</strong>}
      {!valid && <p className="field-error" role="alert">{copy.statsInvalid}</p>}
      <span className="stats-zone">{copy.timeZone} · {timeZone}</span>
    </div>
    {failed ? <LoadError onRetry={() => { setFailed(false); setRetry(retry + 1); }} /> :
      !names ? <p role="status">{copy.loading}</p> :
      valid && <RangeReport key={`${range.start}/${range.end}/${timeZone}`} range={range} readStatistics={readStatistics}
        names={names} medication={medication} onMedication={setMedication} />}
  </section>;
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { copy } = usePreferences();
  return <div role="alert" className="notice error">
    <p>{copy.loadError}</p><button type="button" className="secondary" onClick={onRetry}>{copy.retry}</button>
  </div>;
}

interface ReportProps {
  range: StatisticsRange;
  names: string[];
  medication: string;
  onMedication: (name: string) => void;
}

// A changed date range or zone remounts this boundary and resets all day selections.
function RangeReport({ readStatistics, ...props }: ReportProps & { readStatistics: Reader }) {
  const { copy } = usePreferences();
  const { range } = props;
  const [report, setReport] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    readStatistics(range).then((result) => { if (active) setReport(result); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [range, readStatistics, retry]);
  if (failed) return <LoadError onRetry={() => { setFailed(false); setRetry(retry + 1); }} />;
  if (!report) return <p role="status">{copy.loading}</p>;
  return <StatisticsReport {...props} report={report} />;
}

export function StatisticsReport({ report, range, names, medication, onMedication }: ReportProps & { report: Report }) {
  const { copy, language } = usePreferences();
  const [page, setPage] = useState(0);
  const { dates, pageCount } = statisticsPage(range, page);
  const scores = useMemo(() => aggregateWellbeing(report.wellbeing, range), [report, range]);
  const doses = useMemo(() => aggregateMedication(report.medications, range, medication), [report, range, medication]);
  const score = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const calendar = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" });
  const { totalMillionths, validDays } = doses;
  return <>
    {pageCount > 1 && <div className="stats-pages">
      <button type="button" className="secondary" disabled={!page} aria-label={copy.statsPrevious}
        onClick={() => setPage(page - 1)}>‹</button>
      <div aria-live="polite">{copy.statsPage}<br />
        <strong>{calendar.format(new Date(dates[0]))} – {calendar.format(new Date(dates[dates.length - 1]))}</strong>
      </div>
      <button type="button" className="secondary" disabled={page === pageCount - 1} aria-label={copy.statsNext}
        onClick={() => setPage(page + 1)}>›</button>
    </div>}
    <section className="panel stats-panel" aria-labelledby="wellbeing-statistics">
      <h2 id="wellbeing-statistics">{copy.wellbeing}</h2>
      {!scores.days.size ? <p className="stats-hint">{copy.emptyWellbeing}</p> : <>
        <dl className="stats-summary">
          {([["statsAverage", scores.average], ["statsMin", scores.min], ["statsMax", scores.max]] as const)
            .map(([key, value]) => <div key={key}><dt>{copy[key]}</dt><dd>{value === null ? "—" : score.format(value)}</dd></div>)}
        </dl>
        <p className="stats-hint">{copy.statsScoreRule}</p>
        {scores.legacyCount > 0 && <p className="stats-warning">{copy.statsLegacy} ({score.format(scores.legacyCount)})</p>}
        <WellbeingChart key={page} dates={dates} days={scores.days} timeZone={range.timeZone} />
      </>}
    </section>
    <section className="panel stats-panel" aria-labelledby="dosage-statistics">
      <h2 id="dosage-statistics">{copy.statsDosage}</h2>
      <div className="field">
        <label htmlFor="stats-medication">{copy.medicationName}</label>
        <select id="stats-medication" value={medication} onChange={(event) => onMedication(event.target.value)}>
          {names.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      {!doses.days.size ? <p className="stats-hint">{copy.statsNoDose}</p> : <>
        <dl className="stats-summary">
          <div><dt>{copy.statsTotal}</dt><dd>{totalMillionths === null ? "—" :
            `${formatDosage(totalMillionths, language)} ${copy.statsMg}`}</dd></div>
          <div><dt>{copy.statsDaily}</dt><dd>{totalMillionths === null ? "—" :
            `${formatDosage(totalMillionths, language, validDays)} ${copy.statsMg}`}</dd></div>
        </dl>
        <p className="stats-hint">{copy.statsDoseRule} {copy.statsValidDays}: {score.format(validDays)}.</p>
        {doses.excludedCount > 0 && <p className="stats-warning">{copy.statsExcluded}: {score.format(doses.excludedCount)}</p>}
        <MedicationChart key={`${page}/${medication}`} dates={dates} days={doses.days} timeZone={range.timeZone} />
      </>}
    </section>
  </>;
}
