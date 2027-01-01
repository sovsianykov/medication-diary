import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import Dexie from "dexie";
import { validateMedicationRecord } from "../domain";
import { aggregateMedication, aggregateWellbeing } from "../domain/statistics";
import { createMedicationRepository } from "./repository";
import { clearDemoData, generateDemoData, generateDemoFixtures, getDemoSummary, initializeDemoData } from "./demo";
import { loadStatistics } from "./statistics";

function dateOf(value: string) {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

test("seeded synthetic fixtures cover local days with valid past timestamps and variation", () => {
  const now = new Date("2026-03-30T00:01:00Z");
  const fixture = generateDemoFixtures(now, 123);
  assert.deepEqual(fixture, generateDemoFixtures(now, 123));
  assert.notDeepEqual(fixture, generateDemoFixtures(now, 124));
  assert.ok(fixture.medications.length >= 110 && fixture.medications.length <= 170);
  assert.ok(fixture.wellbeing.length >= 160 && fixture.wellbeing.length <= 216);
  assert.deepEqual(new Set(fixture.medications.map((r) => `${r.medicationName}:${r.dosage}`)), new Set(["Madopar:100 mg", "Madopar:200 mg", "Pramipex:0.25 mg"]));
  for (const record of fixture.medications) {
    assert.deepEqual(validateMedicationRecord(record), []);
    for (const timestamp of [record.takenAt, record.effectStartedAt, record.effectEndedAt]) if (timestamp) assert.ok(Date.parse(timestamp) <= now.getTime());
  }
  assert.ok(fixture.medications.some((r) => r.effectStartedAt === null || r.effectEndedAt === null));
  assert.ok(fixture.medications.some((r) => r.effectStartedAt && r.effectEndedAt));
  for (const record of fixture.wellbeing) {
    assert.ok(record.recordedAt && Date.parse(record.recordedAt) <= now.getTime());
    assert.ok(Number.isInteger(record.score) && record.score >= 1 && record.score <= 10);
  }
  const medDates = new Set(fixture.medications.map((r) => dateOf(r.takenAt)));
  const wellbeingDates = new Set(fixture.wellbeing.map((r) => dateOf(r.recordedAt!)));
  assert.equal(medDates.size, 28);
  assert.equal(wellbeingDates.size, 27);
  assert.ok([...wellbeingDates].some((date) => !medDates.has(date)));
  assert.ok(new Set(fixture.wellbeing.map((r) => r.score)).size > 1);
});

test("demo isolation, initialization, backup provenance, clearing and statistics", async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
  const personal = createMedicationRepository();
  const demo = createMedicationRepository({ mode: "demo" });
  t.after(async () => {
    personal.close(); demo.close();
    await Dexie.delete("medication-diary"); await Dexie.delete("medication-diary-demo");
    if (original) Object.defineProperty(globalThis, "window", original); else Reflect.deleteProperty(globalThis, "window");
  });
  const record = { id: "synthetic-personal", medicationName: "Example", dosage: "10 mg", takenAt: "2026-01-01T10:00:00Z", effectStartedAt: null, effectEndedAt: null };
  await personal.save(record);
  const [first, second] = await Promise.all([initializeDemoData(), initializeDemoData()]);
  assert.deepEqual(first, second);
  assert.ok(first.medicationCount > 100 && first.wellbeingCount > 150);
  assert.deepEqual(await personal.list(), [record]);
  const backup = await demo.createBackup();
  assert.equal(JSON.parse(backup.json).formatVersion, 2);
  assert.equal(JSON.parse(backup.json).syntheticData, true);
  assert.equal(JSON.parse(backup.json).wellbeing.length, first.wellbeingCount);
  assert.throws(() => personal.prepareRestore(backup.json));
  await assert.rejects(personal.replaceFromBackup(demo.prepareRestore(backup.json)));
  const range = { start: first.startDate!, end: first.endDate!, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  const report = await loadStatistics(demo, range);
  assert.equal(report.medications.length, first.medicationCount);
  assert.equal(report.wellbeing.length, first.wellbeingCount);
  assert.ok(aggregateWellbeing(report.wellbeing, range).average !== null);
  assert.ok((aggregateMedication(report.medications, range, "Madopar").totalMillionths ?? BigInt(0)) > BigInt(0));
  await clearDemoData();
  assert.equal((await getDemoSummary()).medicationCount, 0);
  assert.equal((await initializeDemoData()).wellbeingCount, 0);
  assert.deepEqual(await personal.list(), [record]);
  assert.ok((await generateDemoData()).medicationCount > 100);
  assert.deepEqual(await personal.list(), [record]);
});
