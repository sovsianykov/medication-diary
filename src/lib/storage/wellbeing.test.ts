import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import Dexie from "dexie";
import type { WellbeingInput } from "../domain";
import { createDatabase } from "./database";
import { createMedicationRepository } from "./repository";

function fixture(t: TestContext) {
  const databaseName = `synthetic-wellbeing-${crypto.randomUUID()}`;
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
  const repository = createMedicationRepository({ databaseName });
  const database = createDatabase(databaseName);
  t.after(async () => {
    repository.close(); database.close(); await Dexie.delete(databaseName);
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  });
  return { databaseName, database, repository };
}

const medication = { id: "med-1", medicationName: "Example", dosage: "Test", takenAt: "2028-02-29T04:05:00+01:00", effectStartedAt: null, effectEndedAt: null, takenAtEpochMs: Date.parse("2028-02-29T04:05:00+01:00") };
const legacy = { date: "2028-02-29", score: 6, note: "synthetic", createdAt: "2028-03-01T04:00:00.000Z", updatedAt: "2028-03-02T04:00:00.000Z" };

test("v2 migration preserves medications and legacy date, metadata, and unknown time", async (t) => {
  const { databaseName, database, repository } = fixture(t);
  const old = new Dexie(databaseName);
  old.version(1).stores({ medications: "id, takenAtEpochMs" });
  old.version(2).stores({ dailyWellbeing: "date" });
  await old.table("medications").add(medication);
  await old.table("dailyWellbeing").add(legacy);
  old.close();
  await database.open();
  assert.equal(database.verno, 3);
  assert.deepEqual(await database.medications.toArray(), [medication]);
  assert.equal(await database.dailyWellbeing.count(), 0);
  const migrated = await repository.listWellbeingByDateRange(legacy.date, legacy.date, "Pacific/Honolulu");
  assert.deepEqual(migrated, [{ id: `legacy:${legacy.date}`, recordedAt: null, legacyDate: legacy.date,
    score: legacy.score, note: legacy.note, createdAt: legacy.createdAt, updatedAt: legacy.updatedAt }]);
  assert.deepEqual(await repository.listWellbeingByDateRange(legacy.date, legacy.date, "Pacific/Kiritimati"), migrated);
  const updated = await repository.updateWellbeing(migrated[0].id, { score: 10, note: null });
  assert.equal(updated.recordedAt, null); assert.equal(updated.legacyDate, legacy.date); assert.equal(updated.createdAt, legacy.createdAt);
});

test("v1 migration preserves medication and starts without wellbeing", async (t) => {
  const { databaseName, database, repository } = fixture(t);
  const old = new Dexie(databaseName);
  old.version(1).stores({ medications: "id, takenAtEpochMs" });
  await old.table("medications").add(medication); old.close();
  await database.open();
  assert.deepEqual(await database.medications.toArray(), [medication]);
  assert.deepEqual(await repository.listWellbeingByDateRange("2028-02-29", "2028-02-29", "UTC"), []);
});

test("multiple assessments, CRUD, and report data preserve records", async (t) => {
  const { repository } = fixture(t);
  const first = await repository.createWellbeing({ score: 6, note: "  test  " });
  const second = await repository.createWellbeing({ score: 7, note: "   " });
  assert.notEqual(first.id, second.id); assert.equal(second.note, null);
  assert.ok(first.recordedAt && /Z$/.test(first.recordedAt));
  const date = first.recordedAt!.slice(0, 10);
  const report = await repository.listReportData(date, date, "UTC");
  assert.equal(report.wellbeing.length, 2); assert.deepEqual(report.medications, []);
  assert.deepEqual(await repository.getWellbeing(first.id), first);
  const edited = await repository.updateWellbeing(first.id, { score: 10, note: "edited" });
  assert.equal(edited.recordedAt, first.recordedAt); assert.equal(edited.createdAt, first.createdAt);
  await repository.deleteWellbeing(first.id);
  assert.equal(await repository.getWellbeing(first.id), null);
  assert.deepEqual(await repository.getWellbeing(second.id), second);
  await assert.rejects(repository.updateWellbeing(first.id, { score: 3, note: null }), RangeError);
  for (const input of [{ score: 0, note: null }, { score: 1.5, note: null }, { score: 11, note: null }, { score: 4, note: 1 }]) {
    await assert.rejects(repository.createWellbeing(input as unknown as WellbeingInput), RangeError);
  }
});

