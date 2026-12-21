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

function hoursPhrase(hours: number, language: LearningLanguage): string {
  const minutes = Math.round(hours * 60);
  if (minutes % 60 !== 0) return language === 'en' ? `in ${minutes} minutes` : `בעוד ${minutes} דקות`;
  if (language === 'en') return hours === 1 ? 'in an hour' : `in ${hours} hours`;
  if (hours === 1) return 'בעוד שעה';
  if (hours === 2) return 'בעוד שעתיים';
  return `בעוד ${hours} שעות`;
}

function daysPhrase(days: number, language: LearningLanguage): string {
  if (days <= 0) return language === 'en' ? 'right after you read it' : 'מיד אחרי הקריאה';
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

export function lessonMessage(input: { language: LearningLanguage; name: string; testName: string; topics: string[]; daysUntilRetest: number; hoursUntilRetest?: number; link: string; round?: number; afterRefresh?: boolean }): OutgoingMessage {
  const { language, name, testName, topics, link } = input;
  const when = input.hoursUntilRetest ? hoursPhrase(input.hoursUntilRetest, language) : daysPhrase(input.daysUntilRetest, language);
  const again = (input.round ?? 1) > 1;
  if (language === 'en') {
    const opening = input.afterRefresh
      ? `The refresh quiz showed that a few topics need another look: ${topicList(topics)}. We prepared a short piece on them.`
      : again
        ? `Another chance: we prepared a new explanation, from a different angle, on ${topicList(topics)}.`
        : `Following your last game, we prepared a short piece to help you strengthen these topics: ${topicList(topics)}.`;
    return build(language, again ? `A new explanation after "${testName}"` : `A short read after "${testName}"`, [
      `Hi ${name},`,
      opening,
      `A short quiz will be sent to you ${when}.`,
    ], `Hi ${name}, we prepared a short read for you after "${testName}": ${link}`, { label: 'Read it', url: link });
  }
  const opening = input.afterRefresh
    ? `מבחן הרענון הראה שכדאי לחזור על כמה נושאים: ${topicList(topics)}. הכנו לך עליהם קטע קצר.`
    : again
      ? `עוד הזדמנות: הכנו לך הסבר חדש, מזווית אחרת, על ${topicList(topics)}.`
      : `בעקבות המשחק האחרון הכנו לך קטע קצר שיעזור לחזק את הידע בנושאים: ${topicList(topics)}.`;
  return build(language, again ? `הסבר חדש בעקבות "${testName}"` : `קטע לימוד קצר בעקבות "${testName}"`, [
    `שלום ${name},`,
    opening,
    `${when} יישלח אליך מבחן קצר.`,
  ], `שלום ${name}, הכנו לך קטע לימוד קצר בעקבות "${testName}": ${link}`, { label: 'לקטע הלמידה', url: link });
}

export function refreshMessage(input: { language: LearningLanguage; name: string; testName: string; topics: string[]; questionCount: number; dueAt: Date; link: string; reminder: boolean }): OutgoingMessage {
  const { language, name, testName, topics, link } = input;
  const due = formatDate(input.dueAt, language);
  if (language === 'en') {
    const subject = input.reminder ? 'Reminder: your refresh quiz is waiting' : `Time for a short refresh: ${testName}`;
    return build(language, subject, [
      `Hi ${name},`,
      input.reminder ? `You have not taken the refresh quiz on ${topicList(topics)} yet.` : `Some time has passed since you passed "${testName}". A short quiz of ${input.questionCount} questions checks that ${topicList(topics)} are still fresh.`,
      `You can take it until ${due}.`,
    ], `Hi ${name}, ${input.reminder ? 'a reminder: ' : ''}a short refresh quiz is waiting until ${due}: ${link}`, { label: 'Start the quiz', url: link });
  }
  const subject = input.reminder ? 'תזכורת: מבחן הרענון מחכה לך' : `הגיע הזמן לרענון קצר: ${testName}`;
  return build(language, subject, [
    `שלום ${name},`,
    input.reminder ? `עוד לא ביצעת את מבחן הרענון על ${topicList(topics)}.` : `עבר זמן מאז שעברת את "${testName}". מבחן קצר של ${input.questionCount} שאלות בודק שהנושאים ${topicList(topics)} עדיין טריים.`,
    `אפשר לבצע אותו עד ${due}.`,
  ], `שלום ${name}, ${input.reminder ? 'תזכורת: ' : ''}מבחן רענון קצר מחכה לך עד ${due}: ${link}`, { label: 'למבחן', url: link });
}

export function retestMessage(input: { language: LearningLanguage; name: string; topics: string[]; dueAt: Date; link: string; reminder: boolean; lessonRead?: boolean }): OutgoingMessage {
  const { language, name, topics, link } = input;
  const due = formatDate(input.dueAt, language);
  if (language === 'en') {
    const subject = input.reminder ? 'Reminder: your short quiz is waiting' : 'A short quiz is waiting for you';
    const opening = input.reminder ? `You have not taken the short quiz on ${topicList(topics)} yet.` : `The short quiz on ${topicList(topics)} is waiting for you.`;
    return build(language, subject, [`Hi ${name},`, opening, ...(input.lessonRead === false ? ['The quiz opens once you have read the short lesson, which is waiting in your area.'] : []), `You can take it until ${due}.`], `Hi ${name}, ${input.reminder ? 'a reminder: ' : ''}your short quiz is waiting until ${due}: ${link}`, { label: 'Start the quiz', url: link });
  }
  const subject = input.reminder ? 'תזכורת: המבחן הקצר מחכה לך' : 'מבחן קצר מחכה לך';
  const opening = input.reminder ? `עוד לא ביצעת את המבחן הקצר על ${topicList(topics)}.` : `המבחן הקצר על ${topicList(topics)} מחכה לך.`;
  return build(language, subject, [`שלום ${name},`, opening, ...(input.lessonRead === false ? ['המבחן נפתח אחרי שקוראים את השיעור הקצר שמחכה באזור האישי.'] : []), `אפשר לבצע אותו עד ${due}.`], `שלום ${name}, ${input.reminder ? 'תזכורת: ' : ''}המבחן הקצר מחכה לך עד ${due}: ${link}`, { label: 'למבחן', url: link });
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
  const { language, questionCount, topics, secondsPerQuestion, passMark } = input;
  if (language === 'en') {
    return {
      title: input.refresh ? 'Refresh quiz' : 'Retest',
      missionTitle: 'The quiz',
      missionItems: [topics.length ? `${questionCount} questions on ${topicList(topics)}` : `${questionCount} questions`, 'You can take the quiz only once'],
      guidelinesTitle: 'Before you start',
      guidelineItems: [secondsPerQuestion ? `You have ${secondsPerQuestion} seconds for each question` : '', `You need at least ${passMark}% to pass`].filter(Boolean),
      buttonText: 'Start the quiz',
    };
  }
  return {
    title: input.refresh ? 'מבחן רענון' : 'מבחן חוזר',
    missionTitle: 'המבחן',
    missionItems: [topics.length ? `${questionCount} שאלות על ${topicList(topics)}` : `${questionCount} שאלות`, 'אפשר לבצע את המבחן פעם אחת בלבד'],
    guidelinesTitle: 'לפני שמתחילים',
    guidelineItems: [secondsPerQuestion ? `לכל שאלה יש ${secondsPerQuestion} שניות` : '', `כדי לעבור צריך לפחות ${passMark}%`].filter(Boolean),
    buttonText: 'להתחלת המבחן',
  };
}

export function passwordResetMessage(input: { language: LearningLanguage; link: string }): OutgoingMessage {
  const { language, link } = input;
  if (language === 'en') {
    return build(language, 'Reset the password of your personal area', [
      'Hi,',
      'We got a request to reset the password of your personal area. The link below lets you choose a new one and is valid for an hour.',
      'If you did not ask for it, you can ignore this message. Your password stays as it is.',
    ], `Reset your personal area password: ${link}`, { label: 'Choose a new password', url: link });
  }
  return build(language, 'איפוס הסיסמה לאזור האישי', [
    'שלום,',
    'קיבלנו בקשה לאפס את הסיסמה לאזור האישי שלך. בקישור למטה בוחרים סיסמה חדשה. הוא תקף לשעה.',
    'אם לא ביקשת, אפשר להתעלם מההודעה. הסיסמה נשארת כמו שהיא.',
  ], `איפוס הסיסמה לאזור האישי: ${link}`, { label: 'לבחירת סיסמה חדשה', url: link });
}

export function personalLinkMessage(input: { language: LearningLanguage; name: string; link: string }): OutgoingMessage {
  const { language, name, link } = input;
  if (language === 'en') {
    return build(language, 'The link to your personal area', [
      `Hi ${name},`,
      'You asked for the link to your personal area again. Your lessons, the quiz waiting for you and your results are there.',
      'If you did not ask for it, you can ignore this message.',
    ], `Hi ${name}, the link to your personal area: ${link}`, { label: 'To my area', url: link });
  }
  return build(language, 'הקישור לאזור האישי שלך', [
    `שלום ${name},`,
    'ביקשת לקבל שוב את הקישור לאזור האישי שלך. שם מחכים קטעי הלימוד, המבחן שמחכה לך והתוצאות.',
    'אם לא ביקשת, אפשר להתעלם מההודעה.',
  ], `שלום ${name}, הקישור לאזור האישי שלך: ${link}`, { label: 'לאזור האישי', url: link });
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

function englishContactMessage(report: ContactReport): OutgoingMessage {
  const first = Math.round(report.firstScore);
  const scores = report.retestDone && report.retestScore !== undefined
    ? `first test ${first}%, retest ${Math.round(report.retestScore)}%, pass mark ${report.passMark}%`
    : `first test ${first}%, the retest was not taken, pass mark ${report.passMark}%`;
  const lesson = report.lessonOpened ? 'opened' : 'not opened';
  const done = report.retestDone
    ? `A personal lesson was sent (${lesson}), and a retest was taken.`
    : `A personal lesson was sent (${lesson}), and a retest was sent but not taken${report.dueAt ? ` by ${formatDate(report.dueAt, 'en')}` : ''}.`;
  const rounds = report.rounds ?? 1;
  const lines = [
    `The remedial learning of ${report.employeeName} (${report.employeeContact}) did not end successfully.`,
    `Test: ${report.testName}${report.refresh ? ' (started from a refresh quiz)' : ''}`,
    `Scores: ${scores}`,
    `What was done: ${done}`,
    rounds > 1 ? `Rounds: ${rounds}. You can start another round from the report.` : '',
    report.weakTopics.length > 0 ? `Topics that are still weak: ${report.weakTopics.join(', ')}` : '',
  ].filter(Boolean);
  return build('en', `Remedial learning did not end successfully - ${report.employeeName}`, lines, '', { label: 'Open the remedial learning report', url: report.reportLink });
}

export function contactMessage(report: ContactReport): OutgoingMessage {
  if (report.language === 'en') return englishContactMessage(report);
  const first = Math.round(report.firstScore);
  const scores = report.retestDone && report.retestScore !== undefined
    ? `מבחן ראשון ${first}%, מבחן חוזר ${Math.round(report.retestScore)}%, סף מעבר ${report.passMark}%`
    : `מבחן ראשון ${first}%, המבחן החוזר לא בוצע, סף מעבר ${report.passMark}%`;
  const done = report.retestDone
    ? `נשלח קטע לימוד אישי (${report.lessonOpened ? 'נפתח' : 'לא נפתח'}), ונערך מבחן חוזר.`
    : `נשלח קטע לימוד אישי (${report.lessonOpened ? 'נפתח' : 'לא נפתח'}), ונשלח מבחן חוזר שלא בוצע${report.dueAt ? ` עד ${formatDate(report.dueAt, 'he')}` : ''}.`;
  const rounds = report.rounds ?? 1;
  const lines = [
    `הלמידה המתקנת של ${report.employeeName} (${report.employeeContact}) לא הסתיימה בהצלחה.`,
    `מבחן: ${report.testName}${report.refresh ? ' (התחיל ממבחן רענון)' : ''}`,
    `ציונים: ${scores}`,
    `מה נעשה: ${done}`,
    rounds > 1 ? `מספר סבבים: ${rounds}. אפשר להפעיל סבב נוסף מהדוח.` : '',
    report.weakTopics.length > 0 ? `נושאים שעדיין חלשים: ${report.weakTopics.join(', ')}` : '',
  ].filter(Boolean);
  return build('he', `למידה מתקנת שלא הסתיימה בהצלחה - ${report.employeeName}`, lines, '',{ label: 'לדוח הלמידה המתקנת', url: report.reportLink });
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
  return build('he', `תקלה בלמידה מתקנת - ${input.testName}`, [
    `התהליך של ${input.employeeName} במבחן "${input.testName}" נעצר.`,
    `הסיבה: ${reason}.`,
  ], '', { label: 'לדוח הלמידה המתקנת', url: input.reportLink });
}
