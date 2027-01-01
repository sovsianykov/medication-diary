/** An ISO 8601 date-time with seconds, an explicit offset, and millisecond precision. */
export type IsoTimestamp = string;

/** A calendar date in YYYY-MM-DD form in the caller's chosen time zone. */
export type LocalDate = string;

export interface MedicationRecord {
  id: string;
  medicationName: string;
  dosage: string;
  takenAt: IsoTimestamp;
  effectStartedAt: IsoTimestamp | null;
  effectEndedAt: IsoTimestamp | null;
}

export interface DailyRecord {
  date: LocalDate;
  medications: MedicationRecord[];
}