test("report reads both stores in one snapshot while a concurrent update waits", async (t) => {
  const { database, repository } = fixture(t);
  await database.medications.add(medication);
  const assessment = {
    id: "synthetic-assessment", recordedAt: "2028-02-29T04:05:00+01:00", legacyDate: null,
    score: 6, note: null, createdAt: "2028-02-29T03:05:00Z", updatedAt: "2028-02-29T03:05:00Z",
    recordedAtEpochMs: Date.parse("2028-02-29T04:05:00+01:00"),
  };
  await database.wellbeing.add(assessment);

  const original = repository.listWellbeingByDateRange;
  let write: Promise<unknown> | undefined;
  repository.listWellbeingByDateRange = (start, end, zone) => {
    write = Dexie.ignoreTransaction(() => database.transaction("rw", database.medications, database.wellbeing, async () => {
      await database.medications.update(medication.id, { dosage: "changed" });
      await database.wellbeing.update(assessment.id, { score: 9 });
    }));
    return original(start, end, zone);
  };

  const report = await repository.listReportData("2028-02-29", "2028-02-29", "UTC");
  await write;
  assert.equal(report.medications[0].dosage, medication.dosage);
  assert.equal(report.wellbeing[0].score, assessment.score);
  assert.equal((await database.medications.get(medication.id))?.dosage, "changed");
  assert.equal((await database.wellbeing.get(assessment.id))?.score, 9);
});

test("range queries order offsets chronologically and group in viewing timezone", async (t) => {
  const { database, repository } = fixture(t);
  const make = (id: string, recordedAt: string) => ({ id, recordedAt, legacyDate: null, score: 4, note: null,
    createdAt: "2028-01-01T00:00:00Z", updatedAt: "2028-01-01T00:00:00Z", recordedAtEpochMs: Date.parse(recordedAt) });
  await database.wellbeing.bulkAdd([make("later", "2028-03-01T01:00:00+01:00"), make("earlier", "2028-02-29T23:30:00Z")]);
  assert.deepEqual((await repository.listWellbeingByDateRange("2028-02-29", "2028-03-01", "UTC")).map((row) => row.id), ["earlier", "later"]);
  assert.deepEqual((await repository.listWellbeingByDateRange("2028-03-01", "2028-03-01", "Europe/Warsaw")).map((row) => row.id), ["earlier", "later"]);
});

test("failed v2 migration rolls back schema and records before retry", async (t) => {
  const { databaseName, database, repository } = fixture(t);
  const old = new Dexie(databaseName);
  old.version(1).stores({ medications: "id, takenAtEpochMs" });
  old.version(2).stores({ dailyWellbeing: "date" });
  await old.table("medications").add(medication);
  await old.table("dailyWellbeing").add(legacy);
  old.close();

  const failCopy = () => { throw new Error("Synthetic migration failure"); };
  database.wellbeing.hook("creating", failCopy);
  await assert.rejects(database.open(), /Synthetic migration failure/);
  database.close();

  const check = new Dexie(databaseName);
  check.version(1).stores({ medications: "id, takenAtEpochMs" });
  check.version(2).stores({ dailyWellbeing: "date" });
  try {
    await check.open();
    assert.equal(check.verno, 2);
    assert.deepEqual(await check.table("medications").toArray(), [medication]);
    assert.deepEqual(await check.table("dailyWellbeing").toArray(), [legacy]);
    assert.equal(check.tables.some((table) => table.name === "wellbeing"), false);
  } finally { check.close(); }

  assert.equal((await repository.listWellbeingByDateRange(legacy.date, legacy.date, "UTC")).length, 1);
});
