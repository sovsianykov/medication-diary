import { validateMedicationRecord } from "../domain";
import type { MedicationRecord } from "../domain";

const ENVELOPE_FIELDS = ["formatVersion", "exportedAt", "records"];
const RECORD_FIELDS = ["id", "medicationName", "dosage", "takenAt", "effectStartedAt", "effectEndedAt"];
const UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export type BackupErrorCode = "invalid_backup" | "unsupported_version";

export class BackupValidationError extends Error {
  readonly code: BackupErrorCode;

  constructor(code: BackupErrorCode) {
    super(code === "unsupported_version" ? "Unsupported backup version" : "Invalid backup file");
    this.name = "BackupValidationError";
    this.code = code;
  }
}

export interface PreparedBackup {
  formatVersion: 1;
  exportedAt: string;
  records: MedicationRecord[];
  recordCount: number;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactFields(value: Record<string, unknown>, fields: string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === fields.length && fields.every((field) => Object.hasOwn(value, field));
}

function isCanonicalUtcTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !UTC_TIMESTAMP.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

/** Validate an entire backup and copy only known domain fields. No database access occurs. */
export function validateBackup(value: unknown): PreparedBackup {
  if (!isObject(value) || !Object.hasOwn(value, "formatVersion")) {
    throw new BackupValidationError("invalid_backup");
  }
  if (value.formatVersion !== 1) throw new BackupValidationError("unsupported_version");
  if (!hasExactFields(value, ENVELOPE_FIELDS) || !isCanonicalUtcTimestamp(value.exportedAt) ||
    !Array.isArray(value.records)) {
    throw new BackupValidationError("invalid_backup");
  }

  const seen = new Set<string>();
  const records: MedicationRecord[] = [];
  for (const candidate of value.records) {
    if (!isObject(candidate) || !hasExactFields(candidate, RECORD_FIELDS) ||
      validateMedicationRecord(candidate).length > 0) {
      throw new BackupValidationError("invalid_backup");
    }
    const record = candidate as unknown as MedicationRecord;
    if (seen.has(record.id)) throw new BackupValidationError("invalid_backup");
    seen.add(record.id);
    records.push({
      id: record.id,
      medicationName: record.medicationName,
      dosage: record.dosage,
      takenAt: record.takenAt,
      effectStartedAt: record.effectStartedAt,
      effectEndedAt: record.effectEndedAt,
    });
  }
  return { formatVersion: 1, exportedAt: value.exportedAt, records, recordCount: records.length };
}

export function prepareBackupRestore(json: string): PreparedBackup {
  if (typeof json !== "string") throw new BackupValidationError("invalid_backup");
  let value: unknown;
  try { value = JSON.parse(json); }
  catch { throw new BackupValidationError("invalid_backup"); }
  return validateBackup(value);
}

export function serializeBackup(records: MedicationRecord[], now: Date): { json: string; filename: string } {
  let exportedAt: string;
  try { exportedAt = now.toISOString(); }
  catch { throw new BackupValidationError("invalid_backup"); }
  const backup = validateBackup({ formatVersion: 1, exportedAt, records });
  const stamp = exportedAt.replace(/[-:.]/g, "");
  return {
    json: JSON.stringify({ formatVersion: 1, exportedAt, records: backup.records }),
    filename: `medication-diary-backup-${stamp}.json`,
  };
}
