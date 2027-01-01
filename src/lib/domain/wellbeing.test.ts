import assert from "node:assert/strict";
import test from "node:test";
import { isWellbeingDate, validateWellbeingInput, validateWellbeingRecord } from "./index";

const record = { id: "synthetic", recordedAt: "2028-02-29T04:05:00+01:00", legacyDate: null,
  score: 6, note: null, createdAt: "2028-02-29T03:05:00.000Z", updatedAt: "2028-02-29T03:05:00.000Z" };

test("wellbeing accepts real legacy dates and integer scores", () => {
  for (const date of ["2028-02-29", "2000-02-29"]) assert.equal(isWellbeingDate(date), true);
  for (const date of ["2027-02-29", "1900-02-29", "2028-04-31", "0000-01-01", "2028-2-29", null]) assert.equal(isWellbeingDate(date), false);
  for (let score = 1; score <= 10; score++) assert.deepEqual(validateWellbeingInput({ score, note: null }), []);
  for (const score of [0, 11, 1.5, NaN, "5", null]) assert.deepEqual(validateWellbeingInput({ score, note: null }), ["score"]);
  assert.deepEqual(validateWellbeingInput({ score: 5, note: 123 }), ["note"]);
  assert.deepEqual(validateWellbeingInput(null), ["score", "note"]);
});

test("wellbeing timestamps require a valid explicit offset and legacy dates exclude exact time", () => {
  assert.equal(validateWellbeingRecord(record), true);
  assert.equal(validateWellbeingRecord({ ...record, recordedAt: null, legacyDate: "2028-02-29" }), true);
  for (const recordedAt of ["2028-02-29T04:05:00", "2028-02-30T04:05:00Z", "2028-02-29T04:05:00+14:30", "bad"]) {
    assert.equal(validateWellbeingRecord({ ...record, recordedAt }), false);
  }
  assert.equal(validateWellbeingRecord({ ...record, recordedAt: null }), false);
  assert.equal(validateWellbeingRecord({ ...record, legacyDate: "2028-02-29" }), false);
});
