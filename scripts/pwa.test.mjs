import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generatePrecache, isApplicationAsset } from "./generate-precache.mjs";
import { verifyReportAssets } from "./verify-pwa-export.mjs";

test("report asset verification requires the local font and both PDF libraries in precached chunks", async () => {
  const dir = await mkdtemp(join(tmpdir(), "medication-pdf-assets-"));
  try {
    await mkdir(join(dir, "_next/static/chunks"), { recursive: true });
    const chunk = "_next/static/chunks/report.js";
    const font = Buffer.from("synthetic font bytes");
    await writeFile(join(dir, chunk), `${font.toString("base64")} addFileToVFS lastAutoTable`);
    await verifyReportAssets(dir, [chunk], font);
    await assert.rejects(verifyReportAssets(dir, [], font), /local font.*jsPDF.*jspdf-autotable/);
    await writeFile(join(dir, chunk), "addFileToVFS lastAutoTable");
    await assert.rejects(verifyReportAssets(dir, [chunk], font), /local font/);
    await writeFile(join(dir, chunk), `${font.toString("base64")} addFileToVFS`);
    await assert.rejects(verifyReportAssets(dir, [chunk], font), /jspdf-autotable/);
    await writeFile(join(dir, chunk), `${font.toString("base64")} lastAutoTable`);
    await assert.rejects(verifyReportAssets(dir, [chunk], font), /jsPDF/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("precache uses only approved export assets and deterministic content versions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "medication-pwa-"));
  try {
    await mkdir(join(dir, "_next/static/chunks"), { recursive: true });
    const names = ["index.html", "favicon.ico", "favicon.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "manifest.webmanifest", "index.txt", "_next/static/chunks/app.js", "backup.json", "report.pdf", "secrets.txt"];
    await Promise.all(names.map((name) => writeFile(join(dir, name), name)));
    const first = await generatePrecache({ directory: dir, basePath: "/diary" });
    const worker = await readFile(join(dir, "sw.js"), "utf8");
    const second = await generatePrecache({ directory: dir, basePath: "/diary" });
    assert.equal(first.version, second.version);
    assert.ok(first.assets.every((asset) => asset.url.startsWith("/diary/")));
    assert.equal(first.assets.length, 10);
    assert.ok(!worker.includes("skipWaiting"));
    assert.ok(!worker.includes("clients.claim"));
    assert.ok(!worker.includes("caches.delete"));
    await writeFile(join(dir, "index.html"), "changed");
    assert.notEqual((await generatePrecache({ directory: dir, basePath: "/diary" })).version, first.version);
    assert.equal(isApplicationAsset("backup.json"), false);
    assert.equal(isApplicationAsset("report.pdf"), false);
    assert.equal(isApplicationAsset("secrets.txt"), false);
    await assert.rejects(generatePrecache({ directory: dir, basePath: "/bad/" }));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

import vm from "node:vm";
import { webcrypto, createHash } from "node:crypto";

function fakeWorker({ version, basePath = "", contents, caches, failUrl, corruptUrl, indexedDB, localStorage }) {
  const root = `https://example.test${basePath}`;
  const assets = Object.entries(contents).map(([path, body]) => ({ url: `${basePath}/${path}`, hash: createHash("sha256").update(body).digest("hex") }));
  const config = { version, basePath, assets, cacheName: `pwa-${version}` };
  const handlers = {};
  const self = { location: new URL(`${root}/sw.js`), addEventListener: (type, handler) => { handlers[type] = handler; } };
  const source = workerSource.replace("/* PWA_CONFIG */", `const CONFIG = ${JSON.stringify(config)};`);
  let offline = false;
  const fetch = async (url) => {
    if (offline) throw new Error("network unavailable");
    const path = new URL(url).pathname.slice(basePath.length + 1);
    if (path === failUrl) return new Response("missing", { status: 404 });
    return new Response(path === corruptUrl ? "wrong" : contents[path]);
  };
  vm.runInNewContext(source, { self, caches, fetch, crypto: webcrypto, URL, Response, Uint8Array, Map, Array, Error, indexedDB, localStorage });
  async function install() {
    let pending;
    handlers.install({ waitUntil: (promise) => { pending = promise; } });
    return pending;
  }
  async function status() {
    let pending, answer;
    handlers.message({ data: { type: "PWA_STATUS" }, ports: [{ postMessage: (data) => { answer = data; } }], waitUntil: (promise) => { pending = promise; } });
    await pending;
    return answer;
  }
  async function request(url, mode = "cors", method = "GET") {
    let response;
    handlers.fetch({ request: { url, mode, method }, respondWith: (promise) => { response = promise; } });
    return response;
  }
  return { install, status, request, config, handlers, goOffline: () => { offline = true; } };
}
const workerSource = await readFile(new URL("./service-worker.template.js", import.meta.url), "utf8");
function memoryCaches() {
  const stores = new Map();
  return {
    stores,
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return { async put(key, value) { entries.set(key, value.clone()); }, async match(key) { return entries.get(key)?.clone(); } };
    },
  };
}

test("worker verifies install, reports readiness and serves only its own application assets", async () => {
  const caches = memoryCaches();
  const contents = { "index.html": "first shell", "_next/static/main.js": "first script" };
  const first = fakeWorker({ version: "first", basePath: "/diary", contents, caches });
  assert.equal((await first.status()).ready, false);
  await first.install();
  assert.equal((await first.status()).ready, true);
  assert.equal((await first.status()).version, "first");
  assert.equal(await (await first.request("https://example.test/diary/", "navigate")).text(), "first shell");
  assert.equal(await (await first.request("https://example.test/diary/_next/static/main.js")).text(), "first script");
  assert.equal(await first.request("https://example.test/diary/backup.json"), undefined);
  assert.equal(await first.request("https://example.test/diary/report.pdf"), undefined);
  assert.equal(await first.request("https://other.test/diary/index.html"), undefined);
  assert.equal(await first.request("https://example.test/diary/index.html?data=personal"), undefined);
  assert.equal(await first.request("https://example.test/diary/index.html", "cors", "POST"), undefined);
  const second = fakeWorker({ version: "second", basePath: "/diary", contents: { "index.html": "second shell", "_next/static/main.js": "second script" }, caches });
  await second.install();
  assert.equal(await (await first.request("https://example.test/diary/", "navigate")).text(), "first shell");
  assert.equal(await (await second.request("https://example.test/diary/", "navigate")).text(), "second shell");
  assert.equal(caches.stores.size, 2);
  assert.deepEqual([...caches.stores.get("pwa-first").keys()].sort(), first.config.assets.map((asset) => `https://example.test${asset.url}`).sort());
  caches.stores.get("pwa-first").delete("https://example.test/diary/_next/static/main.js");
  assert.equal((await first.status()).ready, false);
  assert.equal((await first.request("https://example.test/diary/_next/static/main.js")).type, "error");
  assert.equal(first.handlers.activate, undefined);
  assert.doesNotMatch(workerSource, /skipWaiting|clients\.claim|caches\.delete|indexedDB|localStorage|location\.reload/);
});

test("pre-cached report code and font remain available offline without caching reports", async () => {
  const caches = memoryCaches();
  const contents = {
    "index.html": "synthetic shell",
    "_next/static/chunks/report.js": "synthetic report code",
    "_next/static/media/noto.ttf": "synthetic font",
  };
  const worker = fakeWorker({ version: "report", contents, caches });
  await worker.install();
  worker.goOffline();
  for (const [path, body] of Object.entries(contents)) {
    assert.equal(await (await worker.request(`https://example.test/${path}`)).text(), body);
  }
  assert.equal(await worker.request("https://example.test/report.pdf"), undefined);
  assert.equal(await worker.request("blob:https://example.test/synthetic-report"), undefined);
  assert.deepEqual([...caches.stores.get("pwa-report").keys()].sort(), worker.config.assets.map(({ url }) => `https://example.test${url}`).sort());
});

test("missing and modified assets reject installation without disturbing an active cache", async () => {
  const caches = memoryCaches();
  const contents = { "index.html": "shell", "_next/static/main.js": "script" };
  const existing = fakeWorker({ version: "old", contents, caches });
  await existing.install();
  for (const options of [{ failUrl: "_next/static/main.js" }, { corruptUrl: "index.html" }]) {
    const candidate = fakeWorker({ version: JSON.stringify(options), contents, caches, ...options });
    await assert.rejects(candidate.install());
    assert.equal((await candidate.status()).ready, false);
    assert.equal((await existing.status()).ready, true);
    assert.equal(await (await existing.request("https://example.test/", "navigate")).text(), "shell");
  }
});


import { IDBFactory } from "fake-indexeddb";
function seedDatabase(indexedDB, name, marker) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("medications", { keyPath: "id" });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction("medications", "readwrite");
      transaction.objectStore("medications").put({ id: marker, name: "Synthetic medication" });
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
  });
}
function readDatabase(indexedDB, name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const read = db.transaction("medications").objectStore("medications").getAll();
      read.onsuccess = () => { db.close(); resolve(read.result); };
      read.onerror = () => reject(read.error);
    };
  });
}
test("successful and failed updates preserve both synthetic databases and preferences", async () => {
  const indexedDB = new IDBFactory();
  await seedDatabase(indexedDB, "medication-diary", "personal-synthetic");
  await seedDatabase(indexedDB, "medication-diary-demo", "demo-synthetic");
  const preferences = new Map([["medication-diary-mode", "personal"], ["medication-diary-theme", "dark-purple"], ["medication-diary-language", "uk"]]);
  const localStorage = { getItem: (key) => preferences.get(key), clear: () => preferences.clear(), removeItem: (key) => preferences.delete(key) };
  const contents = { "index.html": "synthetic shell", "_next/static/main.js": "synthetic script" };
  const caches = memoryCaches();
  const original = fakeWorker({ version: "original", contents, caches, indexedDB, localStorage });
  await original.install();
  const replacement = fakeWorker({ version: "replacement", contents, caches, indexedDB, localStorage });
  await replacement.install();
  const failed = fakeWorker({ version: "failed", contents, caches, indexedDB, localStorage, corruptUrl: "index.html" });
  await assert.rejects(failed.install());
  // No activate handler means natural activation has no data-clearing side effects.
  assert.equal(replacement.handlers.activate, undefined);
  assert.deepEqual(await readDatabase(indexedDB, "medication-diary"), [{ id: "personal-synthetic", name: "Synthetic medication" }]);
  assert.deepEqual(await readDatabase(indexedDB, "medication-diary-demo"), [{ id: "demo-synthetic", name: "Synthetic medication" }]);
  assert.deepEqual([...preferences.entries()], [["medication-diary-mode", "personal"], ["medication-diary-theme", "dark-purple"], ["medication-diary-language", "uk"]]);
  for (const [name, entries] of caches.stores) {
    const allowed = name === "pwa-original" ? original.config.assets : name === "pwa-replacement" ? replacement.config.assets : failed.config.assets;
    for (const key of entries.keys()) assert.ok(allowed.some(({ url }) => `https://example.test${url}` === key));
  }
});
