export type WorkerStatus = { version: string | null; ready: boolean };

/** An active worker can identify the build, but only a controlling worker makes this page offline-ready. */
export function readWorkerStatus(data: unknown, controlsPage: boolean): WorkerStatus | null {
  if (!data || typeof data !== "object") return null;
  const value = data as { type?: unknown; version?: unknown; ready?: unknown };
  if (value.type !== "PWA_STATUS" || typeof value.version !== "string" || !value.version || typeof value.ready !== "boolean") return null;
  return { version: value.version, ready: controlsPage && value.ready };
}

export function networkState(online: boolean | undefined): "online" | "offline" | "unknown" {
  return online === true ? "online" : online === false ? "offline" : "unknown";
}

export function hasWaitingUpdate(registration: Pick<ServiceWorkerRegistration, "waiting"> | undefined): boolean {
  return Boolean(registration?.waiting);
}

export function canOfferInstall(hasPrompt: boolean, standalone: boolean | null): boolean {
  return hasPrompt && standalone !== true;
}

/** Register only production builds; development must never install a worker. */
export async function registerProductionWorker(
  environment: string | undefined,
  basePath: string,
  serviceWorker: Pick<ServiceWorkerContainer, "register"> | undefined,
): Promise<ServiceWorkerRegistration | null> {
  if (environment !== "production" || !serviceWorker) return null;
  return serviceWorker.register(`${basePath}/sw.js`, { scope: `${basePath}/`, updateViaCache: "none" });
}
