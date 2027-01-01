import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import Dexie from "dexie";
import type { MedicationRecord } from "../domain";
import { createDatabase } from "./database";
import {
  BackupValidationError,
  createMedicationRepository,
  getPersistenceStatus,
  RecordValidationError,
  requestPersistentStorage,
} from "./index";

const example: MedicationRecord = {
  id: "synthetic-1",
  medicationName: "Example medication",
  dosage: "Example dose",
  takenAt: "2026-03-29T01:30:00+01:00",
  effectStartedAt: null,
  effectEndedAt: null,
};

let databaseNumber = 0;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

function setGlobal(name: "window" | "navigator", value: unknown): void {
  Object.defineProperty(globalThis, name, { configurable: true, value });
}

function restoreGlobal(name: "window" | "navigator", descriptor?: PropertyDescriptor): void {
  if (descriptor) Object.defineProperty(globalThis, name, descriptor);
  else Reflect.deleteProperty(globalThis, name);
}

async function withRepository(run: (repository: ReturnType<typeof createMedicationRepository>, name: string) => Promise<void>): Promise<void> {
  const name = `medication-diary-synthetic-${++databaseNumber}`;
  setGlobal("window", {});
  const repository = createMedicationRepository({ databaseName: name });
  try {
    await run(repository, name);
  } finally {
    repository.close();
    await Dexie.delete(name);
    restoreGlobal("window", originalWindow);
  }
}

test("server import does not initialize IndexedDB and factory requires browser execution", () => {
  restoreGlobal("window", originalWindow);
  assert.equal(typeof window, "undefined");
  assert.throws(() => createMedicationRepository(), /outside the browser/);
});

test("backup round trip atomically replaces records and preserves IDs and timestamps", async () => {
  await withRepository(async (repository) => {
    const second = { ...example, id: "synthetic-2", takenAt: "2026-03-29T03:30:00+02:00" };
    await repository.save(example);
    await repository.save(second);
    const output = await repository.createBackup(new Date("2027-01-01T10:20:30.456Z"));
    assert.equal(output.filename, "medication-diary-backup-20270101T102030456Z.json");
    const prepared = repository.prepareRestore(output.json);
    assert.equal(prepared.recordCount, 2);
    await repository.delete(example.id);
    assert.equal(await repository.replaceFromBackup(prepared), 2);
    assert.deepEqual(await repository.list(), [example, second]);

    const empty = repository.prepareRestore(JSON.stringify({
      formatVersion: 1, exportedAt: "2027-01-01T10:20:30.456Z", records: [],
    }));
    assert.equal(await repository.replaceFromBackup(empty), 0);
    assert.deepEqual(await repository.list(), []);
  });
});

test("invalid and mutated prepared backups leave existing records intact", async () => {
  await withRepository(async (repository) => {
    await repository.save(example);
    const valid = await repository.createBackup(new Date("2027-01-01T10:20:30.456Z"));
    const invalidFiles = [
      "{",
      JSON.stringify({ formatVersion: 2, exportedAt: "2027-01-01T10:20:30.456Z", records: [] }),
      JSON.stringify({ formatVersion: 1, exportedAt: "2027-01-01T10:20:30.456Z", records: [{ ...example, id: "" }] }),
    ];
    for (const json of invalidFiles) {
      assert.throws(() => repository.prepareRestore(json), BackupValidationError);
      assert.deepEqual(await repository.list(), [example]);
    }
    const prepared = repository.prepareRestore(valid.json);
    prepared.records[0].takenAt = "invalid";
    await assert.rejects(repository.replaceFromBackup(prepared), BackupValidationError);
    assert.deepEqual(await repository.list(), [example]);
  });
});

