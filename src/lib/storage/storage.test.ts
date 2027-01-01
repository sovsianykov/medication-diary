import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import Dexie from "dexie";
import type { MedicationRecord } from "../domain";
import {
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
