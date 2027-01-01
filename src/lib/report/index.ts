import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { parseDosageMg } from '../domain/statistics';
import { calculateEffectDurationMinutes, calculateOnsetMinutes } from '../domain/time';
import { formatDosage } from '../ui/statistics';
import { notoSansBase64 } from './fonts/data';
import { reportCopy } from './locale';
import { buildReportModel, type PdfReportSettings, type ReportData } from './model';
export type { PdfReportSettings, ReportData } from './model';

/** Render an in-memory local PDF. The caller owns repository reads and download lifecycle. */
export async function generatePdfReport(settings: PdfReportSettings, data: ReportData, generatedAt = new Date()): Promise<Blob> {
  const model = buildReportModel(settings, data, generatedAt);
  const c = reportCopy[settings.language];
  const doc = new jsPDF({ unit:'mm', format:'a4', compress:true, putOnlyUsedFonts:true });
  doc.addFileToVFS('NotoSans-Regular.ttf', notoSansBase64);
  doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
  doc.setFont('NotoSans');
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  let y = 16;
  const margin = 14;
  const bottom = height - 19;
  const newPage = () => { doc.addPage(); doc.setFont('NotoSans'); y = 16; };
  const ensure = (space: number) => { if (y + space > bottom) newPage(); };
  const line = (text: string, size = 10) => {
    doc.setFontSize(size);
    const lines: string[] = doc.splitTextToSize(text, width - 2*margin);
    for (const part of lines) { ensure(6); doc.text(part, margin, y); y += size > 12 ? 7 : 5; }
  };
  const heading = (text: string) => { ensure(13); y += 3; doc.setTextColor(33, 54, 80); line(text, 13); doc.setTextColor(35); };
  const num = (value: number | null) => value === null ? c.unknown : new Intl.NumberFormat(settings.language, { maximumFractionDigits:2 }).format(value);
  const when = (value: string | null) => value === null ? c.unknown : new Intl.DateTimeFormat(settings.language, { timeZone:settings.range.timeZone, dateStyle:'short', timeStyle:'medium' }).format(new Date(value));
  const table = (head: string[], rows: string[][]) => {
    ensure(20);
    autoTable(doc, { startY:y, margin:{ left:margin, right:margin, top:16, bottom:20 }, head:[head], body:rows.length ? rows : [[c.noData]], styles:{ font:'NotoSans', fontStyle:'normal', fontSize:8, cellPadding:2, overflow:'linebreak', textColor:[35,35,35] }, headStyles:{ font:'NotoSans', fontStyle:'normal', fillColor:[58,79,106], textColor:[255,255,255] }, alternateRowStyles:{ fillColor:[245,247,249] }, rowPageBreak:'auto' });
    y = (doc as jsPDF & { lastAutoTable: { finalY:number } }).lastAutoTable.finalY + 5;
  };
  line(c.title, 17);
  if (settings.mode === 'demo') { doc.setTextColor(150,45,20); line(c.synthetic, 12); doc.setTextColor(35); }
  line(`${c.period}: ${settings.range.start} – ${settings.range.end}`);
  line(`${c.timezone}: ${settings.range.timeZone}`);
  line(`${c.generated}: ${when(generatedAt.toISOString())}`);
  if (settings.sections.summary) {
    heading(c.summary);
    line(`${c.timed}: ${model.wellbeing.count}; ${c.average}: ${num(model.wellbeing.average)}; ${c.minimum}: ${num(model.wellbeing.min)}; ${c.maximum}: ${num(model.wellbeing.max)}`);
    line(`${c.legacy}: ${model.wellbeing.legacyCount}`);
    for (const item of model.medication) line(`${item.name}: ${c.total}: ${item.totalMillionths === null ? c.unknown : formatDosage(item.totalMillionths, settings.language)+' '+c.mg}; ${c.validDays}: ${item.validDays}; ${c.average}: ${item.totalMillionths === null ? c.unknown : formatDosage(item.totalMillionths, settings.language, item.validDays)+' '+c.mg}; ${c.excluded}: ${item.excludedCount}`);
  }
  // Each panel covers at most 30 calendar days, including days with gaps.
  const chart = (title: string, dates: string[], values: (number | null)[], labels: (string | null)[], fixed: boolean) => {
    ensure(74); heading(title); ensure(60);
    const x = margin+8, top = y+3, w = width-2*margin-12, h = 43;
    doc.setDrawColor(170); doc.line(x, top, x, top+h); doc.line(x, top+h, x+w, top+h);
    doc.setFontSize(7); doc.text(fixed ? '10' : (labels.filter((v): v is string => v !== null).at(-1) ?? ''), margin, top+2);
    if (fixed) doc.text('1', margin+1, top+h);
    const dx = dates.length === 1 ? 0 : w / (dates.length-1);
    doc.setDrawColor(48,104,155); doc.setFillColor(48,104,155);
    let previous: {x:number;y:number} | null = null;
    values.forEach((value,i) => {
      if (value === null) { previous = null; return; }
      const px = x + (dates.length === 1 ? w/2 : i*dx); const py = top+h-Math.max(0,Math.min(1,value))*h;
      if (fixed) { if (previous) doc.line(previous.x,previous.y,px,py); doc.circle(px,py,0.7,'F'); previous = {x:px,y:py}; }
      else { doc.rect(px-1,py,2,Math.max(0.3,top+h-py),'F'); }
    });
    doc.setTextColor(50); doc.text(dates[0],x,top+h+5); doc.text(dates[dates.length-1],x+w,top+h+5,{align:'right'}); y = top+h+11;
  };
  if (settings.sections.wellbeingChart) for (const dates of model.pages) {
    const scores = dates.map(date => model.wellbeing.days.get(date)?.average ?? null);
    chart(c.wellbeingChart, dates, scores.map(v => v === null ? null : (v-1)/9), [], true);
  }
  if (settings.sections.dosageCharts) for (const item of model.medication) {
    for (const dates of model.pages) {
      const doses = dates.map(date => item.days.get(date)?.totalMillionths ?? null);
      const max = doses.reduce<bigint>((a,b) => b !== null && b>a ? b : a, BigInt(0));
      const normalized = doses.map(v => v === null ? null : max === BigInt(0) ? 0 : Number(v*BigInt(1_000_000)/max)/1_000_000);
      chart(`${c.dosageCharts}: ${item.name} (${c.mg})`, dates, normalized, [doses.some(v => v !== null) ? formatDosage(max,settings.language) : c.unknown], false);
    }
    line(`${c.excluded}: ${item.excludedCount}`);
    const excluded = [...item.days.values()].flatMap(day => day.records).filter(record => parseDosageMg(record.dosage) === null);
    if (excluded.length) table([c.taken,c.dosage], excluded.map(record => [when(record.takenAt),record.dosage]));
  }
  if (settings.sections.medicationChronology) {
    heading(c.chronology);
    table([c.medication,c.dosage,c.taken,c.start,c.end,c.onset,c.duration], model.medications.map(r => [r.medicationName,r.dosage,when(r.takenAt),when(r.effectStartedAt),when(r.effectEndedAt),num(calculateOnsetMinutes(r)),num(calculateEffectDurationMinutes(r))]));
  }
  if (settings.sections.wellbeingAssessments) {
    heading(c.assessments);
    table([c.date,c.score,...(settings.sections.personalNotes ? [c.notes] : [])], model.assessments.map(({date,record}) => [record.recordedAt ? when(record.recordedAt) : `${date} — ${c.unknown}`, num(record.score), ...(settings.sections.personalNotes ? [record.note ?? ''] : [])]));
  }
  const count = doc.getNumberOfPages();
  for (let page=1; page<=count; page++) {
    doc.setPage(page); doc.setFont('NotoSans'); doc.setFontSize(7); doc.setTextColor(90);
    if (settings.mode === 'demo') doc.text(c.synthetic,margin,height-13);
    doc.text(c.confidential,margin,height-9); doc.text(`${c.page} ${page} / ${count}`,width-margin,height-9,{align:'right'});
  }
  return doc.output('blob');
}