test("write failure after clear rolls back the replacement transaction", async () => {
  await withRepository(async (repository) => {
    await repository.save(example);
    const replacement = [
      { ...example, id: "synthetic-new-1" },
      { ...example, id: "synthetic-new-2" },
    ];
    const prepared = repository.prepareRestore(JSON.stringify({
      formatVersion: 1, exportedAt: "2027-01-01T10:20:30.456Z", records: replacement,
    }));
    const originalAdd = IDBObjectStore.prototype.add;
    let addCalls = 0;
    Object.defineProperty(IDBObjectStore.prototype, "add", {
      configurable: true,
      value: function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["add"]>) {
        addCalls += 1;
        if (addCalls === 2) throw new DOMException("Synthetic write failure", "QuotaExceededError");
        return originalAdd.apply(this, args);
      },
    });
    try {
      await assert.rejects(repository.replaceFromBackup(prepared), /Synthetic write failure/);
      assert.equal(addCalls, 2);
    } finally {
      Object.defineProperty(IDBObjectStore.prototype, "add", { configurable: true, value: originalAdd });
    }
    assert.deepEqual(await repository.list(), [example]);
  });
});

test("v2 restores timed and legacy wellbeing and v1 leaves wellbeing unchanged", async () => {
  await withRepository(async (repository, name) => {
    const db = createDatabase(name);
    const timestamp = "2026-03-29T01:30:00+01:00";
    const metadata = "2026-04-01T10:00:00.000Z";
    const timed = { id: "timed", recordedAt: timestamp, legacyDate: null, score: 8, note: "synthetic", createdAt: metadata, updatedAt: metadata };
    const legacy = { ...timed, id: "legacy", recordedAt: null, legacyDate: "2026-03-28" };
    await db.wellbeing.bulkAdd([{ ...timed, recordedAtEpochMs: Date.parse(timestamp) }, legacy]);
    await repository.save(example);
    const backup = repository.prepareRestore((await repository.createBackup()).json);
    assert.equal(backup.formatVersion, 2);
    if (backup.formatVersion !== 2) throw new Error("Expected v2");
    assert.equal(backup.wellbeingCount, 2);
    await db.wellbeing.clear();
    await repository.delete(example.id);
    await repository.replaceFromBackup(backup);
    assert.deepEqual(await repository.getWellbeing("timed"), timed);
    assert.deepEqual(await repository.getWellbeing("legacy"), legacy);
    assert.deepEqual(await repository.list(), [example]);
    const v1 = repository.prepareRestore(JSON.stringify({ formatVersion: 1, exportedAt: metadata, records: [] }));
    await repository.replaceFromBackup(v1);
    assert.deepEqual(await repository.list(), []);
    assert.deepEqual(await repository.getWellbeing("timed"), timed);
    assert.deepEqual(await repository.getWellbeing("legacy"), legacy);
    db.close();
  });
});

test("v2 wellbeing insertion failure rolls back both tables", async () => {
  await withRepository(async (repository, name) => {
    const db = createDatabase(name);
    const stamp = "2026-04-01T10:00:00.000Z";
    const original = { id: "old-wellbeing", recordedAt: null, legacyDate: "2026-03-28", score: 7, note: null, createdAt: stamp, updatedAt: stamp };
    await db.wellbeing.add(original);
    await repository.save(example);
    const prepared = repository.prepareRestore(JSON.stringify({ formatVersion: 2, exportedAt: stamp,
      records: [{ ...example, id: "new-medication" }], wellbeing: [{ ...original, id: "new-wellbeing" }] }));
    const originalAdd = IDBObjectStore.prototype.add;
    let medicationAdded = false;
    Object.defineProperty(IDBObjectStore.prototype, "add", { configurable: true,
      value: function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["add"]>) {
        if (this.name === "wellbeing") throw new DOMException("Synthetic wellbeing failure", "QuotaExceededError");
        if (this.name === "medications") medicationAdded = true;
        return originalAdd.apply(this, args);
      },
    });
    try { await assert.rejects(repository.replaceFromBackup(prepared), /Synthetic wellbeing failure/); }
    finally { Object.defineProperty(IDBObjectStore.prototype, "add", { configurable: true, value: originalAdd }); }
    assert.equal(medicationAdded, true);
    assert.deepEqual(await repository.list(), [example]);
    assert.deepEqual(await repository.getWellbeing(original.id), original);
    db.close();
  });
});

