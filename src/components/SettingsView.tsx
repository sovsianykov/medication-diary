"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { BackupValidationError, getPersistenceStatus, requestPersistentStorage } from "../lib/storage";
import type { LocalMedicationRepository, PersistenceStatus, PreparedBackup } from "../lib/storage";
import { usePreferences } from "../lib/ui/PreferencesContext";

interface SettingsViewProps {
  timeZone: string;
  createBackup: LocalMedicationRepository["createBackup"];
  prepareRestore: LocalMedicationRepository["prepareRestore"];
  replaceFromBackup: LocalMedicationRepository["replaceFromBackup"];
  onRestore: () => void;
}

export function SettingsView({ timeZone, createBackup, prepareRestore, replaceFromBackup, onRestore }: SettingsViewProps) {
  const { copy, language, theme, setTheme, setLanguage } = usePreferences();
  const [status, setStatus] = useState<PersistenceStatus | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const [backupPending, setBackupPending] = useState(false);
  const [restorePending, setRestorePending] = useState(false);
  const [prepared, setPrepared] = useState<PreparedBackup | null>(null);
  const [backupMessage, setBackupMessage] = useState("");
  const [restoreMessage, setRestoreMessage] = useState("");
  const [restoreError, setRestoreError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const fileRevision = useRef(0);
  const restoreLock = useRef(false);

  useEffect(() => {
    let active = true;
    getPersistenceStatus().then((result) => { if (active) setStatus(result); })
      .catch(() => { if (active) setError("persistenceError"); });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => () => { fileRevision.current += 1; }, []);

  async function request() {
    if (pending) return;
    setPending(true); setError("");
    try { setStatus(await requestPersistentStorage()); }
    catch { setError("persistenceError"); }
    finally { setPending(false); }
  }

  async function downloadBackup() {
    if (backupPending) return;
    setBackupPending(true); setBackupMessage("");
    try {
      const { json, filename } = await createBackup();
      const url = URL.createObjectURL(new Blob([json], { type: "application/json;charset=utf-8" }));
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.append(link);
        try { link.click(); }
        finally { link.remove(); }
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      setBackupMessage("backupCreated");
    } catch {
      setBackupMessage("backupError");
    } finally {
      setBackupPending(false);
    }
  }

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    const selection = ++fileRevision.current;
    setPrepared(null);
    setRestoreError("");
    setRestoreMessage("");
    if (!file) return;
    setRestorePending(true);
    let contents: string;
    try {
      contents = await file.text();
    } catch {
      if (selection === fileRevision.current) {
        setRestoreError("backupReadError");
        setRestorePending(false);
      }
      return;
    }
    if (selection !== fileRevision.current) return;
    try {
      setPrepared(prepareRestore(contents));
    } catch (reason) {
      setRestoreError(reason instanceof BackupValidationError && reason.code === "unsupported_version"
        ? "backupUnsupported" : "backupInvalid");
    } finally {
      setRestorePending(false);
    }
  }

  function cancelRestore() {
    if (restoreLock.current) return;
    fileRevision.current += 1;
    setPrepared(null);
    setRestoreError("");
    setRestoreMessage("");
    setRestorePending(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function confirmRestore() {
    if (restoreLock.current || !prepared) return;
    restoreLock.current = true;
    setRestorePending(true);
    setRestoreError("");
    setRestoreMessage("");
    try {
      const count = await replaceFromBackup(prepared);
      setPrepared(null);
      if (fileInput.current) fileInput.current.value = "";
      setRestoreMessage(String(count));
      onRestore();
    } catch (reason) {
      setRestoreError(reason instanceof BackupValidationError
        ? reason.code === "unsupported_version" ? "backupUnsupported" : "backupInvalid"
        : "backupRestoreError");
    } finally {
      restoreLock.current = false;
      setRestorePending(false);
    }
  }

  const message = status === "granted" ? copy.persistenceGranted : status === "not-granted"
    ? copy.persistenceNotGranted : status === "unsupported" ? copy.persistenceUnsupported : error ? copy.persistenceError : copy.loading;
  return <section aria-labelledby="settings-heading"><h1 id="settings-heading">{copy.settings}</h1>
    <div className="panel settings-panel"><h2>{copy.theme}</h2><div className="theme-choices" role="group" aria-label={copy.theme}>
      {(["light", "dark-purple"] as const).map((value) => <button key={value} type="button" className={`theme-choice ${theme === value ? "selected" : ""}`} aria-pressed={theme === value} onClick={() => setTheme(value)}><span className={`theme-preview ${value}`} aria-hidden="true"><i /><i /></span>{value === "light" ? copy.light : copy.darkPurple}</button>)}
    </div></div>
    <div className="panel settings-panel"><div className="field"><label htmlFor="language">{copy.language}</label><select id="language" value={language} onChange={(event) => setLanguage(event.target.value as "ru" | "en" | "uk")}><option value="ru">Русский</option><option value="en">English</option><option value="uk">Українська</option></select></div></div>
    <div className="panel settings-panel"><h2>{copy.timeZone}</h2><p>{timeZone}</p></div>
    <div className="panel settings-panel"><h2>{copy.persistence}</h2><p aria-live="polite">{message}</p>
      {error && <div className="notice error" role="alert"><button type="button" className="secondary" onClick={() => { setError(""); setStatus(null); setRevision((value) => value + 1); }}>{copy.retry}</button></div>}
      {status !== "unsupported" && status !== "granted" && <button type="button" onClick={request} disabled={pending}>{copy.requestPersistence}</button>}
      <p className="muted">{copy.eviction}</p>
    </div>
    <div className="panel settings-panel"><h2>{copy.backup}</h2>
      <p>{copy.backupDescription}</p>
      <p className="backup-warning">{copy.backupPrivacyWarning}</p>
      <button type="button" onClick={downloadBackup} disabled={backupPending}>{backupPending ? copy.backupCreating : copy.backupDownload}</button>
      {backupMessage && <p className={backupMessage === "backupError" ? "notice error" : "notice success"} role={backupMessage === "backupError" ? "alert" : "status"}>{copy[backupMessage as keyof typeof copy]}</p>}
    </div>
    <div className="panel settings-panel"><h2>{copy.restore}</h2>
      <p>{copy.restoreDescription}</p>
      <div className="field"><label htmlFor="backup-file">{copy.backupFile}</label>
        <input ref={fileInput} id="backup-file" type="file" accept=".json,application/json" onChange={selectFile} disabled={restorePending} /></div>
      {restorePending && <p role="status">{prepared ? copy.backupRestoring : copy.backupChecking}</p>}
      {restoreError && <p className="notice error" role="alert">{copy[restoreError as keyof typeof copy]}</p>}
      {restoreMessage && <p className="notice success" role="status">{copy.backupRestored} {copy.backupRecordCount}: {new Intl.NumberFormat(language).format(Number(restoreMessage))}.</p>}
      {prepared && <div className="restore-preview" role="group" aria-label={copy.restorePreview}>
        <p><strong>{copy.backupRecordCount}: {new Intl.NumberFormat(language).format(prepared.recordCount)}</strong></p>
        <p>{copy.restoreReplaceWarning}</p>
        <div className="button-row">
          <button type="button" className="danger" onClick={confirmRestore} disabled={restorePending}>{copy.restoreConfirm}</button>
          <button type="button" className="secondary" onClick={cancelRestore} disabled={restorePending}>{copy.cancel}</button>
        </div>
      </div>}
    </div>
  </section>;
}
