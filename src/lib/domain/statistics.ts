import { groupByLocalDate } from "./grouping";
import type { LocalDate, MedicationRecord, WellbeingRecord } from "./types";
import { isWellbeingDate, wellbeingDate } from "./wellbeing";

export interface StatisticsRange {
  start: LocalDate;
  end: LocalDate;
  timeZone: string;
}

const DAY_MS = 86_400_000;
const PAGE_DAYS = 30;

// UTC midnights are calendar coordinates only. Actual days can span 23 or 25 hours.
function calendarDay(date: LocalDate): number {
  if (!isWellbeingDate(date)) throw new RangeError("Invalid calendar date");
  return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

function calendarDate(day: number): LocalDate {
  const date = new Date(day * DAY_MS).toISOString().slice(0, 10);
  if (!isWellbeingDate(date)) throw new RangeError("Calendar date out of bounds");
  return date;
}

function bounds({ start, end, timeZone }: StatisticsRange) {
  const first = calendarDay(start);
  const last = calendarDay(end);
  if (first > last) throw new RangeError("Date range is reversed");
  if (!timeZone) throw new RangeError("A time zone is required");
  new Intl.DateTimeFormat("en-US", { timeZone });
  return { first, length: last - first + 1 };
}

export function presetRange(today: LocalDate, days: 7 | 14 | 30, timeZone: string): StatisticsRange {
  const start = calendarDate(calendarDay(today) - days + 1);
  return { start, end: today, timeZone };
}

/** Materialize only the requested page, including dates with no records. */
export function statisticsPage(range: StatisticsRange, pageIndex: number) {
  const { first, length } = bounds(range);
  const pageCount = Math.ceil(length / PAGE_DAYS);
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pageCount) {
    throw new RangeError("Invalid statistics page");
  }
  const offset = pageIndex * PAGE_DAYS;
  const size = Math.min(PAGE_DAYS, length - offset);
  const dates = Array.from({ length: size }, (_, index) => calendarDate(first + offset + index));
  return { dates, pageCount };
}

interface WellbeingSummary {
  count: number;
  legacyCount: number;
  average: number | null;
  min: number | null;
  max: number | null;
}

export interface WellbeingDay extends WellbeingSummary {
  records: WellbeingRecord[];
}

function summarizeScores(records: readonly WellbeingRecord[]): WellbeingSummary {
  let count = 0;
  let sum = 0;
  let min: number | null = null;
  let max: number | null = null;
  for (const { recordedAt, score } of records) {
    if (recordedAt === null) continue;
    count++;
    sum += score;
    min = Math.min(min ?? score, score);
    max = Math.max(max ?? score, score);
  }
  return { count, legacyCount: records.length - count, average: count ? sum / count : null, min, max };
}

/** Every timed score has equal weight regardless of the number recorded on its day. */
export function aggregateWellbeing(
  records: readonly WellbeingRecord[],
  range: StatisticsRange,
): WellbeingSummary & { days: ReadonlyMap<LocalDate, WellbeingDay> } {
  bounds(range);
  const groups = new Map<LocalDate, WellbeingRecord[]>();
  const included: WellbeingRecord[] = [];
  for (const record of records) {
    const date = wellbeingDate(record, range.timeZone);
    if (date < range.start || date > range.end) continue;
    const group = groups.get(date) ?? [];
    group.push(record);
    groups.set(date, group);
    included.push(record);
  }
  const days = new Map<LocalDate, WellbeingDay>();
  for (const [date, group] of groups) {
    days.set(date, { ...summarizeScores(group), records: group });
  }
  return { ...summarizeScores(included), days };
}

/** Parse an explicit mg dose to integer millionths. Unsupported formats stay unknown. */
export function parseDosageMg(text: string): bigint | null {
  const match = /^(\d{1,15})(?:\.(\d{1,6}))?[ \t\u00a0]*(?:mg|мг)$/.exec(text.trim());
  if (!match) return null;
  return BigInt(match[1] + (match[2] ?? "").padEnd(6, "0"));
}

interface MedicationSummary {
  totalMillionths: bigint | null;
  excludedCount: number;
}

export interface MedicationDay extends MedicationSummary {
  records: MedicationRecord[];
}

/** Divide the exact total by validDays only at display time. Explicit zero counts. */
export function aggregateMedication(
  records: readonly MedicationRecord[],
  range: StatisticsRange,
  name: string,
): MedicationSummary & { validDays: number; days: ReadonlyMap<LocalDate, MedicationDay> } {
  bounds(range);
  const days = new Map<LocalDate, MedicationDay>();
  const selected = records.filter((record) => record.medicationName === name);
  let validDays = 0;
  let excludedCount = 0;
  let total = BigInt(0);
  for (const { date, medications } of groupByLocalDate(selected, range.timeZone)) {
    if (date < range.start || date > range.end) continue;
    let dailyTotal: bigint | null = null;
    let excluded = 0;
    for (const { dosage } of medications) {
      const amount = parseDosageMg(dosage);
      if (amount === null) excluded++;
      else dailyTotal = (dailyTotal ?? BigInt(0)) + amount;
    }
    if (dailyTotal !== null) {
      validDays++;
      total += dailyTotal;
    }
    excludedCount += excluded;
    days.set(date, { totalMillionths: dailyTotal, excludedCount: excluded, records: medications });
  }
  return { totalMillionths: validDays ? total : null, validDays, excludedCount, days };
}
