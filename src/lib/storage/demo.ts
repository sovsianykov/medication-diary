import type { MedicationRecord, WellbeingRecord } from "../domain";
import { createDatabase } from "./database";

const DEMO_DATABASE = "medication-diary-demo";
const MARKER = "initialized";

export interface DemoSummary {
  medicationCount: number;
  wellbeingCount: number;
  startDate: string | null;
  endDate: string | null;
}

/** Synthetic fixtures only. Times follow the device's local calendar, including DST. */
export function generateDemoFixtures(now = new Date(), seed = 0x51a7): { medications: MedicationRecord[]; wellbeing: WellbeingRecord[] } {
  const end = now.getTime();
  if (!Number.isFinite(end)) throw new RangeError("Invalid fixture date");
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 0x100000000; };
  const medications: MedicationRecord[] = [];
  const wellbeing: WellbeingRecord[] = [];
  for (let day = 29; day >= 0; day--) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day).getTime();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day + 1).getTime();
    const last = Math.min(end, next - 1);
    const at = (index: number, count: number) => Math.min(last, start + Math.floor((last - start) * (index + 0.3 + random() * 0.4) / count));
    if (day !== 8 && day !== 19) {
      const count = 4 + Math.floor(random() * 3);
      for (let i = 0; i < count; i++) {
        const taken = at(i, count);
        const startEffect = taken + (15 + Math.floor(random() * 20)) * 60_000;
        const endEffect = startEffect + (60 + Math.floor(random() * 100)) * 60_000;
        const incomplete = (day + i) % 7 === 0;
        medications.push({
          id: `demo-med-${day}-${i}`, medicationName: i % 3 === 2 ? "Pramipex" : "Madopar",
          dosage: i % 3 === 2 ? "0.25 mg" : (i % 2 ? "200 mg" : "100 mg"),
          takenAt: new Date(taken).toISOString(),
          effectStartedAt: startEffect <= end && !((day + i) % 13 === 0) ? new Date(startEffect).toISOString() : null,
          effectEndedAt: !incomplete && startEffect <= end && endEffect <= end && (day + i) % 13 !== 0 ? new Date(endEffect).toISOString() : null,
        });
      }
    }
    if (day !== 4 && day !== 14 && day !== 24) {
      const count = 6 + Math.floor(random() * 3);
      for (let i = 0; i < count; i++) {
        const timestamp = new Date(at(i, count)).toISOString();
        wellbeing.push({ id: `demo-wellbeing-${day}-${i}`, recordedAt: timestamp, legacyDate: null,
          score: 1 + Math.floor(random() * 10), note: (day + i) % 4 === 0 ? "Synthetic example note" : null,
          createdAt: timestamp, updatedAt: timestamp });
      }
    }
  }
  return { medications, wellbeing };
}

function openDemo() {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") throw new Error("IndexedDB is unavailable outside the browser");
  return createDatabase(DEMO_DATABASE, true);
}

function localDate(timestamp: string): string {
  const date = new Date(timestamp);
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export async function getDemoSummary(): Promise<DemoSummary> {
  const db = openDemo();
  try {
    return await db.transaction("r", db.medications, db.wellbeing, async () => {
      const [medications, wellbeing] = await Promise.all([db.medications.toArray(), db.wellbeing.toArray()]);
      const dates = [...medications.map((r) => localDate(r.takenAt)), ...wellbeing.map((r) => r.recordedAt ? localDate(r.recordedAt) : r.legacyDate!).filter(Boolean)].sort();
      return { medicationCount: medications.length, wellbeingCount: wellbeing.length, startDate: dates[0] ?? null, endDate: dates.at(-1) ?? null };
    });
  } finally { db.close(); }
}

async function writeDemo(action: "initialize" | "generate" | "clear"): Promise<DemoSummary> {
  const db = openDemo();
  const fixtures = action === "clear" ? null : generateDemoFixtures();
  try {
    await db.transaction("rw", db.medications, db.wellbeing, db.demoMetadata, async () => {
      if (action === "initialize") {
        if (await db.demoMetadata.get(MARKER)) return;
        if (await db.medications.count() || await db.wellbeing.count()) { await db.demoMetadata.put({ key: MARKER }); return; }
      } else {
        await db.medications.clear();
        await db.wellbeing.clear();
      }
      if (fixtures) {
        await db.medications.bulkAdd(fixtures.medications.map((r) => ({ ...r, takenAtEpochMs: Date.parse(r.takenAt) })));
        await db.wellbeing.bulkAdd(fixtures.wellbeing.map((r) => ({ ...r, recordedAtEpochMs: Date.parse(r.recordedAt!) })));
      }
      await db.demoMetadata.put({ key: MARKER });
    });
  } finally { db.close(); }
  return getDemoSummary();
}

export const initializeDemoData = () => writeDemo("initialize");
export const generateDemoData = () => writeDemo("generate");
export const clearDemoData = () => writeDemo("clear");
