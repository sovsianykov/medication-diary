import { parseIsoTimestamp } from "./time";
import type { WellbeingInput, WellbeingRecord } from "./types";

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
