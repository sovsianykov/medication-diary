import assert from "node:assert/strict";
import test from "node:test";
import {
  aggregateMedication, aggregateWellbeing, parseDosageMg, presetRange, statisticsPage,
} from "./statistics";
import type { MedicationRecord, WellbeingRecord } from "./types";

const range = { start: "2028-02-28", end: "2028-03-01", timeZone: "Europe/Warsaw" };

function assessment(id: string, score: number, recordedAt: string | null, legacyDate: string | null = null): WellbeingRecord {
  const createdAt = "2028-03-02T00:00:00Z";
  return { id, score, recordedAt, legacyDate, note: "synthetic", createdAt, updatedAt: createdAt };
}

function medication(id: string, dosage: string, takenAt: string, medicationName = "Pramipex"): MedicationRecord {
  return { id, dosage, takenAt, medicationName, effectStartedAt: null, effectEndedAt: null };
}

test("presets include today across DST, leap day and year boundaries", () => {
  const zone = "Europe/Warsaw";
  const week = presetRange("2026-03-30", 7, zone);
  assert.deepEqual(week, { start: "2026-03-24", end: "2026-03-30", timeZone: zone });
  assert.deepEqual(statisticsPage(week, 0).dates, [
    "2026-03-24", "2026-03-25", "2026-03-26", "2026-03-27", "2026-03-28", "2026-03-29", "2026-03-30",
  ]);
  assert.equal(presetRange("2027-01-01", 14, zone).start, "2026-12-19");
  assert.equal(presetRange("2028-03-01", 30, zone).start, "2028-02-01");
  assert.deepEqual(statisticsPage(range, 0), { dates: ["2028-02-28", "2028-02-29", "2028-03-01"], pageCount: 1 });
});

test("custom pages are bounded and ordered even for the full calendar span", () => {
  const span = { ...range, start: "0001-01-01", end: "9999-12-31" };
  const page = statisticsPage(span, 0);
  assert.equal(page.dates.length, 30);
  assert.equal(page.dates[0], span.start);
  assert.equal(statisticsPage(span, 1).dates[0], "0001-01-31");
  assert.equal(statisticsPage(span, page.pageCount - 1).dates.at(-1), span.end);
  assert.deepEqual(statisticsPage({ ...range, end: range.start }, 0).dates, [range.start]);
  for (const index of [-1, 0.5, page.pageCount]) assert.throws(() => statisticsPage(span, index), RangeError);
  for (const invalid of [
    { ...range, start: "2027-02-29" }, { ...range, start: "2028-03-02" }, { ...range, end: "" },
    { ...range, timeZone: "Unknown/Zone" },
  ]) assert.throws(() => statisticsPage(invalid, 0), RangeError);
});

test("daily and period scores weight each timed assessment once and retain excluded details", () => {
  const records = [
    assessment("before", 1, "2028-02-27T22:59:59Z"),
    assessment("first", 2, "2028-02-27T23:00:00Z"),
    assessment("second", 6, "2028-02-28T15:00:00+01:00"),
    assessment("legacy", 1, null, range.start),
    assessment("last", 10, "2028-03-01T22:59:59Z"),
    assessment("after", 1, "2028-03-01T23:00:00Z"),
  ];
  const original = structuredClone(records);
  const { days, ...summary } = aggregateWellbeing(records, range);
  assert.deepEqual(summary, { count: 3, average: 6, min: 2, max: 10, legacyCount: 1 });
  assert.deepEqual(days.get(range.start), {
    count: 2, average: 4, min: 2, max: 6, legacyCount: 1, records: original.slice(1, 4),
  });
  assert.equal(days.has("2028-02-29"), false);
  assert.equal(days.get(range.end)?.average, 10);
  assert.deepEqual(records, original);
});

