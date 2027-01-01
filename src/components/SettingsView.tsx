"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { BackupValidationError, getPersistenceStatus, requestPersistentStorage, getDemoSummary, generateDemoData, clearDemoData } from "../lib/storage";
import type { LocalMedicationRepository, PersistenceStatus, PreparedBackup } from "../lib/storage";
import type { DataMode } from "../lib/ui/preferences";
import { usePreferences } from "../lib/ui/PreferencesContext";
import { usePwa } from "../lib/ui/PwaContext";

interface SettingsViewProps {
  mode: DataMode;
  onSwitchMode: (mode: DataMode) => void;
  onDemoGenerated: () => void;
  timeZone: string;
  createBackup: LocalMedicationRepository["createBackup"];
  prepareRestore: LocalMedicationRepository["prepareRestore"];
  replaceFromBackup: LocalMedicationRepository["replaceFromBackup"];
  onRestore: () => void;
}

export function SettingsView({ mode, onSwitchMode, onDemoGenerated, timeZone, createBackup, prepareRestore, replaceFromBackup, onRestore }: SettingsViewProps) {
  const { copy, language, theme, setTheme, setLanguage } = usePreferences();
  const pwa = usePwa();
  const [demoSummary, setDemoSummary] = useState<Awaited<ReturnType<typeof getDemoSummary>> | null>(null);
  const [demoPending, setDemoPending] = useState(false);
  const [demoError, setDemoError] = useState(false);
  const [demoConfirm, setDemoConfirm] = useState<"clear" | "regenerate" | null>(null);
  const demoLock = useRef(false);
  const [status, setStatus] = useState<PersistenceStatus | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const [backupPending, setBackupPending] = useState(false);
  const [restorePending, setRestorePending] = useState(false);
  const [prepared, setPrepared] = useState<PreparedBackup | null>(null);
  const [backupMessage, setBackupMessage] = useState("");
  const [restoreMessage, setRestoreMessage] = useState<{ medicationCount: number; wellbeingCount: number | null } | null>(null);
  const [restoreError, setRestoreError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const fileRevision = useRef(0);
  const restoreLock = useRef(false);

  useEffect(() => {
    let active = true;
    getDemoSummary().then((summary) => { if (active) setDemoSummary(summary); })
      .catch(() => { if (active) setDemoError(true); });
    return () => { active = false; };
  }, []);

  async function runDemoOperation(operation: "generate" | "clear") {
    if (demoLock.current) return;
    demoLock.current = true; setDemoPending(true); setDemoError(false); setDemoConfirm(null);
    try {
      if (operation === "clear") await clearDemoData();
      else await generateDemoData();
      setDemoSummary(await getDemoSummary());
      if (operation === "generate") onDemoGenerated();
    } catch { setDemoError(true); }
    finally { demoLock.current = false; setDemoPending(false); }
  }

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
    setRestoreMessage(null);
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
    setRestoreMessage(null);
    setRestorePending(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function confirmRestore() {
    if (restoreLock.current || !prepared) return;
    restoreLock.current = true;
    setRestorePending(true);
    setRestoreError("");
    setRestoreMessage(null);
    try {
      const count = await replaceFromBackup(prepared);
      setPrepared(null);
      if (fileInput.current) fileInput.current.value = "";
      setRestoreMessage({ medicationCount: count, wellbeingCount: prepared.formatVersion === 2 ? prepared.wellbeingCount : null });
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

  const message = error ? copy.persistenceError : status === "granted" ? copy.persistenceGranted : status === "not-granted"
    ? copy.persistenceNotGranted : status === "unsupported" ? copy.persistenceUnsupported : copy.loading;
  return <section aria-labelledby="settings-heading"><h1 id="settings-heading">{copy.settings}</h1>
    <div className="panel settings-panel py-2"><h2>{copy.appStatus}</h2>
      <dl>
        <dt>{copy.appVersion}</dt><dd>{pwa.version || copy.statusUnknown}</dd>
        <dt>{copy.networkStatus}</dt><dd>{pwa.online === null ? copy.statusUnknown : pwa.online ? copy.networkOnline : copy.networkOffline}</dd>
        <dt>{copy.offlineStatus}</dt><dd>{pwa.ready ? copy.offlineReady : copy.offlineNotReady}</dd>
        <dt>{copy.installStatus}</dt><dd>{pwa.standalone ? copy.installed : copy.installUnknown}</dd>
        <dt>{copy.persistence}</dt><dd>{message}</dd>
        <dt>{copy.dataMode}</dt><dd>{mode === "demo" ? copy.demoMode : copy.personalMode}</dd>
        <dt>{copy.updateStatus}</dt><dd>{pwa.update ? copy.updateAvailable : copy.updateNone}</dd>
      </dl>
      {pwa.canInstall && !pwa.standalone && <button className="my-2" type="button" onClick={() => void pwa.install()}>{copy.installAvailable}</button>}
      {pwa.ios && !pwa.standalone && <p>{copy.iosInstall}</p>}
      {pwa.installResult && <p role="status">{pwa.installResult === "accepted" ? copy.installAccepted : pwa.installResult === "dismissed" ? copy.installDismissed : copy.installError}</p>}
    </div>
    <div className="panel settings-panel"><h2>{copy.demoMode}</h2>
      <p>{copy.demoDescription}</p>
      <button type="button" className="secondary" disabled={demoPending || backupPending || restorePending} onClick={() => onSwitchMode(mode === "demo" ? "personal" : "demo")}>{mode === "demo" ? copy.demoDisable : copy.demoEnable}</button>
      {demoSummary && <div className="demo-summary" aria-live="polite">
        <p>{copy.demoMedicationCount}: {new Intl.NumberFormat(language).format(demoSummary.medicationCount)}</p>
        <p>{copy.demoWellbeingCount}: {new Intl.NumberFormat(language).format(demoSummary.wellbeingCount)}</p>
        <p>{copy.demoDateRange}: {demoSummary.startDate && demoSummary.endDate ? `${demoSummary.startDate} – ${demoSummary.endDate}` : copy.demoEmpty}</p>
      </div>}
      {mode === "demo" && demoSummary && <div className="button-row">
        {demoSummary.medicationCount + demoSummary.wellbeingCount === 0
          ? <button type="button" disabled={demoPending} onClick={() => void runDemoOperation("generate")}>{copy.demoGenerate}</button>
          : <button type="button" disabled={demoPending} onClick={() => setDemoConfirm("regenerate")}>{copy.demoRegenerate}</button>}
        <button type="button" className="secondary" disabled={demoPending || demoSummary.medicationCount + demoSummary.wellbeingCount === 0} onClick={() => setDemoConfirm("clear")}>{copy.demoClear}</button>
      </div>}
      {demoConfirm && <div className="restore-preview" role="group" aria-label={demoConfirm === "clear" ? copy.demoConfirmClear : copy.demoConfirmRegenerate}>
        <p>{demoConfirm === "clear" ? copy.demoConfirmClear : copy.demoConfirmRegenerate}</p><div className="button-row">
          <button type="button" className="danger" disabled={demoPending} onClick={() => void runDemoOperation(demoConfirm === "clear" ? "clear" : "generate")}>{copy.demoConfirm}</button>
          <button type="button" className="secondary" disabled={demoPending} onClick={() => setDemoConfirm(null)}>{copy.cancel}</button>
        </div></div>}
      {demoPending && <p role="status">{copy.loading}</p>}
      {demoError && <p className="notice error" role="alert">{copy.demoError}</p>}
    </div>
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
      {mode === "demo" && <p>{copy.demoBackup}</p>}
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
      {restoreMessage && <p className="notice success" role="status">{copy.backupRestored} {copy.backupRecordCount}: {new Intl.NumberFormat(language).format(restoreMessage.medicationCount)}. {restoreMessage.wellbeingCount !== null && <>{copy.backupWellbeingCount}: {new Intl.NumberFormat(language).format(restoreMessage.wellbeingCount)}.</>}</p>}
      {prepared && <div className="restore-preview" role="group" aria-label={copy.restorePreview}>
        <p><strong>{copy.backupRecordCount}: {new Intl.NumberFormat(language).format(prepared.recordCount)}</strong></p>
        <p><strong>{copy.backupWellbeingCount}: {prepared.formatVersion === 2 ? new Intl.NumberFormat(language).format(prepared.wellbeingCount) : copy.backupNotIncluded}</strong></p>
        <p>{prepared.formatVersion === 1 ? copy.restoreLegacyWarning : copy.restoreReplaceWarning}</p>
        <div className="button-row">
          <button type="button" className="danger" onClick={confirmRestore} disabled={restorePending}>{copy.restoreConfirm}</button>
          <button type="button" className="secondary" onClick={cancelRestore} disabled={restorePending}>{copy.cancel}</button>
        </div>
      </div>}
    </div>
  </section>;
}
