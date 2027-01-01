import Dexie, { type EntityTable } from "dexie";
import type { DailyWellbeing, MedicationRecord, WellbeingRecord } from "../domain";

export interface StoredMedicationRecord extends MedicationRecord {
  takenAtEpochMs: number;
}

export interface StoredWellbeingRecord extends WellbeingRecord {
  recordedAtEpochMs?: number;
}

export type MedicationDatabase = Dexie & {
  medications: EntityTable<StoredMedicationRecord, "id">;
  dailyWellbeing: EntityTable<DailyWellbeing, "date">;
  wellbeing: EntityTable<StoredWellbeingRecord, "id">;
  demoMetadata: EntityTable<{ key: string }, "key">;
};

export function createDatabase(name: string, demo = false): MedicationDatabase {
  const database = new Dexie(name) as MedicationDatabase;
  database.version(1).stores({ medications: "id, takenAtEpochMs" });
  database.version(2).stores({ dailyWellbeing: "date" });
  // Keep the old table available during upgrade; its rows are removed after the copy.
  database.version(3).stores({ wellbeing: "id, recordedAtEpochMs, legacyDate" }).upgrade(async (transaction) => {
    const old = transaction.table<DailyWellbeing, string>("dailyWellbeing");
    const rows = await old.toArray();
    await transaction.table<StoredWellbeingRecord, string>("wellbeing").bulkAdd(rows.map((row) => ({
      id: `legacy:${row.date}`, recordedAt: null, legacyDate: row.date,
      score: row.score, note: row.note, createdAt: row.createdAt, updatedAt: row.updatedAt,
    })));
    await old.clear();
  });
  if (demo) database.version(4).stores({ demoMetadata: "key" });
  return database;
}