test("missing and legacy-only scores never become zero or shift to a different day", () => {
  const legacy = assessment("legacy", 9, null, "2028-02-29");
  for (const timeZone of ["Pacific/Honolulu", "Pacific/Kiritimati"]) {
    const { days, ...summary } = aggregateWellbeing([legacy], { ...range, timeZone });
    assert.deepEqual(summary, { count: 0, average: null, min: null, max: null, legacyCount: 1 });
    assert.deepEqual(days.get("2028-02-29"), { ...summary, records: [legacy] });
  }
  assert.equal(aggregateWellbeing([], range).average, null);
});

test("repeated DST hours remain separate assessments and viewing zones change grouping", () => {
  const records = [
    assessment("a", 3, "2026-10-25T02:30:00+02:00"),
    assessment("b", 7, "2026-10-25T02:30:00+01:00"),
  ];
  const dates = { ...range, start: "2026-10-24", end: "2026-10-25" };
  assert.equal(aggregateWellbeing(records, dates).days.get(dates.end)?.average, 5);
  assert.equal(aggregateWellbeing(records, { ...dates, timeZone: "America/New_York" }).days.get(dates.start)?.count, 2);
});

test("dose parser requires bounded unsigned decimals with an explicit milligram unit", () => {
  assert.equal(parseDosageMg("0.25 mg"), BigInt(250000));
  assert.equal(parseDosageMg(" 0.000001 мг "), BigInt(1));
  assert.equal(parseDosageMg("0mg"), BigInt(0));
  assert.equal(parseDosageMg("999999999999999.999999 mg"), BigInt("999999999999999999999"));
  for (const value of [
    "", "0.25", "1 tablet", "1g", "10 ml", "1/2 mg", "1e2 mg", "-1 mg", "+1 mg", "1,000 mg",
    "1. mg", ".2 mg", "1 000 mg", "1 mg twice", "1 mg + 2 mg", "0.0000001 mg", "1000000000000000 mg",
  ]) assert.equal(parseDosageMg(value), null);
});

test("daily dosage totals stay exact, isolate names, and count only days with valid doses", () => {
  const first = "2028-02-27T23:00:00Z";
  const last = "2028-03-01T22:59:59Z";
  const records = [
    medication("before", "50 mg", "2028-02-27T22:59:59Z"),
    medication("one", "0.1 mg", first), medication("two", "0.2 mg", first),
    medication("unknown", "1 tablet", first), medication("other", "100 mg", first, "Madopar"),
    medication("legacy", "0.25 mg", first, "pramipex"),
    medication("zero", "0 mg", last), medication("after", "1 mg", "2028-03-01T23:00:00Z"),
  ];
  const original = structuredClone(records);
  const { days, ...summary } = aggregateMedication(records, range, "Pramipex");
  assert.deepEqual(summary, { totalMillionths: BigInt(300000), validDays: 2, excludedCount: 1 });
  assert.deepEqual(days.get(range.start), {
    totalMillionths: BigInt(300000), excludedCount: 1, records: original.slice(1, 4),
  });
  assert.equal(days.has("2028-02-29"), false);
  assert.equal(days.get(range.end)?.totalMillionths, BigInt(0));
  assert.equal(aggregateMedication(records, range, "Madopar").totalMillionths, BigInt(100000000));
  assert.equal(aggregateMedication(records, range, "pramipex").totalMillionths, BigInt(250000));
  assert.deepEqual(records, original);
});

test("absent and unsupported-only dosage days differ from explicit zero", () => {
  const unsupported = medication("unknown", "half tablet", "2028-02-29T00:00:00Z");
  const { days, ...summary } = aggregateMedication([unsupported], range, "Pramipex");
  assert.deepEqual(summary, { totalMillionths: null, validDays: 0, excludedCount: 1 });
  assert.deepEqual(days.get("2028-02-29"), { records: [unsupported], excludedCount: 1, totalMillionths: null });
  const absent = aggregateMedication([], range, "Pramipex");
  assert.equal(absent.totalMillionths, null);
  assert.equal(absent.days.size, 0);
  const zero = aggregateMedication([{ ...unsupported, dosage: "0 mg" }], range, "Pramipex");
  assert.equal(zero.totalMillionths, BigInt(0));
  assert.equal(zero.validDays, 1);
});
