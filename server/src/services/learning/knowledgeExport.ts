import ExcelJS from 'exceljs';
import type { CompanyKnowledge } from './knowledgeStore';

const HEADER_FILL = 'FF6C5CE7';

function header(sheet: ExcelJS.Worksheet, titles: string[]): void {
  const row = sheet.addRow(titles);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } }; });
}

function israelDate(value: Date | string | null | undefined): string {
  if (!value) return '';
  return new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value));
}

export const ATTENTION_LABELS: Record<string, string> = {
  failed_again: 'לא עבר בסבב האחרון',
  no_response: 'אין מענה בזמן',
  error: 'תקלה בתהליך',
  awaiting_approval: 'ממתין לאישור תוכן',
  weak: 'חלש בנושא',
  forgetting: 'שוכח נושא',
  stale: 'לא נבדק מזמן',
};

export function periodLabel(days: number): string {
  return days > 0 ? `${days} הימים האחרונים` : 'כל הזמן';
}

export async function knowledgeWorkbook(organizationName: string, days: number, data: CompanyKnowledge): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const topics = workbook.addWorksheet('נושאים', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 4 }] });
  topics.addRow([`ידע העובדים - ${organizationName}`]).font = { bold: true, size: 14 };
  topics.addRow([`תקופה: ${periodLabel(days)}`, `עובדים: ${data.totals.workers}`, `נבחנו: ${data.totals.tested}`, `דורשים טיפול: ${data.totals.needsAttention}`, `השתתפות: ${data.totals.readiness === null ? '-' : `${data.totals.readiness}%`}`]);
  topics.addRow([]);
  header(topics, ['נושא', 'נבחנו', 'חזקים', 'תקינים', 'חלשים', 'נשכח', 'לא נבדק מזמן', 'ממוצע', 'העובדים החלשים']);
  for (const t of data.topics) {
    topics.addRow([t.topic, t.workers, t.strong, t.ok, t.weak, t.forgetting, t.stale, Math.round(t.average), t.weakWorkers.join(', ')]);
  }
  topics.columns.forEach((column, i) => { column.width = [30, 10, 10, 10, 10, 10, 14, 10, 50][i] ?? 14; });

  const workers = workbook.addWorksheet('עובדים', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
  header(workers, ['עובד', 'מייל', 'השתתפות', 'ממוצע', 'נושאים חזקים', 'חלש ב-', 'נשכח', 'לא נבדק מזמן', 'נבדק לאחרונה', 'מה דורש טיפול']);
  for (const w of data.workers) {
    workers.addRow([
      w.name,
      w.email ?? '',
      w.readiness.percent === null ? '' : `${w.readiness.percent}% (${w.readiness.done}/${w.readiness.assigned})`,
      w.summary.level === null ? '' : Math.round(w.summary.level),
      w.summary.strong,
      w.summary.weak.join(', '),
      w.forgetting.map((f) => `${f.topic} (${Math.round(f.best)}% ל-${Math.round(f.latest)}%)`).join(', '),
      w.stale.map((s) => `${s.topic} (${s.days} יום)`).join(', '),
      israelDate(w.summary.lastSeen),
      w.attention.map((reason) => ATTENTION_LABELS[reason] ?? reason).join(', '),
    ]);
  }
  workers.columns.forEach((column, i) => { column.width = [22, 28, 14, 10, 12, 36, 36, 30, 14, 36][i] ?? 14; });

  const tests = workbook.addWorksheet('מבחנים', { views: [{ rightToLeft: true }] });
  header(tests, ['מבחן', 'קוד', 'נבחנו', 'נכשלו בפעם הראשונה', 'עברו אחרי למידה', 'לומדים עכשיו', 'דורשים טיפול', 'מבחני רענון']);
  for (const t of data.tests) {
    tests.addRow([t.name, t.code, t.counters.tested, t.counters.failedFirst, t.counters.passedAfter, t.counters.inProgress, t.counters.needsAttention, t.counters.refreshes]);
  }
  tests.columns.forEach((column, i) => { column.width = [34, 10, 10, 18, 16, 14, 14, 14][i] ?? 14; });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
