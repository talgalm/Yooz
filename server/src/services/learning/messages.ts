import { DEFAULT_LANG, languageOf } from '../../utils/languages';
import { textsFor, type LessonOpening, type TestSms } from '../messageTexts';
import { firstInOneUnit } from '../sms/smsUnits';
import type { LearningLanguage } from './types';

export interface OutgoingMessage {
  subject: string;
  text: string;
  sms: string;
  html: string;
  dir: 'rtl' | 'ltr';
}

interface Paragraphs {
  dir: 'rtl' | 'ltr';
  lines: string[];
  button?: { label: string; url: string };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function emailHtml({ dir, lines, button }: Paragraphs): string {
  const align = dir === 'rtl' ? 'right' : 'left';
  const body = lines.map((line) => `<p style="margin:0 0 14px;line-height:1.6">${escapeHtml(line)}</p>`).join('');
  const action = button
    ? `<p style="margin:22px 0 6px"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#6c5ce7;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">${escapeHtml(button.label)}</a></p>`
    : '';
  return `<div dir="${dir}" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#241f38;text-align:${align};max-width:560px">${body}${action}</div>`;
}

export function formatDate(date: Date, language: LearningLanguage): string {
  return new Intl.DateTimeFormat(textsFor(language).dateLocale, {
    timeZone: 'Asia/Jerusalem',
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function hoursPhrase(hours: number, language: LearningLanguage): string {
  const t = textsFor(language);
  const minutes = Math.round(hours * 60);
  return minutes % 60 !== 0 ? t.inMinutes(minutes) : t.inHours(hours);
}

function daysPhrase(days: number, language: LearningLanguage): string {
  const t = textsFor(language);
  return days <= 0 ? t.rightAfterReading : t.inDays(days);
}

export function outgoingMessage(language: LearningLanguage, subject: string, lines: string[], sms: string, button?: { label: string; url: string }): OutgoingMessage {
  const dir = languageOf(language).dir;
  return {
    subject,
    text: (button ? [...lines, `${button.label}: ${button.url}`] : lines).join('\n\n'),
    sms,
    html: emailHtml({ dir, lines, button }),
    dir,
  };
}

export function lessonMessage(input: { language: LearningLanguage; name: string; testName: string; topics: string[]; daysUntilRetest: number; hoursUntilRetest?: number; link: string; round?: number; afterRefresh?: boolean }): OutgoingMessage {
  const { language, name, testName, link } = input;
  const t = textsFor(language);
  const when = input.hoursUntilRetest ? hoursPhrase(input.hoursUntilRetest, language) : daysPhrase(input.daysUntilRetest, language);
  const again = (input.round ?? 1) > 1;
  const opening: LessonOpening = input.afterRefresh ? 'refresh' : again ? 'again' : 'first';
  return outgoingMessage(language, t.lesson.subject(testName, again), [
    t.hello(name),
    t.lesson.opening(opening, t.list(input.topics)),
    t.lesson.quizComing(when),
  ], t.lesson.sms(name, testName, link), { label: t.lesson.button, url: link });
}

export function formatShortDate(date: Date, language: LearningLanguage): string {
  return new Intl.DateTimeFormat(textsFor(language).dateLocale, { timeZone: 'Asia/Jerusalem', weekday: 'short', day: 'numeric', month: 'numeric' }).format(date);
}

function testSms(sms: TestSms, reminder: boolean, dueAt: Date, link: string, language: LearningLanguage): string {
  return firstInOneUnit([sms.dated(reminder, formatShortDate(dueAt, language), link), sms.plain(reminder, link)]);
}

export function refreshMessage(input: { language: LearningLanguage; name: string; testName: string; topics: string[]; questionCount: number; dueAt: Date; link: string; reminder: boolean }): OutgoingMessage {
  const { language, name, testName, link, reminder } = input;
  const t = textsFor(language);
  const due = formatDate(input.dueAt, language);
  const topics = t.list(input.topics);
  return outgoingMessage(language, t.refresh.subject(testName, reminder), [
    t.hello(name),
    reminder ? t.refresh.notYet(topics) : t.refresh.intro(testName, input.questionCount, topics),
    t.takeUntil(due),
  ], testSms(t.refresh.sms, reminder, input.dueAt, link, language), { label: t.refresh.button, url: link });
}

export function retestMessage(input: { language: LearningLanguage; name: string; topics: string[]; dueAt: Date; link: string; reminder: boolean; lessonRead?: boolean }): OutgoingMessage {
  const { language, name, link, reminder } = input;
  const t = textsFor(language);
  const due = formatDate(input.dueAt, language);
  return outgoingMessage(language, t.retest.subject(reminder), [
    t.hello(name),
    t.retest.opening(t.list(input.topics), reminder),
    ...(input.lessonRead === false ? [t.retest.lessonFirst] : []),
    t.takeUntil(due),
  ], testSms(t.retest.sms, reminder, input.dueAt, link, language), { label: t.retest.button, url: link });
}

export interface RetestInstructions {
  title: string;
  missionTitle: string;
  missionItems: string[];
  guidelinesTitle: string;
  guidelineItems: string[];
  buttonText: string;
}

export function retestInstructions(input: { language: LearningLanguage; questionCount: number; topics: string[]; secondsPerQuestion?: number; passMark: number; refresh?: boolean }): RetestInstructions {
  const { questionCount, topics, secondsPerQuestion, passMark } = input;
  const t = textsFor(input.language);
  return {
    title: input.refresh ? t.names.refresh : t.names.retest,
    missionTitle: t.instructions.missionTitle,
    missionItems: [t.instructions.questions(questionCount, topics.length ? t.list(topics) : null), t.instructions.onlyOnce],
    guidelinesTitle: t.instructions.guidelinesTitle,
    guidelineItems: [secondsPerQuestion ? t.instructions.secondsEach(secondsPerQuestion) : '', t.instructions.passMark(passMark)].filter(Boolean),
    buttonText: t.instructions.button,
  };
}

export function passwordResetMessage(input: { language: LearningLanguage; link: string }): OutgoingMessage {
  const { language, link } = input;
  const t = textsFor(language);
  return outgoingMessage(language, t.passwordReset.subject, [t.helloAll, ...t.passwordReset.lines], t.passwordReset.sms(link), { label: t.passwordReset.button, url: link });
}

export function personalLinkMessage(input: { language: LearningLanguage; name: string; link: string }): OutgoingMessage {
  const { language, name, link } = input;
  const t = textsFor(language);
  return outgoingMessage(language, t.personalLink.subject, [t.hello(name), t.personalLink.why, t.ignoreIfNotAsked], t.personalLink.sms(name, link), { label: t.personalLink.button, url: link });
}

export interface ContactReport {
  employeeName: string;
  employeeContact: string;
  testName: string;
  firstScore: number;
  retestScore?: number;
  passMark: number;
  lessonOpened: boolean;
  retestDone: boolean;
  dueAt?: Date;
  weakTopics: string[];
  reportLink: string;
  rounds?: number;
  refresh?: boolean;
  language?: LearningLanguage;
}

export function contactMessage(report: ContactReport): OutgoingMessage {
  const language = report.language ?? DEFAULT_LANG;
  const t = textsFor(language).contactReport;
  const retest = report.retestDone && report.retestScore !== undefined ? Math.round(report.retestScore) : null;
  const rounds = report.rounds ?? 1;
  const lines = [
    t.intro(report.employeeName, report.employeeContact),
    t.test(report.testName, Boolean(report.refresh)),
    t.scores(Math.round(report.firstScore), retest, report.passMark),
    t.done(report.lessonOpened, report.retestDone, report.dueAt ? formatDate(report.dueAt, language) : null),
    rounds > 1 ? t.rounds(rounds) : '',
    report.weakTopics.length > 0 ? t.weakTopics(textsFor(language).list(report.weakTopics)) : '',
  ].filter(Boolean);
  return outgoingMessage(language, t.subject(report.employeeName), lines, '', { label: t.button, url: report.reportLink });
}

export const ERROR_REASONS: Record<string, string> = {
  no_contact: 'לעובד אין מייל או טלפון',
  no_answers: 'לא נשמרו תשובות שאפשר לבדוק',
  no_material: 'אין מספיק חומר לכתיבת התוכן',
  ai_failed: 'ה-AI לא החזיר תוכן תקין, גם אחרי כמה ניסיונות חוזרים במשך כמה שעות',
  no_organization: 'הפעילות לא משויכת לארגון',
  send_failed: 'השליחה לעובד נכשלה כמה פעמים',
  cost_cap: 'ההוצאה על AI בלמידה המתקנת של החברה הגיעה לתקרה של 30 יום, והתהליכים מושהים עד שלוחצים "לנסות שוב" בדוח הלמידה',
};

export function adminErrorMessage(input: { employeeName: string; testName: string; reason: string; reportLink: string }): OutgoingMessage {
  const reason = ERROR_REASONS[input.reason] ?? input.reason;
  return outgoingMessage(DEFAULT_LANG, `תקלה בלמידה מתקנת - ${input.testName}`, [
    `התהליך של ${input.employeeName} במבחן "${input.testName}" נעצר.`,
    `הסיבה: ${reason}.`,
  ], '', { label: 'לדוח הלמידה המתקנת', url: input.reportLink });
}
