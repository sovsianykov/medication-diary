"use client";

import { useRef, useState } from "react";
import { validateMedicationRecord } from "../lib/domain";
import type { MedicationRecord, ValidationIssue } from "../lib/domain";
import { usePreferences } from "../lib/ui/PreferencesContext";
import { DOSAGE_OPTIONS, MEDICATION_OPTIONS } from "../lib/ui/medication-options";
import { editableWallTime, offsetChoices, timestampNowWithOffset } from "../lib/ui/time";

type TimeKey = "takenAt" | "effectStartedAt" | "effectEndedAt";
type TimeDraft = { wall: string; original: string | null; selected: string };

function initialTime(value: string | null, timeZone: string): TimeDraft {
  return { wall: value ? editableWallTime(value, timeZone) : "", original: value, selected: "" };
}

export function MedicationForm({ record, timeZone, onSave, onCancel }: {
  record?: MedicationRecord;
  timeZone: string;
  onSave: (record: MedicationRecord) => Promise<void>;
  onCancel: () => void;
}) {
  const { copy } = usePreferences();
  const [name, setName] = useState(record?.medicationName ?? "");
  const [dosage, setDosage] = useState(record?.dosage ?? "");
  const [times, setTimes] = useState<Record<TimeKey, TimeDraft>>(() => ({
    takenAt: initialTime(record?.takenAt ?? timestampNowWithOffset(), timeZone),
    effectStartedAt: initialTime(record?.effectStartedAt ?? null, timeZone),
    effectEndedAt: initialTime(record?.effectEndedAt ?? null, timeZone),
  }));
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);

  function updateTime(key: TimeKey, value: TimeDraft) {
    setTimes((current) => ({ ...current, [key]: value }));
    setIssues((current) => current.filter((issue) => issue.field !== key));
  }

  function resolveTime(key: TimeKey): string | null {
    const draft = times[key];
    if (!draft.wall) return null;
    if (draft.original && draft.wall === editableWallTime(draft.original, timeZone)) return draft.original;
    const choices = offsetChoices(draft.wall, timeZone);
    return choices.find((choice) => choice === draft.selected) ?? choices[0] ?? "";
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const candidate: MedicationRecord = {
      id: record?.id ?? crypto.randomUUID(), medicationName: name, dosage,
      takenAt: resolveTime("takenAt") ?? "", effectStartedAt: resolveTime("effectStartedAt"),
      effectEndedAt: resolveTime("effectEndedAt"),
    };
    const found = validateMedicationRecord(candidate);
    setIssues(found);
    if (found.length) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try { await onSave(candidate); }
    catch { setError("saveError"); }
    finally { submitting.current = false; setPending(false); }
  }

  function textError(field: keyof MedicationRecord) {
    const issue = issues.find((item) => item.field === field);
    return issue ? copy[issue.code] : "";
  }

  function timeField(key: TimeKey, label: string, markLabel?: string) {
    const value = times[key];
    const choices = value.wall ? offsetChoices(value.wall, timeZone) : [];
    const originalChoice = value.original && value.wall === editableWallTime(value.original, timeZone);
    return <div className="field" key={key}>
      <label htmlFor={key}>{label}</label>
      <input id={key} type="datetime-local" step="1" value={value.wall} required={key === "takenAt"}
        aria-invalid={Boolean(textError(key))} aria-describedby={textError(key) ? `${key}-error` : undefined}
        onChange={(event) => updateTime(key, { wall: event.target.value, original: null, selected: "" })} />
      {choices.length > 1 && !originalChoice && <div className="field">
        <label htmlFor={`${key}-offset`}>{copy.ambiguous}</label>
        <select id={`${key}-offset`} value={value.selected || choices[0]}
          onChange={(event) => updateTime(key, { ...value, selected: event.target.value })}>
          {choices.map((choice) => <option key={choice} value={choice}>{copy.offset} UTC{choice.slice(-6)}</option>)}
        </select>
      </div>}
      {value.wall && choices.length === 0 && <p className="field-error" role="alert">{copy.invalid_timestamp}</p>}
      {textError(key) && <p id={`${key}-error`} className="field-error" role="alert">{textError(key)}</p>}
      {markLabel && <div className="button-row">
        <button type="button" className="secondary" onClick={() => updateTime(key, initialTime(timestampNowWithOffset(), timeZone))}>{markLabel}</button>
        {value.wall && <button type="button" className="text-button" onClick={() => updateTime(key, initialTime(null, timeZone))}>{copy.clearTime}</button>}
      </div>}
    </div>;
  }

  const legacyName = record?.medicationName && !MEDICATION_OPTIONS.some((option) => option === record.medicationName)
    ? record.medicationName : null;
  const legacyDosage = record?.dosage && !DOSAGE_OPTIONS.some((option) => option === record.dosage)
    ? record.dosage : null;

  return <form className="record-form panel" onSubmit={submit} noValidate>
    <h2>{record ? copy.edit : copy.add}</h2>
    <div className="field"><label htmlFor="medicationName">{copy.medicationName}</label>
      <select id="medicationName" value={name} onChange={(event) => { setName(event.target.value); setIssues((current) => current.filter((issue) => issue.field !== "medicationName")); }} required
        aria-invalid={Boolean(textError("medicationName"))} aria-describedby={textError("medicationName") ? "name-error" : undefined}>
        <option value="">{copy.selectMedication}</option>
        {legacyName && <option value={legacyName}>{legacyName}</option>}
        {MEDICATION_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
      {textError("medicationName") && <p id="name-error" className="field-error" role="alert">{textError("medicationName")}</p>}
    </div>
    <div className="field"><label htmlFor="dosage">{copy.dosage}</label>
      <select id="dosage" value={dosage} onChange={(event) => { setDosage(event.target.value); setIssues((current) => current.filter((issue) => issue.field !== "dosage")); }} required
        aria-invalid={Boolean(textError("dosage"))} aria-describedby={textError("dosage") ? "dosage-error" : undefined}>
        <option value="">{copy.selectDosage}</option>
        {legacyDosage && <option value={legacyDosage}>{legacyDosage}</option>}
        {DOSAGE_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
      {textError("dosage") && <p id="dosage-error" className="field-error" role="alert">{textError("dosage")}</p>}
    </div>
    {timeField("takenAt", copy.takenAt)}
    {timeField("effectStartedAt", copy.effectStartedAt, copy.markStartNow)}
    {timeField("effectEndedAt", copy.effectEndedAt, copy.markEndNow)}
    {error && <p className="notice error" role="alert">{copy.saveError}</p>}
    <div className="button-row"><button type="submit" disabled={pending}>{pending ? copy.saving : copy.save}</button>
      <button type="button" className="secondary" onClick={onCancel} disabled={pending}>{copy.cancel}</button></div>
  </form>;
}
