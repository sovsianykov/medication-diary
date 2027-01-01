import type { MedicationRecord } from "./types";

/** Contract for a future local-only adapter. Daily groups are derived, not stored. */
export interface MedicationRepository {
  getById(id: string): Promise<MedicationRecord | null>;
  list(): Promise<MedicationRecord[]>;
  save(record: MedicationRecord): Promise<void>;
  delete(id: string): Promise<void>;
}
