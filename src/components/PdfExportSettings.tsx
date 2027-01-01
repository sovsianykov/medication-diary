import { useEffect, useRef, useState } from "react";
import { isWellbeingDate, type LocalDate } from "../lib/domain";
import { presetRange, type StatisticsRange } from "../lib/domain/statistics";
import type { PdfReportSettings } from "../lib/report";
import type { LocalMedicationRepository } from "../lib/storage";
import { usePreferences } from "../lib/ui/PreferencesContext";
import { preparePdfDownload } from "../lib/ui/pdf-export";
import type { DataMode, Language } from "../lib/ui/preferences";

type Report = Awaited<ReturnType<LocalMedicationRepository["listReportData"]>>;
type Period = 7 | 14 | 30 | "custom";
interface Props {
  today: LocalDate;
  initialRange: StatisticsRange;
  initialPeriod: Period;
  mode: DataMode;
  isModeCurrent: () => boolean;
  readStatistics: (range: StatisticsRange) => Promise<Report>;
  onClose: () => void;
}

const initialSections: PdfReportSettings["sections"] = {
  summary: true, wellbeingChart: true, dosageCharts: true,
  medicationChronology: true, wellbeingAssessments: true, personalNotes: false,
};

export function PdfExportSettings({ today, initialRange, initialPeriod, mode, isModeCurrent, readStatistics, onClose }: Props) {
  const { copy, language } = usePreferences();
  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [custom, setCustom] = useState(initialRange);
  const [reportLanguage, setReportLanguage] = useState<Language>(language);
  const [sections, setSections] = useState(initialSections);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const active = useRef(true);
  const lock = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const range = period === "custom" ? custom : presetRange(today, period, initialRange.timeZone);
  const valid = isWellbeingDate(range.start) && isWellbeingDate(range.end) && range.start <= range.end;
  const selected = sections.summary || sections.wellbeingChart || sections.dosageCharts ||
    sections.medicationChronology || sections.wellbeingAssessments;

  async function download() {
    if (!valid || !selected || lock.current || !isModeCurrent()) return;
    lock.current = true;
    setPending(true); setError(false);
    // Capture every option before any asynchronous work begins.
    const settings: PdfReportSettings = { range: { ...range }, language: reportLanguage, mode, sections: { ...sections } };
    const current = () => active.current && isModeCurrent();
    try {
      const blob = await preparePdfDownload(current, () => readStatistics(settings.range), async (data) => {
        const { generatePdfReport } = await import("../lib/report");
        if (!current()) return new Blob();
        return generatePdfReport(settings, data);
      });
      if (!blob || !current()) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `medication-diary-${settings.mode === "demo" ? "demo-" : ""}${settings.range.start}-${settings.range.end}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { if (current()) setError(true); }
    finally { lock.current = false; if (current()) setPending(false); }
  }

  const options = [
    ["summary", copy.pdfSummary], ["wellbeingChart", copy.pdfWellbeingChart],
    ["dosageCharts", copy.pdfDosageCharts], ["medicationChronology", copy.pdfChronology],
    ["wellbeingAssessments", copy.pdfAssessments], ["personalNotes", copy.pdfNotes],
  ] as const;
  return <section className="panel pdf-settings" aria-labelledby="pdf-settings-heading">
    <div className="section-heading"><h2 id="pdf-settings-heading">{copy.pdfSettings}</h2>
      <button type="button" className="secondary" onClick={onClose}>{copy.close}</button></div>
    <fieldset disabled={pending} className="pdf-fields">
      <legend>{copy.pdfSettings}</legend>
      <div role="group" aria-label={copy.statsPeriod} className="stats-presets">
        {([7, 14, 30, "custom"] as const).map((value) => <button key={value} type="button"
          aria-pressed={period === value} onClick={() => setPeriod(value)} className={period === value ? "" : "text-button"}>
          {value === "custom" ? copy.statsCustom : copy[`stats${value}`]}</button>)}
      </div>
      {period === "custom" && <div className="stats-dates">
        {(["start", "end"] as const).map((key) => <label className="field" key={key}>
          {key === "start" ? copy.statsFrom : copy.statsTo}
          <input type="date" min="0001-01-01" max="9999-12-31" required value={custom[key]}
            aria-invalid={!valid} onChange={(event) => setCustom({ ...custom, [key]: event.target.value })} />
        </label>)}
      </div>}
      {!valid && <p className="field-error" role="alert">{copy.statsInvalid}</p>}
      <label className="field">{copy.pdfLanguage}
        <select value={reportLanguage} onChange={(event) => setReportLanguage(event.target.value as Language)}>
          <option value="ru">Русский</option><option value="uk">Українська</option><option value="en">English</option>
        </select>
      </label>
      <fieldset className="pdf-sections"><legend>{copy.pdfSections}</legend>
        {options.map(([key, label]) => <label className="pdf-checkbox" key={key}>
          <input type="checkbox" checked={sections[key]} onChange={(event) => {
            const checked = event.target.checked;
            setSections({ ...sections, [key]: checked,
              ...(key === "personalNotes" && checked ? { wellbeingAssessments: true } : {}),
              ...(key === "wellbeingAssessments" && !checked ? { personalNotes: false } : {}),
            });
          }} />
          <span>{label}</span>
        </label>)}
      </fieldset>
      <p className="stats-hint">{copy.pdfNotesHint}</p>
      {!selected && <p className="field-error" role="alert">{copy.pdfChooseSection}</p>}
      <p className="stats-hint">{mode === "demo" ? copy.pdfDemo : copy.pdfPrivacy}</p>
      <button type="button" disabled={!valid || !selected} onClick={() => void download()}>{pending ? copy.pdfGenerating : copy.pdfGenerate}</button>
    </fieldset>
    {pending && <p role="status">{copy.pdfGenerating}</p>}
    {error && <p className="field-error" role="alert">{copy.pdfError}</p>}
  </section>;
}
