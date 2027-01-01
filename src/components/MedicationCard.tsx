import type { MedicationRecord } from "../lib/domain";
import { calculateEffectDurationMinutes, calculateOnsetMinutes } from "../lib/domain";
import { copy } from "../lib/ui/copy";
import { formatMinutes, formatTimestamp } from "../lib/ui/time";

export function MedicationCard({ record, timeZone, onEdit, onDelete }: {
  record: MedicationRecord; timeZone: string; onEdit: () => void; onDelete: () => void;
}) {
  const onset = calculateOnsetMinutes(record);
  const duration = calculateEffectDurationMinutes(record);
  return <article className="panel record-card">
    <div className="card-heading"><div><h3>{record.medicationName}</h3><p className="dose">{record.dosage}</p></div></div>
    <dl className="details">
      <div><dt>{copy.takenAt}</dt><dd>{formatTimestamp(record.takenAt, timeZone)}</dd></div>
      <div><dt>{copy.effectStartedAt}</dt><dd>{record.effectStartedAt ? formatTimestamp(record.effectStartedAt, timeZone) : copy.unknown}</dd></div>
      <div><dt>{copy.effectEndedAt}</dt><dd>{record.effectEndedAt ? formatTimestamp(record.effectEndedAt, timeZone) : copy.unknown}</dd></div>
      <div><dt>{copy.onset}</dt><dd>{onset === null ? copy.unknown : formatMinutes(onset)}</dd></div>
      <div><dt>{copy.duration}</dt><dd>{duration === null ? copy.unknown : formatMinutes(duration)}</dd></div>
    </dl>
    <div className="button-row"><button type="button" className="secondary" onClick={onEdit}>{copy.edit}</button>
      <button type="button" className="danger-outline" onClick={onDelete}>{copy.delete}</button></div>
  </article>;
}
