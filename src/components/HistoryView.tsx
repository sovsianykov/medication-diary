import type { DailyRecord, LocalDate, MedicationRecord } from "../lib/domain";
import { copy } from "../lib/ui/copy";
import { shiftLocalDate } from "../lib/ui/time";
import { MedicationCard } from "./MedicationCard";

export function HistoryView({ groups, date, timeZone, onDateChange, onEdit, onDelete }: {
  groups: DailyRecord[]; date: LocalDate; timeZone: string;
  onDateChange: (date: LocalDate) => void;
  onEdit: (record: MedicationRecord) => void; onDelete: (record: MedicationRecord) => void;
}) {
  return <section aria-labelledby="history-heading">
    <h1 id="history-heading">{copy.history}</h1>
    <div className="date-nav panel">
      <button type="button" className="secondary" aria-label={copy.previous} onClick={() => onDateChange(shiftLocalDate(date, -1))}>‹</button>
      <label htmlFor="history-date">{copy.date}<input id="history-date" type="date" value={date} onChange={(event) => { if (event.target.value) onDateChange(event.target.value); }} /></label>
      <button type="button" className="secondary" aria-label={copy.next} onClick={() => onDateChange(shiftLocalDate(date, 1))}>›</button>
    </div>
    {groups.length === 0 ? <p className="panel empty">{copy.emptyHistory}</p> : groups.map((group) =>
      <div key={group.date} className="record-list"><h2>{group.date}</h2>
        {group.medications.map((record) => <MedicationCard key={record.id} record={record} timeZone={timeZone}
          onEdit={() => onEdit(record)} onDelete={() => onDelete(record)} />)}</div>)}
  </section>;
}
