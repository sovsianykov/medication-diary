import { groupByLocalDate, parseIsoTimestamp, validateMedicationRecord } from "../domain";
import type { DailyRecord, LocalDate, MedicationRecord, MedicationRepository, ValidationIssue } from "../domain";
import { BackupValidationError, prepareBackupRestore, serializeBackup, validateBackup, type PreparedBackup } from "./backup";
import { createDatabase, type StoredMedicationRecord } from "./database";

const DAY_MS = 86_400_000;
const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export class RecordValidationError extends Error {
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    super("Medication record validation failed");
    this.name = "RecordValidationError";
    this.issues = issues;
  }
}

export interface LocalMedicationRepository extends MedicationRepository {
  listByDateRange(start: LocalDate, end: LocalDate, timeZone: string): Promise<MedicationRecord[]>;
  listDailyRecords(start: LocalDate, end: LocalDate, timeZone: string): Promise<DailyRecord[]>;
  createBackup(now?: Date): Promise<{ json: string; filename: string }>;
  prepareRestore(json: string): PreparedBackup;
  replaceFromBackup(prepared: PreparedBackup): Promise<number>;
  close(): void;
}

function toRecord(stored: StoredMedicationRecord): MedicationRecord {
  return {
    id: stored.id,
    medicationName: stored.medicationName,
    dosage: stored.dosage,
    takenAt: stored.takenAt,
    effectStartedAt: stored.effectStartedAt,
    effectEndedAt: stored.effectEndedAt,
  };
}

function compareRecords(left: StoredMedicationRecord, right: StoredMedicationRecord): number {
  return left.takenAtEpochMs - right.takenAtEpochMs || left.id.localeCompare(right.id);
}

function utcMidnight(date: LocalDate): number {
  const match = LOCAL_DATE.exec(date);
  if (!match) throw new RangeError("Invalid local date");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1) throw new RangeError("Invalid local date");
  const midnight = new Date(0);
  midnight.setUTCHours(0, 0, 0, 0);
  midnight.setUTCFullYear(year, month - 1, day);
  if (midnight.getUTCFullYear() !== year || midnight.getUTCMonth() !== month - 1 ||
    midnight.getUTCDate() !== day) throw new RangeError("Invalid local date");
  return midnight.getTime();
}

function validateRange(start: LocalDate, end: LocalDate, timeZone: string): [number, number] {
  const startEpoch = utcMidnight(start);
  const endEpoch = utcMidnight(end);
  if (startEpoch > endEpoch) throw new RangeError("Date range is reversed");
  if (typeof timeZone !== "string" || timeZone.trim() === "") {
    throw new RangeError("A time zone is required");
  }
  new Intl.DateTimeFormat("en-US", { timeZone });
  return [startEpoch, endEpoch];
}

/** Construct only in browser execution; importing this module does not open IndexedDB. */
export function createMedicationRepository(
  options: { databaseName?: string } = {},
): LocalMedicationRepository {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is unavailable outside the browser");
  }
  const database = createDatabase(options.databaseName ?? "medication-diary");

  const repository: LocalMedicationRepository = {
    async getById(id) {
      const stored = await database.medications.get(id);
      return stored ? toRecord(stored) : null;
    },
    async list() {
      const stored = await database.medications.toArray();
      return stored.sort(compareRecords).map(toRecord);
    },
    async save(record) {
      const issues = validateMedicationRecord(record);
      if (issues.length > 0) throw new RecordValidationError(issues);
      const epoch = parseIsoTimestamp(record.takenAt);
      if (epoch === null) throw new RecordValidationError([{ field: "takenAt", code: "invalid_timestamp" }]);
      const stored: StoredMedicationRecord = { ...toRecord({ ...record, takenAtEpochMs: epoch }), takenAtEpochMs: epoch };
      await database.transaction("rw", database.medications, () => database.medications.put(stored));
    },
    async delete(id) {
      await database.transaction("rw", database.medications, () => database.medications.delete(id));
    },
    async listByDateRange(start, end, timeZone) {
      const [startEpoch, endEpoch] = validateRange(start, end, timeZone);
      // IANA offsets are within this generous window; local dates are filtered below.
      const stored = await database.medications.where("takenAtEpochMs")
        .between(startEpoch - 2 * DAY_MS, endEpoch + 3 * DAY_MS, true, false).toArray();
      const records = stored.sort(compareRecords).map(toRecord);
      return groupByLocalDate(records, timeZone)
        .filter((group) => group.date >= start && group.date <= end)
        .flatMap((group) => group.medications)
        .sort((left, right) => {
          const leftEpoch = parseIsoTimestamp(left.takenAt)!;
          const rightEpoch = parseIsoTimestamp(right.takenAt)!;
          return leftEpoch - rightEpoch || left.id.localeCompare(right.id);
        });
    },
    async listDailyRecords(start, end, timeZone) {
      return groupByLocalDate(await repository.listByDateRange(start, end, timeZone), timeZone);
    },
    async createBackup(now = new Date()) {
      return serializeBackup(await repository.list(), now);
    },
    prepareRestore(json) {
      return prepareBackupRestore(json);
    },
    async replaceFromBackup(prepared) {
      const backup = validateBackup({
        formatVersion: prepared.formatVersion,
        exportedAt: prepared.exportedAt,
        records: prepared.records,
      });
      if (prepared.recordCount !== backup.recordCount) {
        throw new BackupValidationError("invalid_backup");
      }
      const stored: StoredMedicationRecord[] = backup.records.map((record) => ({
        ...record,
        takenAtEpochMs: parseIsoTimestamp(record.takenAt)!,
      }));
      await database.transaction("rw", database.medications, async () => {
        await database.medications.clear();
        await database.medications.bulkAdd(stored);
      });
      return stored.length;
    },
    close() {
      database.close();
    },
  };
  return repository;
}
