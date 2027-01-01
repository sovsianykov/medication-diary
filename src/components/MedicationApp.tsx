"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyRecord, LocalDate, MedicationRecord, WellbeingRecord } from "../lib/domain";
import { createMedicationRepository } from "../lib/storage";
import type { LocalMedicationRepository } from "../lib/storage";
import { usePreferences } from "../lib/ui/PreferencesContext";
import { activeTimeZone, localDateNow } from "../lib/ui/time";
import { ConfirmDelete } from "./ConfirmDelete";
import { HistoryView } from "./HistoryView";
import { MedicationForm } from "./MedicationForm";
import { SettingsView } from "./SettingsView";
import { TodayView } from "./TodayView";
import { HomeView } from "./HomeView";

type View = "home" | "today" | "history" | "settings";

export function MedicationApp() {
  const { copy } = usePreferences();
  const [view, setView] = useState<View>("home");
  const [timeZone, setTimeZone] = useState("");
  const [today, setToday] = useState<LocalDate>("");
  const [historyDate, setHistoryDate] = useState<LocalDate>("");
  const [ready, setReady] = useState(false);
  const [groups, setGroups] = useState<DailyRecord[]>([]);
  const [assessments, setAssessments] = useState<WellbeingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [editing, setEditing] = useState<MedicationRecord | "new" | null>(null);
  const [deleting, setDeleting] = useState<MedicationRecord | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [revision, setRevision] = useState(0);
  const repository = useRef<LocalMedicationRepository | null>(null);
  const deleteLock = useRef(false);
  const wellbeingCreateLock = useRef(false);

  useEffect(() => {
    let active = true;
    const zone = activeTimeZone();
    const date = localDateNow(zone);
    try {
      const instance = createMedicationRepository();
      repository.current = instance;
      queueMicrotask(() => { if (active) { setTimeZone(zone); setToday(date); setHistoryDate(date); setReady(true); } });
    } catch { queueMicrotask(() => { if (active) { setError("loadError"); setLoading(false); } }); }
    return () => { active = false; repository.current?.close(); repository.current = null; };
  }, []);

  useEffect(() => {
    function refreshClock() {
      const zone = activeTimeZone();
      const date = localDateNow(zone);
      setTimeZone((current) => current === zone ? current : zone);
      setToday((current) => current === date ? current : date);
    }
    const timer = window.setInterval(refreshClock, 60_000);
    document.addEventListener("visibilitychange", refreshClock);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refreshClock); };
  }, []);

  const selectedDate = view === "today" ? today : historyDate;
  useEffect(() => {
    if (!ready || !timeZone || !selectedDate || (view !== "today" && view !== "history")) return;
    const instance = repository.current;
    if (!instance) return;
    let active = true;
    Promise.all([instance.listDailyRecords(selectedDate, selectedDate, timeZone),
      view === "history" ? instance.listWellbeingByDateRange("0001-01-01", "9999-12-31", timeZone) : Promise.resolve([])]).then(([result, wellbeing]) => {
      if (active) { setGroups(result); setAssessments(wellbeing); setError(""); setLoading(false); }
    }).catch(() => { if (active) { setError("loadError"); setLoading(false); } });
    return () => { active = false; };
  }, [ready, timeZone, selectedDate, view, revision]);

  function navigate(next: View) {
    if (next === view && !editing) return;
    setView(next); setEditing(null); setDeleting(null); setFeedback("");
    setLoading(next !== view && (next === "today" || next === "history"));
  }
  function edit(record: MedicationRecord) { setEditing(record); setFeedback(""); }
  function remove(record: MedicationRecord) { setDeleting(record); setDeleteError(""); }
  async function save(record: MedicationRecord) {
    const instance = repository.current;
    if (!instance) throw new Error("Repository unavailable");
    await instance.save(record);
    setEditing(null); setFeedback("saved"); setLoading(true); setRevision((value) => value + 1);
  }
  async function confirmDelete() {
    if (deleteLock.current || !deleting || !repository.current) return;
    deleteLock.current = true; setDeletePending(true); setDeleteError("");
    try {
      await repository.current.delete(deleting.id);
      setDeleting(null); setEditing(null); setFeedback("deleted"); setLoading(true); setRevision((value) => value + 1);
    } catch { setDeleteError("deleteError"); }
    finally { deleteLock.current = false; setDeletePending(false); }
  }

  async function createBackup() {
    const instance = repository.current;
    if (!instance) throw new Error("Repository unavailable");
    return instance.createBackup();
  }
  function prepareRestore(json: string) {
    const instance = repository.current;
    if (!instance) throw new Error("Repository unavailable");
    return instance.prepareRestore(json);
  }
  async function replaceFromBackup(prepared: Parameters<LocalMedicationRepository["replaceFromBackup"]>[0]) {
    const instance = repository.current;
    if (!instance) throw new Error("Repository unavailable");
    return instance.replaceFromBackup(prepared);
  }

  async function createWellbeing(input: { score: number; note: string | null }) {
    if (!repository.current) throw new Error("Repository unavailable");
    if (wellbeingCreateLock.current) throw new Error("Save already in progress");
    wellbeingCreateLock.current = true;
    try {
      await repository.current.createWellbeing(input);
      setRevision((value) => value + 1);
      navigate("today");
    } finally { wellbeingCreateLock.current = false; }
  }
  async function updateWellbeing(id: string, input: { score: number; note: string | null }) {
    if (!repository.current) throw new Error("Repository unavailable");
    await repository.current.updateWellbeing(id, input);
    setRevision((value) => value + 1);
  }
  async function deleteWellbeing(id: string) {
    if (!repository.current) throw new Error("Repository unavailable");
    await repository.current.deleteWellbeing(id);
    setRevision((value) => value + 1);
  }
  const records = groups.flatMap((group) => group.medications);
  return <div className="app-shell"><header className="app-header"><div className="app-brand">{copy.app}</div></header>
    <main id="main-content" className="app-main">
      {feedback && <p className="notice success" role="status">{feedback && copy[feedback as keyof typeof copy]}</p>}
      {view !== "settings" && view !== "home" && error && <div className="notice error" role="alert"><p>{error && copy[error as keyof typeof copy]}</p><button type="button" className="secondary" onClick={() => { setError(""); setLoading(true); setRevision((value) => value + 1); }}>{copy.retry}</button></div>}
      {view !== "settings" && view !== "home" && loading ? <p className="panel empty" role="status">{copy.loading}</p> : null}
      {view === "home" && <HomeView onSave={createWellbeing} onSkip={() => navigate("today")} />}
      {view === "today" && !loading && !error && !editing && <TodayView records={records} timeZone={timeZone} onAdd={() => setEditing("new")} onEdit={edit} onDelete={remove} />}
      {view === "history" && !loading && !error && !editing && <HistoryView key={historyDate} assessments={assessments} onUpdateWellbeing={updateWellbeing} onDeleteWellbeing={deleteWellbeing} groups={groups} date={historyDate} timeZone={timeZone} onDateChange={(date) => { if (date !== historyDate) { setHistoryDate(date); setLoading(true); } }} onEdit={edit} onDelete={remove} />}
      {view === "settings" && timeZone && ready && <SettingsView timeZone={timeZone} createBackup={createBackup} prepareRestore={prepareRestore} replaceFromBackup={replaceFromBackup} onRestore={() => { setGroups([]); setRevision((value) => value + 1); }} />}
      {editing && <MedicationForm key={editing === "new" ? "new" : editing.id} record={editing === "new" ? undefined : editing} timeZone={timeZone} onSave={save} onCancel={() => setEditing(null)} />}
    </main>
    <nav className="bottom-nav" aria-label={copy.navigation}>
      {(["home", "today", "history", "settings"] as const).map((item) => <button key={item} type="button" aria-current={view === item ? "page" : undefined}
        className={view === item ? "active" : ""} onClick={() => navigate(item)}>{item === "settings" ? copy.settingsNav : copy[item]}</button>)}
    </nav>
    {deleting && <ConfirmDelete onConfirm={confirmDelete} onCancel={() => setDeleting(null)} pending={deletePending} error={deleteError ? copy[deleteError as keyof typeof copy] : ""} />}
  </div>;
}
