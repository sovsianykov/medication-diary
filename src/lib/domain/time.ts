import type { MedicationRecord } from "./types";

const ISO_TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))$/;

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Parse the supported ISO 8601 form. Reject invalid dates and missing offsets. */
export function parseIsoTimestamp(value: string): number | null {
  const match = ISO_TIMESTAMP.exec(value);
  if (!match) return null;

  const [, yearText, monthText, dayText, hourText, minuteText, secondText, , zone, , offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const offsetHour = zone === "Z" ? 0 : Number(offsetHourText);
  const offsetMinute = zone === "Z" ? 0 : Number(offsetMinuteText);
  const monthDays = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  if (
    year < 1 || month < 1 || month > 12 || day < 1 || day > monthDays[month - 1] ||
    hour > 23 || minute > 59 || second > 59 ||
    offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute !== 0)
  ) return null;

  const epoch = Date.parse(value);
  return Number.isFinite(epoch) ? epoch : null;
}

function requiredInstant(value: string): number {
  const instant = parseIsoTimestamp(value);
  if (instant === null) throw new RangeError("Invalid ISO 8601 timestamp");
  return instant;
}

function elapsedMinutes(start: string, end: string): number {
  const startInstant = requiredInstant(start);
  const endInstant = requiredInstant(end);
  if (endInstant < startInstant) throw new RangeError("Timestamps are out of chronological order");
  return (endInstant - startInstant) / 60_000;
}

/** Elapsed minutes from medication taken to effect start, or null when unknown. */
export function calculateOnsetMinutes(record: MedicationRecord): number | null {
  return record.effectStartedAt === null
    ? null
    : elapsedMinutes(record.takenAt, record.effectStartedAt);
}

/** Elapsed minutes of an effect, or null while either endpoint is unknown. */
export function calculateEffectDurationMinutes(record: MedicationRecord): number | null {
  return record.effectStartedAt === null || record.effectEndedAt === null
    ? null
    : elapsedMinutes(record.effectStartedAt, record.effectEndedAt);
}
