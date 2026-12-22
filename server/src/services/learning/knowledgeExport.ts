import ExcelJS from 'exceljs';
import type { EmailLanguage } from '../../models/Organization';
import type { CompanyKnowledge } from './knowledgeStore';

const HEADER_FILL = 'FF6C5CE7';

const TEXTS = {
  he: {
    locale: 'he-IL',
    topicsSheet: 'נושאים',
    workersSheet: 'עובדים',
    testsSheet: 'מבחנים',
    title: (organization: string) => `ידע העובדים - ${organization}`,
    period: (label: string) => `תקופה: ${label}`,
    workers: (count: number) => `עובדים: ${count}`,
    tested: (count: number) => `נבחנו: ${count}`,
    needsAttention: (count: number) => `דורשים טיפול: ${count}`,
    readiness: (value: string) => `השתתפות: ${value}`,
    allTime: 'כל הזמן',
    lastDays: (days: number) => `${days} הימים האחרונים`,
    topicHeaders: ['נושא', 'נבחנו', 'חזקים', 'תקינים', 'חלשים', 'נשכח', 'לא נבדק מזמן', 'ממוצע', 'העובדים החלשים'],
    workerHeaders: ['עובד', 'מייל', 'השתתפות', 'ממוצע', 'נושאים חזקים', 'חלש ב-', 'נשכח', 'לא נבדק מזמן', 'נבדק לאחרונה', 'מה דורש טיפול'],
    testHeaders: ['מבחן', 'קוד', 'נבחנו', 'נכשלו בפעם הראשונה', 'עברו אחרי למידה', 'לומדים עכשיו', 'דורשים טיפול', 'מבחני רענון'],
    forgot: (topic: string, best: number, latest: number) => `${topic} (${best}% ל-${latest}%)`,
    staleFor: (topic: string, days: number) => `${topic} (${days} יום)`,
  },
  en: {
    locale: 'en-GB',
    topicsSheet: 'Topics',
    workersSheet: 'Workers',
    testsSheet: 'Tests',
    title: (organization: string) => `Worker knowledge - ${organization}`,
    period: (label: string) => `Period: ${label}`,
    workers: (count: number) => `Workers: ${count}`,
    tested: (count: number) => `Tested: ${count}`,
    needsAttention: (count: number) => `Need attention: ${count}`,
    readiness: (value: string) => `Participation: ${value}`,
    allTime: 'All time',
    lastDays: (days: number) => `The last ${days} days`,
    topicHeaders: ['Topic', 'Tested', 'Strong', 'OK', 'Weak', 'Forgotten', 'Not tested lately', 'Average', 'Weak workers'],
    workerHeaders: ['Worker', 'Email', 'Participation', 'Average', 'Strong topics', 'Weak in', 'Forgotten', 'Not tested lately', 'Last tested', 'Needs attention'],
    testHeaders: ['Test', 'Code', 'Tested', 'Failed the first time', 'Passed after learning', 'Learning now', 'Need attention', 'Refresh quizzes'],
    forgot: (topic: string, best: number, latest: number) => `${topic} (${best}% to ${latest}%)`,
    staleFor: (topic: string, days: number) => `${topic} (${days === 1 ? '1 day' : `${days} days`})`,
  },
} satisfies Record<EmailLanguage, unknown>;

export const ATTENTION_LABELS: Record<EmailLanguage, Record<string, string>> = {
  he: {
    failed_again: 'לא עבר בסבב האחרון',
    no_response: 'אין מענה בזמן',
    error: 'תקלה בתהליך',
    awaiting_approval: 'ממתין לאישור תוכן',
    weak: 'חלש בנושא',
    forgetting: 'שוכח נושא',
    stale: 'לא נבדק מזמן',
  },
  en: {
    failed_again: 'Did not pass the last round',
    no_response: 'No answer in time',
    error: 'Process error',
    awaiting_approval: 'Content awaiting approval',
    weak: 'Weak in a topic',
    forgetting: 'Forgetting a topic',
    stale: 'Not tested lately',
  },
};

function header(sheet: ExcelJS.Worksheet, titles: string[]): void {
  const row = sheet.addRow(titles);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } }; });
}

function israelDate(value: Date | string | null | undefined, locale: string): string {
  if (!value) return '';
  return new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value));
}

export function periodLabel(days: number, language: EmailLanguage = 'he'): string {
  const t = TEXTS[language];
  return days > 0 ? t.lastDays(days) : t.allTime;
}

export async function knowledgeWorkbook(organizationName: string, days: number, data: CompanyKnowledge, language: EmailLanguage): Promise<Buffer> {
  const t = TEXTS[language];
  const rightToLeft = language === 'he';
  const workbook = new ExcelJS.Workbook();
  const topics = workbook.addWorksheet(t.topicsSheet, { views: [{ rightToLeft, state: 'frozen', ySplit: 4 }] });
  topics.addRow([t.title(organizationName)]).font = { bold: true, size: 14 };
  topics.addRow([t.period(periodLabel(days, language)), t.workers(data.totals.workers), t.tested(data.totals.tested), t.needsAttention(data.totals.needsAttention), t.readiness(data.totals.readiness === null ? '-' : `${data.totals.readiness}%`)]);
  topics.addRow([]);
  header(topics, t.topicHeaders);
  for (const topic of data.topics) {
    topics.addRow([topic.topic, topic.workers, topic.strong, topic.ok, topic.weak, topic.forgetting, topic.stale, Math.round(topic.average), topic.weakWorkers.join(', ')]);
  }
  topics.columns.forEach((column, i) => { column.width = [30, 10, 10, 10, 10, 10, 14, 10, 50][i] ?? 14; });

  const workers = workbook.addWorksheet(t.workersSheet, { views: [{ rightToLeft, state: 'frozen', ySplit: 1 }] });
  header(workers, t.workerHeaders);
  for (const w of data.workers) {
    workers.addRow([
      w.name,
      w.email ?? '',
      w.readiness.percent === null ? '' : `${w.readiness.percent}% (${w.readiness.done}/${w.readiness.assigned})`,
      w.summary.level === null ? '' : Math.round(w.summary.level),
      w.summary.strong,
      w.summary.weak.join(', '),
      w.forgetting.map((f) => t.forgot(f.topic, Math.round(f.best), Math.round(f.latest))).join(', '),
      w.stale.map((s) => t.staleFor(s.topic, s.days)).join(', '),
      israelDate(w.summary.lastSeen, t.locale),
      w.attention.map((reason) => ATTENTION_LABELS[language][reason] ?? reason).join(', '),
    ]);
  }
  workers.columns.forEach((column, i) => { column.width = [22, 28, 14, 10, 12, 36, 36, 30, 14, 36][i] ?? 14; });

  const tests = workbook.addWorksheet(t.testsSheet, { views: [{ rightToLeft }] });
  header(tests, t.testHeaders);
  for (const test of data.tests) {
    tests.addRow([test.name, test.code, test.counters.tested, test.counters.failedFirst, test.counters.passedAfter, test.counters.inProgress, test.counters.needsAttention, test.counters.refreshes]);
  }
  tests.columns.forEach((column, i) => { column.width = [34, 10, 10, 18, 16, 14, 14, 14][i] ?? 14; });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
