import assert from "node:assert/strict";
import test from "node:test";
import type { MedicationRecord } from "../domain";
import { BackupValidationError, prepareBackupRestore, serializeBackup } from "./backup";

const record: MedicationRecord = {
  id: "synthetic-1",
  medicationName: "Example medication",
  dosage: "Example dose",
  takenAt: "2026-03-29T01:30:00+01:00",
  effectStartedAt: "2026-03-29T01:45:00+01:00",
  effectEndedAt: "2026-03-29T02:15:00+01:00",
};
const exportedAt = "2027-01-01T10:20:30.456Z";

function backup(records: unknown[] = [record]): string {
  return JSON.stringify({ formatVersion: 1, exportedAt, records });
}

function rejectsInvalid(json: string): void {
  assert.throws(() => prepareBackupRestore(json),
    (error: unknown) => error instanceof BackupValidationError && error.code === "invalid_backup");
}

const timed = { id: "wellbeing-timed", recordedAt: "2026-03-29T01:30:00+01:00", legacyDate: null, score: 7, note: "synthetic", createdAt: exportedAt, updatedAt: exportedAt };
const legacy = { ...timed, id: "wellbeing-legacy", recordedAt: null, legacyDate: "2026-03-29" };

test("v2 backup serialization preserves all records and original timestamps", () => {
  const output = serializeBackup([record], [timed, legacy], new Date(exportedAt));
  assert.equal(output.filename, "medication-diary-backup-20270101T102030456Z.json");
  assert.deepEqual(JSON.parse(output.json), { formatVersion: 2, exportedAt, records: [record], wellbeing: [timed, legacy] });
  assert.deepEqual(prepareBackupRestore(output.json), { formatVersion: 2, exportedAt, records: [record], recordCount: 1, wellbeing: [timed, legacy], wellbeingCount: 2 });
  assert.deepEqual(prepareBackupRestore(serializeBackup([], [], new Date(exportedAt)).json).records, []);
});

test("invalid JSON, envelope, metadata, records, and duplicate IDs are rejected", () => {
  rejectsInvalid("{");
  rejectsInvalid("null");
  rejectsInvalid(JSON.stringify({ exportedAt, records: [] }));
  rejectsInvalid(JSON.stringify({ formatVersion: 1, exportedAt, records: [], extra: true }));
  rejectsInvalid(JSON.stringify({ formatVersion: 1, exportedAt: "2027-01-01T10:20:30Z", records: [] }));
  rejectsInvalid(JSON.stringify({ formatVersion: 1, exportedAt: "2027-02-30T10:20:30.456Z", records: [] }));
  rejectsInvalid(JSON.stringify({ formatVersion: 1, exportedAt, records: "invalid" }));
  rejectsInvalid(backup([{ ...record, extra: true }]));
  rejectsInvalid(backup([{ ...record, takenAt: "invalid" }]));
  rejectsInvalid(backup([{ ...record, effectEndedAt: "2026-03-29T01:40:00+01:00" }]));
  rejectsInvalid(backup([record, { ...record }]));
});

test("unsupported backup version has a distinct safe error", () => {
  assert.throws(() => prepareBackupRestore(JSON.stringify({ formatVersion: 3, exportedAt, records: [] })),
    (error: unknown) => error instanceof BackupValidationError && error.code === "unsupported_version" &&
      !error.message.includes(record.medicationName));
});


test("v2 rejects invalid wellbeing, duplicates, malformed fields and medication duplicates", () => {
  const envelope = { formatVersion: 2, exportedAt, records: [record], wellbeing: [timed, legacy] };
  for (const invalid of [
    { ...envelope, wellbeing: [timed, timed] },
    { ...envelope, wellbeing: [{ ...timed, score: 0 }] },
    { ...envelope, wellbeing: [{ ...legacy, legacyDate: "2026-02-30" }] },
    { ...envelope, wellbeing: [{ ...timed, recordedAt: null }] },
    { ...envelope, wellbeing: [{ ...timed, updatedAt: "invalid" }] },
    { ...envelope, wellbeing: [{ ...timed, extra: true }] },
    { ...envelope, records: [record, record] },
    { ...envelope, wellbeing: null },
  ]) rejectsInvalid(JSON.stringify(invalid));
});
