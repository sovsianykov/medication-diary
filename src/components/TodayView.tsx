import type { MedicationRecord } from "../lib/domain";
import { usePreferences } from "../lib/ui/PreferencesContext";
import { MedicationCard } from "./MedicationCard";

export function TodayView({ records, timeZone, onAdd, onEdit, onDelete }: {
  records: MedicationRecord[]; timeZone: string; onAdd: () => void;
  onEdit: (record: MedicationRecord) => void; onDelete: (record: MedicationRecord) => void;
}) {
  const { copy } = usePreferences();
  return <section aria-labelledby="today-heading">
    <div className="section-heading"><h1 id="today-heading">{copy.today}</h1><button type="button" onClick={onAdd}>{copy.add}</button></div>
    {records.length === 0 ? <p className="panel empty">{copy.emptyToday}</p> :
      <div className="record-list">{records.map((record) => <MedicationCard key={record.id} record={record} timeZone={timeZone}
        onEdit={() => onEdit(record)} onDelete={() => onDelete(record)} />)}</div>}
  </section>;
}
