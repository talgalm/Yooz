import ExcelJS from 'exceljs';
import { Types } from 'mongoose';
import { Employee, LearningProcess, Report, type ILearningProcess } from '../../models';
import { NEEDS_ATTENTION_STATUSES, type LearningStatus } from './types';

export const STATUS_LABELS: Record<LearningStatus, string> = {
  pending: 'בניתוח',
  analyzing: 'בניתוח',
  passed_first: 'עבר במבחן הראשון',
  awaiting_approval: 'ממתין לאישור',
  scheduled: 'מוכן לשליחה',
  lesson_sent: 'קטע הלימוד נשלח',
  retest_sent: 'המבחן החוזר נשלח',
  passed: 'עבר',
  failed_again: 'נכשל שוב',
  no_response: 'לא ענה בזמן',
  error: 'תקלה',
  cancelled: 'בוטל',
};

export function weakTopicsOf(p: Pick<ILearningProcess, 'topics' | 'retest'> & Partial<Pick<ILearningProcess, 'kind' | 'round'>>): string[] {
  const quizOnly = p.kind === 'refresh' && (p.round ?? 1) === 0;
  const source = quizOnly ? p.retest?.topics ?? [] : p.topics ?? [];
  return source.filter((t) => t.weak).map((t) => t.topic);
}

const IN_PROGRESS: LearningStatus[] = ['pending', 'analyzing', 'scheduled', 'lesson_sent', 'retest_sent'];

export interface LearningRow {
  _id: string;
  employee: { name: string; email?: string; phone?: string };
  status: LearningStatus;
  kind: 'remedial' | 'refresh';
  round: number;
  external: boolean;
  createdAt: Date;
  firstScore?: number;
  passMark: number;
  weakTopics: string[];
  lessonSentAt?: Date;
  lessonOpenedAt?: Date;
  retestScheduledAt?: Date;
  retestSentAt?: Date;
  retestDueAt?: Date;
  retestScore?: number;
  contactNotifiedAt?: Date;
  lastError?: string;
  costUsd: number;
}

export interface LearningCounters {
  tested: number;
  failedFirst: number;
  passedAfter: number;
  needsAttention: number;
  inProgress: number;
  refreshes: number;
  refreshPassed: number;
}

type CountedProcess = Pick<ILearningProcess, 'status' | 'firstScore'> & Partial<Pick<ILearningProcess, 'kind' | 'round'>>;

export function countersFor(processes: CountedProcess[], tested: number): LearningCounters {
  const count = (statuses: LearningStatus[]) => processes.filter((p) => statuses.includes(p.status)).length;
  const refresh = (p: CountedProcess) => p.kind === 'refresh';
  const quizOnly = (p: CountedProcess) => refresh(p) && (p.round ?? 1) === 0;
  return {
    tested,
    failedFirst: processes.filter((p) => !refresh(p) && typeof p.firstScore === 'number' && p.status !== 'passed_first').length,
    passedAfter: processes.filter((p) => p.status === 'passed' && !quizOnly(p)).length,
    needsAttention: count(NEEDS_ATTENTION_STATUSES),
    inProgress: count(IN_PROGRESS),
    refreshes: processes.filter(refresh).length,
    refreshPassed: processes.filter((p) => quizOnly(p) && p.status === 'passed').length,
  };
}

