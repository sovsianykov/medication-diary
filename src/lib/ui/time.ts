import type { Language } from "./preferences";
import type { IsoTimestamp, LocalDate } from "../domain";

const pad = (value: number, width = 2) => String(value).padStart(width, "0");

function partsAt(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, calendar: "gregory", numberingSystem: "latn", year: "numeric",
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    second: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

function offsetAt(epoch: number, timeZone: string): number {
  const p = partsAt(new Date(epoch), timeZone);
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - epoch) / 60_000;
}

function offsetText(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? "-" : "+";
  const absolute = Math.abs(offsetMinutes);
  return `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}

export function activeTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function localDateNow(timeZone: string): LocalDate {
  const p = partsAt(new Date(), timeZone);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
}

export function shiftLocalDate(date: LocalDate, days: number): LocalDate {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${pad(shifted.getUTCFullYear(), 4)}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

export function timestampNowWithOffset(): IsoTimestamp {
  const now = new Date();
  const wall = `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${pad(now.getMilliseconds(), 3)}`;
  return `${wall}${offsetText(-now.getTimezoneOffset())}`;
}

export function editableWallTime(iso: IsoTimestamp, timeZone: string): string {
  const p = partsAt(new Date(iso), timeZone);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
}

export function offsetChoices(wall: string, timeZone: string): IsoTimestamp[] {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(wall);
  if (!match) return [];
  const [, y, m, d, h, min, s = "00"] = match;
  const year = Number(y), month = Number(m), day = Number(d), hour = Number(h), minute = Number(min), second = Number(s);
  const naive = Date.UTC(year, month - 1, day, hour, minute, second);
  if (new Date(naive).toISOString().slice(0, 19) !== `${y}-${m}-${d}T${h}:${min}:${s}`) return [];
  const offsets = new Set<number>();
  for (let hours = -36; hours <= 36; hours += 6) offsets.add(offsetAt(naive + hours * 3_600_000, timeZone));
  return [...offsets].map((offset) => {
    const epoch = naive - offset * 60_000;
    const p = partsAt(new Date(epoch), timeZone);
    if (p.year !== year || p.month !== month || p.day !== day || p.hour !== hour || p.minute !== minute || p.second !== second) return null;
    return `${y}-${m}-${d}T${h}:${min}:${s}.000${offsetText(offset)}`;
  }).filter((value): value is string => value !== null).sort((a, b) => Date.parse(a) - Date.parse(b));
}

export function formatTimestamp(iso: IsoTimestamp, timeZone: string, language: Language = "ru"): string {
  return new Intl.DateTimeFormat(language, {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(new Date(iso));
}

export function formatMinutes(minutes: number, language: Language = "ru"): string {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const number = new Intl.NumberFormat(language);
  const hour = language === "en" ? "hr" : language === "uk" ? "год" : "ч";
  const minute = language === "en" ? "min" : language === "uk" ? "хв" : "мин";
  return hours ? `${number.format(hours)} ${hour} ${number.format(rest)} ${minute}` : `${number.format(rest)} ${minute}`;
}

export function formatLocalDate(date: LocalDate, language: Language): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(language, { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.UTC(year, month - 1, day)));
}
