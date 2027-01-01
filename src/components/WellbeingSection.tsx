import { useRef, useState, type FormEvent } from "react";
import type { WellbeingRecord } from "../lib/domain";
import { usePreferences } from "../lib/ui/PreferencesContext";

export function WellbeingSection({ record, onSave, onCancel, onSkip }: {
  record?: WellbeingRecord;
  onSave: (input: { score: number; note: string | null }) => Promise<void>;
  onCancel?: () => void;
  onSkip?: () => void;
}) {
  const { copy } = usePreferences();
  const [score, setScore] = useState<number | null>(record?.score ?? null);
  const [note, setNote] = useState(record?.note ?? "");
  const [status, setStatus] = useState<"ready" | "saving" | "error" | "missing">("ready");
  const lock = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    if (score === null) {
      setStatus("missing");
      event.currentTarget.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
      return;
    }
    lock.current = true;
    setStatus("saving");
    try { await onSave({ score, note: note.trim() ? note : null }); }
    catch { setStatus("error"); }
    finally { lock.current = false; }
  }
  return <section className="panel wellbeing" aria-labelledby="wellbeing-heading">
    <h2 id="wellbeing-heading">{copy.wellbeing}</h2>
    <form noValidate onSubmit={submit}>
      <fieldset disabled={status === "saving"}>
        <legend>{copy.wellbeingScore}</legend>
        <div className="score-grid">{Array.from({ length: 10 }, (_, index) => index + 1).map((value) =>
          <label key={value}><input type="radio" name="wellbeing-score" value={value} required
            aria-describedby={status === "missing" ? "score-error" : undefined} checked={score === value}
            onChange={() => { setScore(value); setStatus("ready"); }} /><span>{value}</span></label>)}</div>
        <div className="score-labels"><span>{copy.wellbeingLow}</span><span>{copy.wellbeingHigh}</span></div>
        {status === "missing" && <p className="notice error" id="score-error" role="alert">{copy.wellbeingRequired}</p>}
        <div className="field"><label htmlFor="wellbeing-note">{copy.wellbeingNote}</label>
          <textarea id="wellbeing-note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></div>
        {status === "error" && <p className="notice error" role="alert">{copy.wellbeingSaveError}</p>}
        <div className="button-row"><button type="submit">{status === "saving" ? copy.saving : record ? copy.wellbeingUpdate : copy.saveContinue}</button>
          {onSkip && <button type="button" className="secondary" onClick={onSkip}>{copy.skip}</button>}
          {onCancel && <button type="button" className="secondary" onClick={onCancel}>{copy.cancel}</button>}</div>
      </fieldset>
    </form>
  </section>;
}
