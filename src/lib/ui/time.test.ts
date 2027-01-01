import assert from "node:assert/strict";
import test from "node:test";
import { editableWallTime, offsetChoices, shiftLocalDate } from "./time";

test("calendar navigation advances local dates across daylight saving", () => {
  assert.equal(shiftLocalDate("2026-03-29", 1), "2026-03-30");
  assert.equal(shiftLocalDate("2026-01-01", -1), "2025-12-31");
});

test("manual wall times reject gaps and offer both offsets for repeated hours", () => {
  assert.deepEqual(offsetChoices("2026-03-29T02:30:00", "Europe/Warsaw"), []);
  assert.deepEqual(offsetChoices("2026-10-25T02:30:00", "Europe/Warsaw"), [
    "2026-10-25T02:30:00.000+02:00", "2026-10-25T02:30:00.000+01:00",
  ]);
  assert.equal(editableWallTime("2026-10-25T02:30:00.000+01:00", "Europe/Warsaw"), "2026-10-25T02:30:00");
});