test("CRUD stores individual records and preserves domain fields across reopen", async () => {
  await withRepository(async (repository, name) => {
    assert.equal(await repository.getById(example.id), null);
    assert.deepEqual(await repository.list(), []);
    await repository.save(example);
    assert.deepEqual(await repository.getById(example.id), example);
    await repository.save({ ...example, dosage: "Updated example dose" });
    assert.deepEqual(await repository.list(), [{ ...example, dosage: "Updated example dose" }]);

    repository.close();
    const reopened = createMedicationRepository({ databaseName: name });
    try {
      assert.deepEqual(await reopened.getById(example.id), { ...example, dosage: "Updated example dose" });
      await reopened.delete(example.id);
      await reopened.delete(example.id);
      assert.equal(await reopened.getById(example.id), null);
    } finally {
      reopened.close();
    }
  });
});

test("invalid saves report issues and leave an existing row intact", async () => {
  await withRepository(async (repository) => {
    await repository.save(example);
    await assert.rejects(
      repository.save({ ...example, takenAt: "2026-02-29T12:00:00Z" }),
      (error: unknown) => error instanceof RecordValidationError &&
        error.issues.some((issue) => issue.field === "takenAt" && issue.code === "invalid_timestamp"),
    );
    assert.deepEqual(await repository.getById(example.id), example);
  });
});

test("inclusive date queries use local time zone and instant ordering", async () => {
  await withRepository(async (repository) => {
    const records: MedicationRecord[] = [
      { ...example, id: "synthetic-early", takenAt: "2026-03-28T23:30:00Z" },
      { ...example, id: "synthetic-midnight", takenAt: "2026-03-29T00:30:00+01:00" },
      { ...example, id: "synthetic-late", takenAt: "2026-03-29T03:30:00+02:00" },
      { ...example, id: "synthetic-next", takenAt: "2026-03-30T00:30:00+02:00" },
    ];
    for (const record of records) await repository.save(record);

    assert.deepEqual(
      (await repository.listByDateRange("2026-03-29", "2026-03-29", "Europe/Warsaw")).map((item) => item.id),
      ["synthetic-early", "synthetic-midnight", "synthetic-late"],
    );
    assert.deepEqual(
      (await repository.listByDateRange("2026-03-28", "2026-03-28", "UTC")).map((item) => item.id),
      ["synthetic-early", "synthetic-midnight"],
    );
    assert.deepEqual(
      (await repository.listDailyRecords("2026-03-29", "2026-03-30", "Europe/Warsaw"))
        .map((group) => [group.date, group.medications.map((item) => item.id)]),
      [
        ["2026-03-29", ["synthetic-early", "synthetic-midnight", "synthetic-late"]],
        ["2026-03-30", ["synthetic-next"]],
      ],
    );
    await assert.rejects(repository.listByDateRange("2026-02-29", "2026-03-29", "UTC"), RangeError);
    await assert.rejects(repository.listByDateRange("2026-03-30", "2026-03-29", "UTC"), RangeError);
    await assert.rejects(repository.listByDateRange("2026-03-29", "2026-03-29", "Invalid/Zone"), RangeError);
    await assert.rejects(repository.listByDateRange("2026-03-29", "2026-03-29", undefined as unknown as string), RangeError);
    await assert.rejects(repository.listByDateRange("2026-03-29", "2026-03-29", ""), RangeError);
  });
});

test("persistence APIs distinguish granted, denied, unsupported, and errors", async () => {
  try {
    setGlobal("navigator", {});
    assert.equal(await getPersistenceStatus(), "unsupported");
    assert.equal(await requestPersistentStorage(), "unsupported");

    setGlobal("navigator", { storage: { persisted: async () => true, persist: async () => false } });
    assert.equal(await getPersistenceStatus(), "granted");
    assert.equal(await requestPersistentStorage(), "not-granted");

    setGlobal("navigator", { storage: { persisted: async () => false, persist: async () => true } });
    assert.equal(await getPersistenceStatus(), "not-granted");
    assert.equal(await requestPersistentStorage(), "granted");

    const failure = new Error("Synthetic storage API failure");
    setGlobal("navigator", { storage: { persisted: async () => { throw failure; }, persist: async () => { throw failure; } } });
    await assert.rejects(getPersistenceStatus(), failure);
    await assert.rejects(requestPersistentStorage(), failure);
  } finally {
    restoreGlobal("navigator", originalNavigator);
  }
});
