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
  return new Intl.DateTimeFormat(language === 'he' ? 'he-IL' : 'en-GB', {
    timeZone: 'Asia/Jerusalem',
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function daysPhrase(days: number, language: LearningLanguage): string {
  if (language === 'en') return days === 1 ? 'tomorrow' : `in ${days} days`;
  if (days === 1) return 'מחר';
  if (days === 2) return 'בעוד יומיים';
  return `בעוד ${days} ימים`;
}

function topicList(topics: string[]): string {
  return topics.join(', ');
}

function build(language: LearningLanguage, subject: string, lines: string[], sms: string, button: { label: string; url: string }): OutgoingMessage {
  const dir = language === 'he' ? 'rtl' : 'ltr';
  return {
    subject,
    text: [...lines, `${button.label}: ${button.url}`].join('\n\n'),
    sms,
    html: emailHtml({ dir, lines, button }),
    dir,
  };
}

export function lessonMessage(input: { language: LearningLanguage; name: string; testName: string; topics: string[]; daysUntilRetest: number; link: string }): OutgoingMessage {
  const { language, name, testName, topics, link } = input;
  const when = daysPhrase(input.daysUntilRetest, language);
  if (language === 'en') {
    return build(language, `A short read after "${testName}"`, [
      `Hi ${name},`,
      `Following your last game, we prepared a short piece to help you strengthen these topics: ${topicList(topics)}.`,
      `A short quiz will be sent to you ${when}.`,
    ], `Hi ${name}, we prepared a short read for you after "${testName}": ${link}`, { label: 'Read it', url: link });
  }
  return build(language, `קטע לימוד קצר בעקבות "${testName}"`, [
    `שלום ${name},`,
    `בעקבות המשחק האחרון הכנו לך קטע קצר שיעזור לחזק את הידע בנושאים: ${topicList(topics)}.`,
    `${when} יישלח אליך מבחן קצר.`,
  ], `שלום ${name}, הכנו לך קטע לימוד קצר בעקבות "${testName}": ${link}`, { label: 'לקטע הלמידה', url: link });
}

export function retestMessage(input: { language: LearningLanguage; name: string; topics: string[]; dueAt: Date; link: string; reminder: boolean }): OutgoingMessage {
  const { language, name, topics, link } = input;
  const due = formatDate(input.dueAt, language);
  if (language === 'en') {
    const subject = input.reminder ? 'Reminder: your short quiz is waiting' : 'A short quiz is waiting for you';
    const opening = input.reminder ? `You have not taken the short quiz on ${topicList(topics)} yet.` : `The short quiz on ${topicList(topics)} is waiting for you.`;
    return build(language, subject, [`Hi ${name},`, opening, `You can take it until ${due}.`], `Hi ${name}, ${input.reminder ? 'a reminder: ' : ''}your short quiz is waiting until ${due}: ${link}`, { label: 'Start the quiz', url: link });
  }
  const subject = input.reminder ? 'תזכורת: המבחן הקצר מחכה לך' : 'מבחן קצר מחכה לך';
  const opening = input.reminder ? `עוד לא ביצעת את המבחן הקצר על ${topicList(topics)}.` : `המבחן הקצר על ${topicList(topics)} מחכה לך.`;
  return build(language, subject, [`שלום ${name},`, opening, `אפשר לבצע אותו עד ${due}.`], `שלום ${name}, ${input.reminder ? 'תזכורת: ' : ''}המבחן הקצר מחכה לך עד ${due}: ${link}`, { label: 'למבחן', url: link });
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
}

export function contactMessage(report: ContactReport): OutgoingMessage {
  const scores = report.retestDone && report.retestScore !== undefined
    ? `מבחן ראשון ${report.firstScore}%, מבחן חוזר ${report.retestScore}%, סף מעבר ${report.passMark}%`
    : `מבחן ראשון ${report.firstScore}%, המבחן החוזר לא בוצע, סף מעבר ${report.passMark}%`;
  const done = report.retestDone
    ? `נשלח קטע לימוד אישי (${report.lessonOpened ? 'נפתח' : 'לא נפתח'}), ונערך מבחן חוזר.`
    : `נשלח קטע לימוד אישי (${report.lessonOpened ? 'נפתח' : 'לא נפתח'}), ונשלח מבחן חוזר שלא בוצע${report.dueAt ? ` עד ${formatDate(report.dueAt, 'he')}` : ''}.`;
  const lines = [
    `העובד ${report.employeeName} (${report.employeeContact}) לא השלים בהצלחה את הלמידה המתקנת.`,
    `מבחן: ${report.testName}`,
    `ציונים: ${scores}`,
    `מה נעשה: ${done}`,
    report.weakTopics.length > 0 ? `נושאים שעדיין חלשים: ${report.weakTopics.join(', ')}` : '',
  ].filter(Boolean);
  return build('he', 'עובד שלא השלים בהצלחה למידה מתקנת', lines, '', { label: 'לדוח הלמידה המתקנת', url: report.reportLink });
}

export const ERROR_REASONS: Record<string, string> = {
  no_contact: 'לעובד אין מייל או טלפון',
  no_answers: 'לא נשמרו תשובות שאפשר לבדוק',
  no_material: 'אין מספיק חומר לכתיבת התוכן',
  ai_failed: 'ה-AI לא החזיר תוכן תקין גם אחרי שני ניסיונות נוספים',
  no_organization: 'הפעילות לא משויכת לארגון',
  send_failed: 'השליחה לעובד נכשלה כמה פעמים',
};

export function adminErrorMessage(input: { employeeName: string; testName: string; reason: string; reportLink: string }): OutgoingMessage {
  const reason = ERROR_REASONS[input.reason] ?? input.reason;
  return build('he', `תקלה בלמידה מתקנת - ${input.testName}`, [
    `התהליך של ${input.employeeName} במבחן "${input.testName}" נעצר.`,
    `הסיבה: ${reason}.`,
  ], '', { label: 'לדוח הלמידה המתקנת', url: input.reportLink });
}
