import assert from "node:assert/strict";
import test from "node:test";
import { dictionaries } from "./copy";
import { parseLanguage, parseTheme } from "./preferences";

test("theme preferences validate and default to light", () => {
  assert.equal(parseTheme(null), "light");
  assert.equal(parseTheme("light"), "light");
  assert.equal(parseTheme("dark-purple"), "dark-purple");
  assert.equal(parseTheme("dark"), "light");
});
test("language preferences validate and default to Russian", () => {
  assert.equal(parseLanguage(null), "ru");
  assert.equal(parseLanguage("ru"), "ru");
  assert.equal(parseLanguage("en"), "en");
  assert.equal(parseLanguage("uk"), "uk");
  assert.equal(parseLanguage("de"), "ru");
});
test("translation dictionaries contain all keys with nonempty strings", () => {
  const keys = Object.keys(dictionaries.ru).sort();
  for (const dictionary of Object.values(dictionaries)) {
    assert.deepEqual(Object.keys(dictionary).sort(), keys);
    for (const value of Object.values(dictionary)) assert.ok(value.trim());
  }
});
