import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateEffectDurationMinutes,
  calculateOnsetMinutes,
  groupByLocalDate,
  validateMedicationRecord,
} from "./index";
import type { MedicationRecord } from "./types";

const record: MedicationRecord = {
  id: "synthetic-1",
  medicationName: "Example medication",
  dosage: "Example dose",
  takenAt: "2026-01-01T23:50:00+01:00",
  effectStartedAt: "2026-01-02T00:05:00+01:00",
  effectEndedAt: "2026-01-02T00:35:00+01:00",
};

test("validates complete and incomplete records", () => {
  assert.deepEqual(validateMedicationRecord(record), []);
  assert.deepEqual(validateMedicationRecord({ ...record, effectStartedAt: null, effectEndedAt: null }), []);
  assert.deepEqual(validateMedicationRecord({ ...record, effectStartedAt: null }), []);
  assert.deepEqual(validateMedicationRecord({ ...record, effectEndedAt: null }), []);
});

test("rejects malformed dates, missing offsets, and reversed chronology", () => {
  assert.deepEqual(validateMedicationRecord({ ...record, takenAt: "2026-02-29T12:00:00Z" }), [
    { field: "takenAt", code: "invalid_timestamp" },
  ]);
  assert.deepEqual(validateMedicationRecord({ ...record, takenAt: "2026-01-01T12:00:00" }), [
    { field: "takenAt", code: "invalid_timestamp" },
  ]);
  assert.deepEqual(validateMedicationRecord({ ...record, effectStartedAt: "2026-01-01T22:00:00+01:00" }), [
    { field: "effectStartedAt", code: "chronological_order" },
  ]);
  assert.deepEqual(validateMedicationRecord({ ...record, effectEndedAt: "2026-01-01T23:55:00+01:00" }), [
    { field: "effectEndedAt", code: "chronological_order" },
  ]);
  assert.deepEqual(validateMedicationRecord({ ...record, effectStartedAt: null, effectEndedAt: "2026-01-01T22:00:00+01:00" }), [
    { field: "effectEndedAt", code: "chronological_order" },
  ]);
  assert.deepEqual(validateMedicationRecord({ ...record, dosage: " " }), [
    { field: "dosage", code: "required" },
  ]);
});

test("calculates elapsed minutes across midnight and daylight saving", () => {
  assert.equal(calculateOnsetMinutes(record), 15);
  assert.equal(calculateEffectDurationMinutes(record), 30);
  assert.equal(calculateEffectDurationMinutes({
    ...record,
    effectStartedAt: "2026-03-29T01:30:00+01:00",
    effectEndedAt: "2026-03-29T03:30:00+02:00",
  }), 60);
  assert.equal(calculateOnsetMinutes({ ...record, effectStartedAt: null }), null);
  assert.equal(calculateEffectDurationMinutes({ ...record, effectEndedAt: null }), null);
  assert.equal(calculateOnsetMinutes({
    ...record,
    effectStartedAt: "2026-01-01T23:50:30+01:00",
  }), 0.5);
});

test("groups any record count by local taken date", () => {
  assert.deepEqual(groupByLocalDate([], "Europe/Warsaw"), []);
  const second = { ...record, id: "synthetic-2", takenAt: "2026-01-01T23:30:00Z" };
  const third = { ...record, id: "synthetic-3", takenAt: "2026-01-02T12:00:00Z" };
  const groups = groupByLocalDate([third, record, second], "Europe/Warsaw");
  assert.deepEqual(groups.map((group) => group.date), ["2026-01-01", "2026-01-02"]);
  assert.deepEqual(groups[1].medications.map((item) => item.id), ["synthetic-3", "synthetic-2"]);
  assert.deepEqual(groupByLocalDate([second], "UTC")[0].date, "2026-01-01");
  assert.throws(() => groupByLocalDate([], "Invalid/Zone"), RangeError);
});
