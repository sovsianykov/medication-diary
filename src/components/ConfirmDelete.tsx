import { copy } from "../lib/ui/copy";

export function ConfirmDelete({ onConfirm, onCancel, pending, error }: {
  onConfirm: () => void; onCancel: () => void; pending: boolean; error: string;
}) {
  return <div className="dialog-backdrop"><div className="panel dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-description">
    <h2 id="delete-title">{copy.confirmDelete}</h2><p id="delete-description">{copy.confirmDeleteBody}</p>
    {error && <p className="notice error" role="alert">{error}</p>}
    <div className="button-row"><button type="button" className="danger" onClick={onConfirm} disabled={pending}>{pending ? copy.saving : copy.delete}</button>
      <button type="button" className="secondary" onClick={onCancel} disabled={pending}>{copy.cancel}</button></div>
  </div></div>;
}
