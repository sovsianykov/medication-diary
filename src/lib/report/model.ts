import { aggregateMedication, aggregateWellbeing, statisticsPage, type StatisticsRange } from '../domain/statistics';
import type { MedicationRecord, WellbeingRecord } from '../domain/types';

export type ReportLanguage = 'ru' | 'uk' | 'en';
export interface PdfReportSettings {
  range: StatisticsRange;
  language: ReportLanguage;
  mode: 'personal' | 'demo';
  sections: { summary: boolean; wellbeingChart: boolean; dosageCharts: boolean; medicationChronology: boolean; wellbeingAssessments: boolean; personalNotes: boolean };
}
export interface ReportData { medications: MedicationRecord[]; wellbeing: WellbeingRecord[] }
export function buildReportModel(settings: PdfReportSettings, data: ReportData, generatedAt = new Date()) {
  if (!Number.isFinite(generatedAt.getTime())) throw new RangeError('Invalid generation date');
  const { range } = settings;
  const first = statisticsPage(range, 0);
  const pages = Array.from({ length: first.pageCount }, (_, index) => statisticsPage(range, index).dates);
  const wellbeing = aggregateWellbeing(data.wellbeing, range);
  const names = [...new Set(data.medications.map(item => item.medicationName))].sort((a,b) => a.localeCompare(b));
  const medication = names.map(name => ({ name, ...aggregateMedication(data.medications, range, name) })).filter(item => item.days.size > 0);
  const medications = medication.flatMap(item => [...item.days.values()].flatMap(day => day.records)).sort((a,b) => Date.parse(a.takenAt) - Date.parse(b.takenAt));
  const assessments = [...wellbeing.days.entries()].sort(([a],[b]) => a.localeCompare(b)).flatMap(([date, day]) => [...day.records].sort((a,b) => a.recordedAt === null ? (b.recordedAt === null ? 0 : -1) : b.recordedAt === null ? 1 : Date.parse(a.recordedAt) - Date.parse(b.recordedAt)).map(record => ({ date, record: settings.sections.personalNotes ? record : { ...record, note: null } })));
  return { settings, generatedAt, pages, wellbeing, medication, medications, assessments };
}
