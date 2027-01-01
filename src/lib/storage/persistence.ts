export type PersistenceStatus = "granted" | "not-granted" | "unsupported";

export async function getPersistenceStatus(): Promise<PersistenceStatus> {
  if (typeof navigator === "undefined" || typeof navigator.storage?.persisted !== "function") {
    return "unsupported";
  }
  return await navigator.storage.persisted() ? "granted" : "not-granted";
}

export async function requestPersistentStorage(): Promise<PersistenceStatus> {
  if (typeof navigator === "undefined" || typeof navigator.storage?.persist !== "function") {
    return "unsupported";
  }
  return await navigator.storage.persist() ? "granted" : "not-granted";
}