export async function learningReport(activityId: string): Promise<{ counters: LearningCounters; rows: LearningRow[] }> {
  const id = new Types.ObjectId(activityId);
  const [processes, tested] = await Promise.all([
    LearningProcess.find({ activityId: id }, { log: 0, lesson: 0, 'retest.questions': 0, 'retest.statements': 0, 'retest.stations': 0, rounds: 0, external: 0 }).sort({ createdAt: -1 }).lean(),
    Report.countDocuments({ activityId: id, completionStatus: 'completed' }),
  ]);
  const [employees, reports] = await Promise.all([
    Employee.find({ _id: { $in: processes.map((p) => p.employeeId).filter((id): id is Types.ObjectId => Boolean(id)) } }, { name: 1, email: 1, phone: 1 }).lean(),
    Report.find({ _id: { $in: processes.map((p) => p.reportId).filter((id): id is Types.ObjectId => Boolean(id)) } }, { participantName: 1, email: 1, phoneNumber: 1 }).lean(),
  ]);
  const employeeById = new Map(employees.map((e) => [String(e._id), e]));
  const reportById = new Map(reports.map((r) => [String(r._id), r]));
  const rows = processes.filter((p) => p.status !== 'passed_first').map((p): LearningRow => {
    const employee = p.employeeId ? employeeById.get(String(p.employeeId)) : undefined;
    const report = reportById.get(String(p.reportId));
    return {
      _id: String(p._id),
      employee: {
        name: employee?.name ?? report?.participantName ?? '',
        ...((employee?.email ?? report?.email) && { email: employee?.email ?? report?.email }),
        ...((employee?.phone ?? report?.phoneNumber) && { phone: employee?.phone ?? report?.phoneNumber }),
      },
      status: p.status,
      kind: p.kind ?? 'remedial',
      round: p.round ?? 1,
      external: Boolean(p.externalId),
      createdAt: p.createdAt,
      ...(p.firstScore !== undefined && { firstScore: p.firstScore }),
      passMark: p.settings?.passMark ?? 0,
      weakTopics: weakTopicsOf(p),
      ...(p.lessonSentAt && { lessonSentAt: p.lessonSentAt }),
      ...(p.lessonOpenedAt && { lessonOpenedAt: p.lessonOpenedAt }),
      ...(p.retest?.scheduledAt && { retestScheduledAt: p.retest.scheduledAt }),
      ...(p.retest?.sentAt && { retestSentAt: p.retest.sentAt }),
      ...(p.retest?.dueAt && { retestDueAt: p.retest.dueAt }),
      ...(p.retest?.score !== undefined && { retestScore: p.retest.score }),
      ...(p.contactNotifiedAt && { contactNotifiedAt: p.contactNotifiedAt }),
      ...(p.lastError && { lastError: p.lastError }),
      costUsd: p.costUsd ?? 0,
    };
  });
  return { counters: countersFor(processes, tested), rows };
}

function israelDate(value?: Date): string {
  if (!value) return '';
  return new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

export async function learningWorkbook(activityName: string, report: { counters: LearningCounters; rows: LearningRow[] }): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('למידה מתקנת', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 4 }] });
  sheet.addRow([`למידה מתקנת - ${activityName}`]).font = { bold: true, size: 14 };
  const c = report.counters;
  sheet.addRow([`נבחנו: ${c.tested}`, `נכשלו במבחן הראשון: ${c.failedFirst}`, `עברו אחרי הלמידה: ${c.passedAfter}`, `דורשים טיפול: ${c.needsAttention}`, ...(c.refreshes > 0 ? [`מבחני רענון: ${c.refreshes}, עברו: ${c.refreshPassed}`] : [])]);
  sheet.addRow([]);
  const header = sheet.addRow(['עובד', 'מייל', 'טלפון', 'סוג', 'סבב', 'ציון ראשון', 'סף מעבר', 'נושאים חלשים', 'קטע לימוד נשלח', 'קטע הלימוד נפתח', 'מבחן חוזר נשלח', 'אפשר לבצע עד', 'ציון במבחן החוזר', 'סטטוס', 'דווח לאיש הקשר', 'תקלה']);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6C5CE7' } }; });
  for (const row of report.rows) {
    sheet.addRow([
      row.employee.name,
      row.employee.email ?? '',
      row.employee.phone ?? '',
      row.kind === 'refresh' ? 'מבחן רענון' : row.external ? 'תוצאה ממערכת חיצונית' : 'למידה מתקנת',
      row.kind === 'refresh' && row.round === 0 ? 'רענון' : row.round,
      row.firstScore ?? '',
      row.passMark,
      row.weakTopics.join(', '),
      israelDate(row.lessonSentAt),
      row.lessonOpenedAt ? 'כן' : 'לא',
      israelDate(row.retestSentAt),
      israelDate(row.retestDueAt),
      row.retestScore ?? '',
      STATUS_LABELS[row.status],
      israelDate(row.contactNotifiedAt),
      row.lastError ?? '',
    ]);
  }
  sheet.columns.forEach((column, i) => { column.width = [22, 28, 16, 18, 8, 12, 10, 36, 18, 14, 18, 18, 14, 18, 18, 24][i] ?? 16; });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
