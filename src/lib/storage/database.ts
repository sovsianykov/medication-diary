import Dexie, { type EntityTable } from "dexie";
import type { MedicationRecord } from "../domain";

export interface StoredMedicationRecord extends MedicationRecord {
  takenAtEpochMs: number;
}

export type MedicationDatabase = Dexie & {
  medications: EntityTable<StoredMedicationRecord, "id">;
};

export function createDatabase(name: string): MedicationDatabase {
  const database = new Dexie(name) as MedicationDatabase;
  database.version(1).stores({ medications: "id, takenAtEpochMs" });
  return database;
}
