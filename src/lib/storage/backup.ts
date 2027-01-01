import { validateMedicationRecord } from "../domain";
import type { MedicationRecord, WellbeingRecord } from "../domain";
import { validateWellbeingRecord } from "../domain/wellbeing";

const ENVELOPE_FIELDS = ["formatVersion", "exportedAt", "records"];
const WELLBEING_FIELDS = ["id", "recordedAt", "legacyDate", "score", "note", "createdAt", "updatedAt"];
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

interface PreparedBackupBase {
  exportedAt: string;
  records: MedicationRecord[];
  recordCount: number;
  syntheticData?: true;
}

export type PreparedBackup = PreparedBackupBase & (
  | { formatVersion: 1 }
  | { formatVersion: 2; wellbeing: WellbeingRecord[]; wellbeingCount: number }
);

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
  if (value.formatVersion !== 1 && value.formatVersion !== 2) throw new BackupValidationError("unsupported_version");
  const fields = value.formatVersion === 2 ? [...ENVELOPE_FIELDS, "wellbeing"] : ENVELOPE_FIELDS;
  if (!hasExactFields(value, fields) || !isCanonicalUtcTimestamp(value.exportedAt) ||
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
  if (value.formatVersion === 1) return { formatVersion: 1, exportedAt: value.exportedAt, records, recordCount: records.length };
  if (!Array.isArray(value.wellbeing)) throw new BackupValidationError("invalid_backup");
  const wellbeing: WellbeingRecord[] = [];
  const wellbeingIds = new Set<string>();
  for (const candidate of value.wellbeing) {
    if (!isObject(candidate) || !hasExactFields(candidate, WELLBEING_FIELDS) ||
      !validateWellbeingRecord(candidate as unknown as WellbeingRecord)) throw new BackupValidationError("invalid_backup");
    const record = candidate as unknown as WellbeingRecord;
    if (wellbeingIds.has(record.id)) throw new BackupValidationError("invalid_backup");
    wellbeingIds.add(record.id);
    const { id, recordedAt, legacyDate, score, note, createdAt, updatedAt } = record;
    wellbeing.push({ id, recordedAt, legacyDate, score, note, createdAt, updatedAt });
  }
  return { formatVersion: 2, exportedAt: value.exportedAt, records, recordCount: records.length, wellbeing, wellbeingCount: wellbeing.length };
}

export function prepareBackupRestore(json: string, allowSynthetic = false): PreparedBackup {
  if (typeof json !== "string") throw new BackupValidationError("invalid_backup");
  let value: unknown;
  try { value = JSON.parse(json); }
  catch { throw new BackupValidationError("invalid_backup"); }
  if (isObject(value) && Object.hasOwn(value, "syntheticData")) {
    if (!allowSynthetic || value.syntheticData !== true) {
      throw new BackupValidationError("invalid_backup");
    }
    const envelope = { ...value };
    delete envelope.syntheticData;
    return { ...validateBackup(envelope), syntheticData: true };
  }
  return validateBackup(value);
}

export function serializeBackup(records: MedicationRecord[], wellbeing: WellbeingRecord[], now: Date, synthetic = false): { json: string; filename: string } {
  let exportedAt: string;
  try { exportedAt = now.toISOString(); }
  catch { throw new BackupValidationError("invalid_backup"); }
  const backup = validateBackup({ formatVersion: 2, exportedAt, records, wellbeing });
  if (backup.formatVersion !== 2) throw new BackupValidationError("invalid_backup");
  const stamp = exportedAt.replace(/[-:.]/g, "");
  return {
    json: JSON.stringify({ formatVersion: 2, exportedAt, records: backup.records, wellbeing: backup.wellbeing, ...(synthetic ? { syntheticData: true } : {}) }),
    filename: `medication-diary-${synthetic ? "synthetic-demo-" : ""}backup-${stamp}.json`,
  };
}
