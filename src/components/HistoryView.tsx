import { useRef, useState } from "react";
import type { DailyRecord, LocalDate, MedicationRecord, WellbeingRecord } from "../lib/domain";
import { wellbeingDate } from "../lib/domain/wellbeing";
import { usePreferences } from "../lib/ui/PreferencesContext";
import { formatLocalDate, formatTimestamp, shiftLocalDate } from "../lib/ui/time";
import { ConfirmDelete } from "./ConfirmDelete";
import { MedicationCard } from "./MedicationCard";
import { WellbeingSection } from "./WellbeingSection";

export function HistoryView({ onStatistics, assessments, groups, date, timeZone, onDateChange, onEdit, onDelete, onUpdateWellbeing, onDeleteWellbeing }: {
  assessments: WellbeingRecord[]; groups: DailyRecord[]; date: LocalDate; timeZone: string;
  onStatistics: () => void;
  onDateChange: (date: LocalDate) => void;
  onEdit: (record: MedicationRecord) => void; onDelete: (record: MedicationRecord) => void;
  onUpdateWellbeing: (id: string, input: { score: number; note: string | null }) => Promise<void>;
  onDeleteWellbeing: (id: string) => Promise<void>;
}) {
  const { copy, language } = usePreferences();
  const [editing, setEditing] = useState<WellbeingRecord | null>(null);
  const [deleting, setDeleting] = useState<WellbeingRecord | null>(null);
  const [pending, setPending] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const lock = useRef(false);
  async function confirmDelete() {
    if (!deleting || lock.current) return;
    lock.current = true; setPending(true); setDeleteError(false);
    try { await onDeleteWellbeing(deleting.id); setDeleting(null); }
    catch { setDeleteError(true); }
    finally { lock.current = false; setPending(false); }
  }
  const byDate = new Map<string, WellbeingRecord[]>();
  for (const record of assessments) {
    const day = wellbeingDate(record, timeZone);
    const entries = byDate.get(day) ?? [];
    entries.push(record);
    byDate.set(day, entries);
  }
  return <section aria-labelledby="history-heading">
    <div className="section-heading">
      <h1 id="history-heading">{copy.history}</h1>
      <button type="button" className="stats-link" onClick={onStatistics}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 3v18h18M7 16v-3m6 3V5m6 11V9" />
        </svg>
        {copy.statistics}
      </button>
    </div>
    <div className="date-nav panel">
      <button type="button" className="secondary" aria-label={copy.previous} onClick={() => onDateChange(shiftLocalDate(date, -1))}>‹</button>
      <label htmlFor="history-date">{copy.date}<input id="history-date" type="date" value={date} onChange={(event) => { if (event.target.value) onDateChange(event.target.value); }} /></label>
      <button type="button" className="secondary" aria-label={copy.next} onClick={() => onDateChange(shiftLocalDate(date, 1))}>›</button>
    </div>
    <div className="record-list wellbeing-history"><h2>{copy.wellbeing}</h2>
      {assessments.length === 0 ? <p className="panel empty">{copy.emptyWellbeing}</p> : [...byDate.entries()].reverse().map(([day, records]) =>
        <div className="record-list" key={day}><h3>{formatLocalDate(day, language)}</h3>{records.map((record) =>
        editing?.id === record.id ? <WellbeingSection key={record.id} record={record} onCancel={() => setEditing(null)}
          onSave={async (input) => { await onUpdateWellbeing(record.id, input); setEditing(null); }} /> :
          <article className="panel" key={record.id}>
            <p><strong>{copy.wellbeingScore}: {record.score}/10</strong></p>
            <p>{record.recordedAt ? <time dateTime={record.recordedAt}>{formatTimestamp(record.recordedAt, timeZone, language)}</time> : copy.unknownTime}</p>
            {record.note && <p className="wellbeing-note">{record.note}</p>}
            <div className="button-row"><button type="button" className="secondary" onClick={() => setEditing(record)}>{copy.edit}</button>
              <button type="button" className="danger-outline" onClick={() => { setDeleteError(false); setDeleting(record); }}>{copy.delete}</button></div>
          </article>)}</div>)}
    </div>
    {groups.length === 0 ? <p className="panel empty">{copy.emptyHistory}</p> : groups.map((group) =>
      <div key={group.date} className="record-list"><h2>{formatLocalDate(group.date, language)}</h2>
        {group.medications.map((record) => <MedicationCard key={record.id} record={record} timeZone={timeZone}
          onEdit={() => onEdit(record)} onDelete={() => onDelete(record)} />)}</div>)}
    {deleting && <ConfirmDelete title={copy.confirmWellbeingDelete} onConfirm={confirmDelete} onCancel={() => setDeleting(null)} pending={pending} error={deleteError ? copy.deleteError : ""} />}
  </section>;
}
