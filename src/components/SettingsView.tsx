"use client";

import { useEffect, useState } from "react";
import { getPersistenceStatus, requestPersistentStorage } from "../lib/storage";
import type { PersistenceStatus } from "../lib/storage";
import { copy } from "../lib/ui/copy";

export function SettingsView({ timeZone }: { timeZone: string }) {
  const [status, setStatus] = useState<PersistenceStatus | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    getPersistenceStatus().then((result) => { if (active) setStatus(result); })
      .catch(() => { if (active) setError(copy.persistenceError); });
    return () => { active = false; };
  }, [revision]);
  async function request() {
    if (pending) return;
    setPending(true); setError("");
    try { setStatus(await requestPersistentStorage()); }
    catch { setError(copy.persistenceError); }
    finally { setPending(false); }
  }
  const message = status === "granted" ? copy.persistenceGranted : status === "not-granted"
    ? copy.persistenceNotGranted : status === "unsupported" ? copy.persistenceUnsupported : error ? copy.persistenceError : copy.loading;
  return <section aria-labelledby="settings-heading"><h1 id="settings-heading">{copy.settings}</h1>
    <div className="panel settings-panel"><h2>{copy.timeZone}</h2><p>{timeZone}</p></div>
    <div className="panel settings-panel"><h2>{copy.persistence}</h2><p aria-live="polite">{message}</p>
      {error && <div className="notice error" role="alert"><button type="button" className="secondary" onClick={() => { setError(""); setStatus(null); setRevision((value) => value + 1); }}>{copy.retry}</button></div>}
      {status !== "unsupported" && status !== "granted" && <button type="button" onClick={request} disabled={pending}>{copy.requestPersistence}</button>}
      <p className="muted">{copy.eviction}</p>
    </div>
  </section>;
}
