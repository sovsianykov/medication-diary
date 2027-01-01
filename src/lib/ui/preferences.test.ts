import assert from "node:assert/strict";
import test from "node:test";
import { dictionaries } from "./copy";
import { DATA_MODE_KEY, parseDataMode, parseLanguage, parseTheme } from "./preferences";

test("theme preferences preserve saved values and default to dark purple", () => {
  assert.equal(parseTheme(null), "dark-purple");
  assert.equal(parseTheme("light"), "light");
  assert.equal(parseTheme("dark-purple"), "dark-purple");
  assert.equal(parseTheme("dark"), "dark-purple");
});
test("language preferences preserve saved values and default to English", () => {
  assert.equal(parseLanguage(null), "en");
  assert.equal(parseLanguage("ru"), "ru");
  assert.equal(parseLanguage("en"), "en");
  assert.equal(parseLanguage("uk"), "uk");
  assert.equal(parseLanguage("de"), "en");
});
test("translation dictionaries contain all keys with nonempty strings", () => {
  const keys = Object.keys(dictionaries.ru).sort();
  for (const dictionary of Object.values(dictionaries)) {
    assert.deepEqual(Object.keys(dictionary).sort(), keys);
    for (const value of Object.values(dictionary)) assert.ok(value.trim());
  }
});

test("Statistics navigation, charts, explanations and exceptions are localized", () => {
  const keys = [
    "statistics", "backToHistory", "statsPeriod", "stats7", "stats14", "stats30",
    "statsCustom", "statsFrom", "statsTo", "statsInvalid", "statsPrevious", "statsNext",
    "statsAverage", "statsMin", "statsMax", "statsScoreRule", "statsLegacy", "statsDosage",
    "statsTotal", "statsDaily", "statsDoseRule", "statsExcluded", "statsUnsupported",
    "statsNoDose", "statsMissing", "statsTable", "statsSelectDay", "statsScoreLegend",
    "statsMg", "statsPage", "statsValidDays", "statsDoseLegend",
  ] as const;
  for (const language of ["ru", "en", "uk"] as const) {
    const copy = dictionaries[language];
    for (const key of keys) assert.ok(copy[key].trim(), `${language}.${key}`);
    if (language !== "en") {
      for (const key of ["statistics", "backToHistory", "statsScoreRule", "statsDoseRule", "statsExcluded"] as const) {
        assert.notEqual(copy[key], dictionaries.en[key]);
      }
    }
  }
});

test("mode preference defaults to personal and accepts only demo", () => {
  assert.equal(DATA_MODE_KEY, "medication-diary-mode");
  assert.equal(parseDataMode(null), "personal");
  assert.equal(parseDataMode("personal"), "personal");
  assert.equal(parseDataMode("demo"), "demo");
  assert.equal(parseDataMode("DEMO"), "personal");
});
