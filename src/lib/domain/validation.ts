import { parseIsoTimestamp } from "./time";
import type { MedicationRecord } from "./types";

export type ValidationIssueCode =
  | "required"
  | "invalid_type"
  | "invalid_timestamp"
  | "chronological_order";

export interface ValidationIssue {
  field: keyof MedicationRecord;
  code: ValidationIssueCode;
}

const textFields = ["id", "medicationName", "dosage"] as const;
const timestampFields = ["takenAt", "effectStartedAt", "effectEndedAt"] as const;

/** Return field-specific issues without changing the input. */
export function validateMedicationRecord(value: unknown): ValidationIssue[] {
  const record = value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const issues: ValidationIssue[] = [];

  for (const field of textFields) {
    const fieldValue = record[field];
    if (fieldValue === undefined || fieldValue === null || fieldValue === "") {
      issues.push({ field, code: "required" });
    } else if (typeof fieldValue !== "string") {
      issues.push({ field, code: "invalid_type" });
    } else if (fieldValue.trim() === "") {
      issues.push({ field, code: "required" });
    }
  }

  const instants: Partial<Record<(typeof timestampFields)[number], number>> = {};
  for (const field of timestampFields) {
    const fieldValue = record[field];
    if (fieldValue === undefined || (field === "takenAt" && fieldValue === null)) {
      issues.push({ field, code: "required" });
    } else if (fieldValue === null) {
      continue;
    } else if (typeof fieldValue !== "string") {
      issues.push({ field, code: "invalid_type" });
    } else {
      const instant = parseIsoTimestamp(fieldValue);
      if (instant === null) issues.push({ field, code: "invalid_timestamp" });
      else instants[field] = instant;
    }
  }

  const taken = instants.takenAt;
  const started = instants.effectStartedAt;
  const ended = instants.effectEndedAt;
  if (taken !== undefined && started !== undefined && started < taken) {
    issues.push({ field: "effectStartedAt", code: "chronological_order" });
  }
  if (ended !== undefined && ((taken !== undefined && ended < taken) ||
    (started !== undefined && ended < started))) {
    issues.push({ field: "effectEndedAt", code: "chronological_order" });
  }

  return issues;
}
