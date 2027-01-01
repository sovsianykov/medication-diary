import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReportModel, type PdfReportSettings } from './model';
import { generatePdfReport } from './index';
import { reportCopy } from './locale';
import type { MedicationRecord, WellbeingRecord } from '../domain/types';

const settings: PdfReportSettings = { range:{start:'2028-02-28',end:'2028-03-01',timeZone:'Europe/Warsaw'}, language:'uk', mode:'demo', sections:{ summary:true, wellbeingChart:true, dosageCharts:true, medicationChronology:true, wellbeingAssessments:true, personalNotes:false } };
const medication = (id:string,name:string,dosage:string,takenAt='2028-02-28T12:00:00Z'): MedicationRecord => ({id,medicationName:name,dosage,takenAt,effectStartedAt:null,effectEndedAt:null});
const assessment = (id:string,recordedAt:string|null,legacyDate:string|null): WellbeingRecord => ({id,recordedAt,legacyDate,score:7,note:'synthetic private note',createdAt:'2028-02-28T12:00:00Z',updatedAt:'2028-02-28T12:00:00Z'});
const data = { medications:[medication('a','A','0.125001 mg'),medication('b','A','unsupported'),medication('c','B','0 mg'),medication('d','B','9 mg','2028-03-02T12:00:00Z')], wellbeing:[assessment('1','2028-02-29T12:00:00Z',null),assessment('2',null,'2028-02-28')] };

test('model uses inclusive calendar range, exact separate decimals, missing and legacy data', () => {
  const model = buildReportModel(settings,data,new Date('2028-03-02T00:00:00Z'));
  assert.deepEqual(model.pages[0],['2028-02-28','2028-02-29','2028-03-01']);
  assert.equal(model.medication[0].totalMillionths,BigInt(125001));
  assert.equal(model.medication[0].excludedCount,1);
  assert.equal(model.medication[1].totalMillionths,BigInt(0));
  assert.equal(model.medications.length,3);
  assert.equal(model.wellbeing.average,7);
  assert.equal(model.wellbeing.legacyCount,1);
  assert.equal(model.assessments.length,2);
  assert.ok(model.assessments.every(item => item.record.note === null));
  assert.equal(buildReportModel({...settings, sections:{...settings.sections, personalNotes:true}},data).assessments[0].record.note,'synthetic private note');
  assert.throws(() => buildReportModel({...settings,range:{...settings.range,start:'2028-03-02'}},data),RangeError);
});

test('all languages and modes generate PDF blobs and retain synthetic marker copy', async () => {
  for (const language of ['ru','uk','en'] as const) {
    assert.ok(reportCopy[language].synthetic && reportCopy[language].unknown && reportCopy[language].confidential);
    const blob = await generatePdfReport({...settings,language},data,new Date('2028-03-02T00:00:00Z'));
    assert.equal(blob.type,'application/pdf');
    assert.equal(Buffer.from(await blob.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
  }
  const personal = await generatePdfReport({...settings,mode:'personal',sections:{...settings.sections,personalNotes:true}},data);
  assert.ok(personal.size > 1000);
});


test('assessment chronology orders instants even when offsets differ', () => {
  const early = assessment('early','2028-02-29T11:30:00+02:00',null);
  const late = assessment('late','2028-02-29T10:00:00Z',null);
  const model = buildReportModel(settings,{medications:[],wellbeing:[late,early]});
  assert.deepEqual(model.assessments.map(item => item.record.id),['early','late']);
});
