import assert from "node:assert/strict";
import test from "node:test";
import { dictionaries } from "./copy";
import { canOfferInstall, hasWaitingUpdate, networkState, readWorkerStatus, registerProductionWorker } from "./pwa";

test("offline readiness requires a valid status and a controlling worker", () => {
  const cached = { type: "PWA_STATUS", version: "build-a", ready: true };
  assert.deepEqual(readWorkerStatus(cached, false), { version: "build-a", ready: false });
  assert.deepEqual(readWorkerStatus(cached, true), { version: "build-a", ready: true });
  assert.deepEqual(readWorkerStatus({ ...cached, ready: false }, true), { version: "build-a", ready: false });
  assert.equal(readWorkerStatus({ ...cached, ready: "yes" }, true), null);
  assert.equal(readWorkerStatus({ ...cached, type: "other" }, true), null);
});

test("network connection is independent of offline readiness", () => {
  assert.equal(networkState(true), "online");
  assert.equal(networkState(false), "offline");
  assert.equal(networkState(undefined), "unknown");
  assert.equal(readWorkerStatus({ type: "PWA_STATUS", version: "a", ready: true }, true)?.ready, true);
});

test("update notification requires a waiting worker", () => {
  assert.equal(hasWaitingUpdate(undefined), false);
  assert.equal(hasWaitingUpdate({ waiting: null }), false);
  assert.equal(hasWaitingUpdate({ waiting: {} as ServiceWorker }), true);
});

test("installation is offered only when browser provides a prompt and page is not standalone", () => {
  assert.equal(canOfferInstall(false, false), false);
  assert.equal(canOfferInstall(true, true), false);
  assert.equal(canOfferInstall(true, false), true);
  assert.equal(canOfferInstall(true, null), true);
});

test("application status and install guidance are localized", () => {
  const keys = ["appStatus", "appVersion", "networkStatus", "networkOnline", "networkOffline", "statusUnknown", "offlineStatus", "offlineReady", "offlineNotReady", "installStatus", "installed", "installUnknown", "installAvailable", "installAccepted", "installDismissed", "installError", "iosInstall", "dataMode", "personalMode", "updateStatus", "updateNone", "updateAvailable"] as const;
  for (const language of ["ru", "en", "uk"] as const) {
    for (const key of keys) assert.ok(dictionaries[language][key].trim(), `${language}.${key}`);
    if (language !== "en") for (const key of keys) assert.notEqual(dictionaries[language][key], dictionaries.en[key]);
  }
});


test("service worker registration runs only in production with the configured scope", async () => {
  const calls: Array<{ url: string; options: RegistrationOptions | undefined }> = [];
  const registration = {} as ServiceWorkerRegistration;
  const worker = { register: async (url: string | URL, options?: RegistrationOptions) => {
    calls.push({ url: String(url), options });
    return registration;
  } };
  assert.equal(await registerProductionWorker("development", "", worker), null);
  assert.equal(await registerProductionWorker("test", "", worker), null);
  assert.equal(await registerProductionWorker("production", "", undefined), null);
  assert.deepEqual(calls, []);
  assert.equal(await registerProductionWorker("production", "", worker), registration);
  assert.equal(await registerProductionWorker("production", "/diary", worker), registration);
  assert.deepEqual(calls, [
    { url: "/sw.js", options: { scope: "/", updateViaCache: "none" } },
    { url: "/diary/sw.js", options: { scope: "/diary/", updateViaCache: "none" } },
  ]);
});
