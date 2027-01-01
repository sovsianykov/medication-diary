"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { canOfferInstall, hasWaitingUpdate, networkState, readWorkerStatus, registerProductionWorker } from "./pwa";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type PwaStatus = {
  online: boolean | null;
  ready: boolean;
  version: string | null;
  update: boolean;
  standalone: boolean | null;
  ios: boolean;
  canInstall: boolean;
  installResult: "accepted" | "dismissed" | "error" | null;
  install: () => Promise<void>;
};
const PwaContext = createContext<PwaStatus | null>(null);

export function PwaProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [version, setVersion] = useState<string | null>(null);
  const [update, setUpdate] = useState(false);
  const [standalone, setStandalone] = useState<boolean | null>(null);
  const [ios, setIos] = useState(false);
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [installResult, setInstallResult] = useState<PwaStatus["installResult"]>(null);

  useEffect(() => {
    let alive = true;
    let registration: ServiceWorkerRegistration | undefined;
    const watched = new Set<ServiceWorker>();
    const onNetwork = () => { const state = networkState(navigator.onLine); setOnline(state === "unknown" ? null : state === "online"); };
    const media = typeof window.matchMedia === "function" ? window.matchMedia("(display-mode: standalone)") : null;
    const display = () => {
      const safariStandalone = (navigator as Navigator & { standalone?: boolean }).standalone;
      setStandalone(media?.matches || safariStandalone === true ? true : media || typeof safariStandalone === "boolean" ? false : null);
    };
    const onPrompt = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent); setInstallResult(null); };
    const onInstalled = () => { setPrompt(null); setInstallResult("accepted"); display(); };
    const onWorkerState = () => { if (alive && registration) { setUpdate(hasWaitingUpdate(registration)); queryController(); } };
    const watch = () => {
      if (!registration || !alive) return;
      setUpdate(hasWaitingUpdate(registration));
      const worker = registration.installing;
      if (worker && !watched.has(worker)) { watched.add(worker); worker.addEventListener("statechange", onWorkerState); }
    };
    const queryController = () => {
      setReady(false); setVersion(null);
      const worker = navigator.serviceWorker.controller || registration?.active;
      if (!worker) return;
      const channel = new MessageChannel();
      const timeout = window.setTimeout(() => channel.port1.close(), 5000);
      channel.port1.onmessage = (event: MessageEvent) => {
        window.clearTimeout(timeout); channel.port1.close();
        const controller = navigator.serviceWorker.controller;
        const status = readWorkerStatus(event.data, controller === worker);
        if (alive && status && (controller === worker || (!controller && registration?.active === worker))) {
          setVersion(status.version); setReady(status.ready);
        }
      };
      worker.postMessage({ type: "PWA_STATUS" }, [channel.port2]);
    };
    queueMicrotask(() => {
      if (!alive) return;
      onNetwork(); display();
      setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    });
    window.addEventListener("online", onNetwork); window.addEventListener("offline", onNetwork);
    window.addEventListener("beforeinstallprompt", onPrompt); window.addEventListener("appinstalled", onInstalled);
    media?.addEventListener?.("change", display);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("controllerchange", queryController);
      queueMicrotask(() => { if (alive) queryController(); });
      const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
      void registerProductionWorker(process.env.NODE_ENV, base, navigator.serviceWorker).then((result) => {
        if (!alive || !result) return;
        registration = result;
        result.addEventListener("updatefound", watch);
        watch(); queryController();
      }).catch(() => { /* An existing controlling worker remains usable. */ });
    }
    return () => {
      alive = false;
      window.removeEventListener("online", onNetwork); window.removeEventListener("offline", onNetwork);
      window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled);
      media?.removeEventListener?.("change", display);
      if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("controllerchange", queryController);
      registration?.removeEventListener("updatefound", watch);
      watched.forEach((worker) => worker.removeEventListener("statechange", onWorkerState));
    };
  }, []);

  const install = useCallback(async () => {
    if (!prompt) return;
    setPrompt(null);
    try { await prompt.prompt(); setInstallResult((await prompt.userChoice).outcome); }
    catch { setInstallResult("error"); }
  }, [prompt]);
  return <PwaContext.Provider value={{ online, ready, version, update, standalone, ios, canInstall: canOfferInstall(Boolean(prompt), standalone), installResult, install }}>{children}</PwaContext.Provider>;
}

export function usePwa(): PwaStatus {
  const value = useContext(PwaContext);
  if (!value) throw new Error("PwaProvider is missing");
  return value;
}
