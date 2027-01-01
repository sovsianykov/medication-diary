import assert from "node:assert/strict";
import test from "node:test";
import { formatDosage } from "./statistics";

test("milligram labels preserve decimal precision and use the selected language", () => {
  const quarter = BigInt(250000);
  assert.equal(formatDosage(quarter, "en"), "0.25");
  assert.equal(formatDosage(quarter, "ru"), "0,25");
  assert.equal(formatDosage(quarter, "uk"), "0,25");
  assert.equal(formatDosage(BigInt("999999999999999000001"), "en"), "999,999,999,999,999.000001");
});

test("daily means round once and distinguish tiny positive doses from recorded zero", () => {
  assert.equal(formatDosage(BigInt(0), "uk", 3), "0");
  assert.equal(formatDosage(BigInt(2000000), "en", 3), "0.666667");
  assert.equal(formatDosage(BigInt(1000000), "ru", 3), "0,333333");
  assert.match(formatDosage(BigInt(1), "uk", 30), /^<\s*0,000001$/);
});
