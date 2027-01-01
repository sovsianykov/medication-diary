import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import Dexie from "dexie";
import { aggregateMedication, aggregateWellbeing } from "../domain/statistics";
import { createDatabase } from "./database";
import { createMedicationRepository } from "./repository";
import { listMedicationNames, loadStatistics } from "./statistics";

const range = { start: "2026-03-29", end: "2026-03-29", timeZone: "Europe/Warsaw" };

test("statistics read both stores in the viewing zone and retain names outside the range without writes", async (t) => {
  const databaseName = `synthetic-statistics-${crypto.randomUUID()}`;
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
  const repository = createMedicationRepository({ databaseName });
  const database = createDatabase(databaseName);
  t.after(async () => {
    repository.close();
    database.close();
    await Dexie.delete(databaseName);
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  });

  // The spring transition makes this Warsaw day 23 hours long.
  const times = ["2026-03-28T22:59:59Z", "2026-03-28T23:00:00Z", "2026-03-29T21:59:59Z", "2026-03-29T22:00:00Z"];
  for (const [index, time] of times.entries()) {
    const id = String(index);
    await repository.save({
      id, medicationName: index === 0 ? "Legacy" : "Pramipex", dosage: "0.25 mg",
      takenAt: time, effectStartedAt: null, effectEndedAt: null,
    });
    await database.wellbeing.add({
      id, recordedAt: time, recordedAtEpochMs: Date.parse(time), legacyDate: null, score: index + 1,
      note: null, createdAt: time, updatedAt: time,
    });
  }
  const snapshot = () => Promise.all([database.medications.toArray(), database.wellbeing.toArray()]);
  const before = await snapshot();
  assert.deepEqual(await listMedicationNames(repository), ["Legacy", "Pramipex"]);
  const report = await loadStatistics(repository, range);
  assert.deepEqual(report.medications.map((record) => record.id), ["1", "2"]);
  assert.deepEqual(report.wellbeing.map((record) => record.id), ["1", "2"]);
  assert.equal(aggregateMedication(report.medications, range, "Pramipex").totalMillionths, BigInt(500000));
  assert.equal(aggregateWellbeing(report.wellbeing, range).average, 2.5);
  const utc = await loadStatistics(repository, { ...range, timeZone: "UTC" });
  assert.deepEqual(utc.medications.map((record) => record.id), ["2", "3"]);
  assert.deepEqual(utc.wellbeing.map((record) => record.id), ["2", "3"]);
  await assert.rejects(loadStatistics(repository, { ...range, end: "2026-03-28" }), RangeError);
  assert.deepEqual(await snapshot(), before);
});

test("statistics loaders propagate read failures instead of returning empty data", async () => {
  const failure = new Error("Synthetic read failure");
  const reject = async () => { throw failure; };
  await assert.rejects(loadStatistics({ listReportData: reject }, range), failure);
  await assert.rejects(listMedicationNames({ list: reject }), failure);
});
