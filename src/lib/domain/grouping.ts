import { parseIsoTimestamp } from "./time";
import type { DailyRecord, MedicationRecord } from "./types";

/** Group by takenAt in an explicit IANA time zone. Days sort ascending. */
export function groupByLocalDate(
  records: readonly MedicationRecord[],
  timeZone: string,
): DailyRecord[] {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const groups = new Map<string, MedicationRecord[]>();

  for (const record of records) {
    const instant = parseIsoTimestamp(record.takenAt);
    if (instant === null) throw new RangeError("Invalid ISO 8601 timestamp");
    const parts = formatter.formatToParts(new Date(instant));
    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;
    if (!year || !month || !day) throw new RangeError("Cannot determine local date");
    const date = `${year.padStart(4, "0")}-${month}-${day}`;
    const medications = groups.get(date) ?? [];
    medications.push(record);
    groups.set(date, medications);
  }

  return [...groups].sort(([left], [right]) => left.localeCompare(right))
    .map(([date, medications]) => ({ date, medications }));
}
