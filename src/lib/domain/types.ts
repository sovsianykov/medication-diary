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

export interface DailyWellbeingInput {
  /** The selected calendar day stays fixed across time zones. */
  date: LocalDate;
  score: number;
  note: string | null;
}

export interface DailyWellbeing extends DailyWellbeingInput {
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

/** Historical assessments may have a fixed legacy date but no known time. */
export interface WellbeingRecord {
  id: string;
  recordedAt: IsoTimestamp | null;
  legacyDate: LocalDate | null;
  score: number;
  note: string | null;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

export interface WellbeingInput {
  score: number;
  note: string | null;
}
