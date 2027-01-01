import type { LocalDate, MedicationRecord, WellbeingInput, WellbeingRecord } from "./types";

/** Contract for a future local-only adapter. Daily groups are derived, not stored. */
export interface MedicationRepository {
  getById(id: string): Promise<MedicationRecord | null>;
  list(): Promise<MedicationRecord[]>;
  save(record: MedicationRecord): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface WellbeingRepository {
  getWellbeing(id: string): Promise<WellbeingRecord | null>;
  createWellbeing(input: WellbeingInput): Promise<WellbeingRecord>;
  updateWellbeing(id: string, input: WellbeingInput): Promise<WellbeingRecord>;
  deleteWellbeing(id: string): Promise<void>;
  listWellbeingByDateRange(start: LocalDate, end: LocalDate, timeZone: string): Promise<WellbeingRecord[]>;
}
