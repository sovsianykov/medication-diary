import { parseIsoTimestamp } from "./time";
import type { LocalDate, WellbeingInput, WellbeingRecord } from "./types";

// Keep only the active timezone's formatter, never a record or its derived date.
let dateFormat: { timeZone: string; formatter: Intl.DateTimeFormat } | undefined;

/** Project timed assessments into the viewing zone. Legacy dates stay fixed. */
export function wellbeingDate(record: WellbeingRecord, timeZone: string): LocalDate {
  if (record.legacyDate !== null) return record.legacyDate;
  const instant = record.recordedAt === null ? null : parseIsoTimestamp(record.recordedAt);
  if (instant === null) throw new RangeError("Invalid wellbeing timestamp");
  if (!dateFormat || dateFormat.timeZone !== timeZone) {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone, calendar: "gregory", numberingSystem: "latn", year: "numeric", month: "2-digit", day: "2-digit",
    });
    dateFormat = { timeZone, formatter };
  }
  const parts = dateFormat.formatter.formatToParts(instant);
  const part = (name: string) => parts.find((item) => item.type === name)!.value;
  return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
}

/** Check calendar validity without converting the stored day to a viewing timezone. */
export function isWellbeingDate(date: unknown): date is string {
  return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && parseIsoTimestamp(`${date}T00:00:00Z`) !== null;
}

export function validateWellbeingInput(value: unknown): (keyof WellbeingInput)[] {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return ["score", "note"];
  const { score, note } = value as Record<string, unknown>;
  const invalid: (keyof WellbeingInput)[] = [];
  if (typeof score !== "number" || !Number.isInteger(score) || score < 1 || score > 10) invalid.push("score");
  if (note !== null && typeof note !== "string") invalid.push("note");
  return invalid;
}

/** Validate both timestamped and legacy date-only records without inventing a time. */
export function validateWellbeingRecord(value: WellbeingRecord): boolean {
  if (!value || typeof value !== "object" || typeof value.id !== "string" || !value.id.trim()) return false;
  if (validateWellbeingInput(value).length) return false;
  const validTime = typeof value.recordedAt === "string" && parseIsoTimestamp(value.recordedAt) !== null && value.legacyDate === null;
  const validLegacy = value.recordedAt === null && isWellbeingDate(value.legacyDate);
  return (validTime || validLegacy) && typeof value.createdAt === "string" && parseIsoTimestamp(value.createdAt) !== null &&
    typeof value.updatedAt === "string" && parseIsoTimestamp(value.updatedAt) !== null;
}
