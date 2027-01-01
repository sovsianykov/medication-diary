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

test("v1 backup serialization preserves IDs and original timestamp strings", () => {
  const output = serializeBackup([record], new Date(exportedAt));
  assert.equal(output.filename, "medication-diary-backup-20270101T102030456Z.json");
  assert.deepEqual(JSON.parse(output.json), { formatVersion: 1, exportedAt, records: [record] });
  assert.deepEqual(prepareBackupRestore(output.json), { formatVersion: 1, exportedAt, records: [record], recordCount: 1 });
  assert.deepEqual(prepareBackupRestore(serializeBackup([], new Date(exportedAt)).json).records, []);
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
  assert.throws(() => prepareBackupRestore(JSON.stringify({ formatVersion: 2, exportedAt, records: [] })),
    (error: unknown) => error instanceof BackupValidationError && error.code === "unsupported_version" &&
      !error.message.includes(record.medicationName));
});
