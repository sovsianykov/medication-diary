import {
  groupByLocalDate, parseIsoTimestamp, validateMedicationRecord, validateWellbeingInput,
} from "../domain";
import { wellbeingDate } from "../domain/wellbeing";
import type {
  DailyRecord, LocalDate, MedicationRecord, MedicationRepository, ValidationIssue, WellbeingRecord, WellbeingRepository,
} from "../domain";
import { BackupValidationError, prepareBackupRestore, serializeBackup, validateBackup, type PreparedBackup } from "./backup";
import { createDatabase, type StoredMedicationRecord, type StoredWellbeingRecord } from "./database";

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

export interface LocalMedicationRepository extends MedicationRepository, WellbeingRepository {
  listByDateRange(start: LocalDate, end: LocalDate, timeZone: string): Promise<MedicationRecord[]>;
  listDailyRecords(start: LocalDate, end: LocalDate, timeZone: string): Promise<DailyRecord[]>;
  listReportData(start: LocalDate, end: LocalDate, timeZone: string): Promise<{ medications: MedicationRecord[]; wellbeing: WellbeingRecord[] }>;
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

function toWellbeing(stored: StoredWellbeingRecord): WellbeingRecord {
  const { id, recordedAt, legacyDate, score, note, createdAt, updatedAt } = stored;
  return { id, recordedAt, legacyDate, score, note, createdAt, updatedAt };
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
  options: { databaseName?: string; mode?: "personal" | "demo" } = {},
): LocalMedicationRepository {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is unavailable outside the browser");
  }
  const demo = options.mode === "demo";
  const database = createDatabase(options.databaseName ?? (demo ? "medication-diary-demo" : "medication-diary"), demo);

  const repository: LocalMedicationRepository = {
    async getWellbeing(id) {
      const record = await database.wellbeing.get(id);
      return record ? toWellbeing(record) : null;
    },
    async createWellbeing(input) {
      const invalid = validateWellbeingInput(input);
      if (invalid.length) throw new RangeError(`Invalid wellbeing fields: ${invalid.join(", ")}`);
      const now = new Date().toISOString();
      const record: StoredWellbeingRecord = {
        id: crypto.randomUUID(), recordedAt: now, legacyDate: null, score: input.score,
        note: input.note?.trim() ? input.note : null, createdAt: now, updatedAt: now,
        recordedAtEpochMs: Date.parse(now),
      };
      await database.transaction("rw", database.wellbeing, () => database.wellbeing.add(record));
      return toWellbeing(record);
    },
    async updateWellbeing(id, input) {
      const invalid = validateWellbeingInput(input);
      if (invalid.length) throw new RangeError(`Invalid wellbeing fields: ${invalid.join(", ")}`);
      return database.transaction("rw", database.wellbeing, async () => {
        const previous = await database.wellbeing.get(id);
        if (!previous) throw new RangeError("Wellbeing record not found");
        const record = { ...previous, score: input.score, note: input.note?.trim() ? input.note : null, updatedAt: new Date().toISOString() };
        await database.wellbeing.put(record);
        return toWellbeing(record);
      });
    },
    async deleteWellbeing(id) {
      await database.transaction("rw", database.wellbeing, () => database.wellbeing.delete(id));
    },
    async listWellbeingByDateRange(start, end, timeZone) {
      const [startEpoch, endEpoch] = validateRange(start, end, timeZone);
      const [timed, legacy] = await Promise.all([
        database.wellbeing.where("recordedAtEpochMs").between(startEpoch - 2 * DAY_MS, endEpoch + 3 * DAY_MS, true, false).toArray(),
        database.wellbeing.where("legacyDate").between(start, end, true, true).toArray(),
      ]);
      return [...timed, ...legacy].filter((record) => {
        const date = wellbeingDate(record, timeZone);
        return date >= start && date <= end;
      }).sort((a, b) => {
        const dateOrder = wellbeingDate(a, timeZone).localeCompare(wellbeingDate(b, timeZone));
        if (dateOrder) return dateOrder;
        if (a.recordedAtEpochMs === undefined && b.recordedAtEpochMs !== undefined) return 1;
        if (a.recordedAtEpochMs !== undefined && b.recordedAtEpochMs === undefined) return -1;
        return (a.recordedAtEpochMs ?? 0) - (b.recordedAtEpochMs ?? 0) || a.id.localeCompare(b.id);
      }).map(toWellbeing);
    },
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
    async listReportData(start, end, timeZone) {
      return database.transaction("r", database.medications, database.wellbeing, async () => {
        const [medications, wellbeing] = await Promise.all([
          repository.listByDateRange(start, end, timeZone),
          repository.listWellbeingByDateRange(start, end, timeZone),
        ]);
        return { medications, wellbeing };
      });
    },
    async createBackup(now = new Date()) {
      const { medications, wellbeing } = await database.transaction("r", database.medications, database.wellbeing, async () => ({
        medications: (await database.medications.toArray()).sort(compareRecords).map(toRecord),
        wellbeing: (await database.wellbeing.toArray()).map(toWellbeing),
      }));
      return serializeBackup(medications, wellbeing, now, demo);
    },
    prepareRestore(json) {
      return prepareBackupRestore(json, demo);
    },
    async replaceFromBackup(prepared) {
      if (prepared.syntheticData !== undefined && (!demo || prepared.syntheticData !== true)) {
        throw new BackupValidationError("invalid_backup");
      }
      const backup = validateBackup({
        formatVersion: prepared.formatVersion,
        exportedAt: prepared.exportedAt,
        records: prepared.records,
        ...(prepared.formatVersion === 2 ? { wellbeing: prepared.wellbeing } : {}),
      });
      if (prepared.recordCount !== backup.recordCount ||
        (prepared.formatVersion === 2 && (backup.formatVersion !== 2 || prepared.wellbeingCount !== backup.wellbeingCount))) {
        throw new BackupValidationError("invalid_backup");
      }
      const stored: StoredMedicationRecord[] = backup.records.map((record) => ({
        ...record,
        takenAtEpochMs: parseIsoTimestamp(record.takenAt)!,
      }));
      if (backup.formatVersion === 1) {
        await database.transaction("rw", database.medications, async () => {
          await database.medications.clear();
          await database.medications.bulkAdd(stored);
        });
      } else {
        const wellbeing: StoredWellbeingRecord[] = backup.wellbeing.map((record) => ({
          ...record,
          ...(record.recordedAt === null ? {} : { recordedAtEpochMs: parseIsoTimestamp(record.recordedAt)! }),
        }));
        await database.transaction("rw", database.medications, database.wellbeing, async () => {
          await database.medications.clear();
          await database.wellbeing.clear();
          await database.medications.bulkAdd(stored);
          await database.wellbeing.bulkAdd(wellbeing);
        });
      }
      return stored.length;
    },
    close() {
      database.close();
    },
  };
  return repository;
}
