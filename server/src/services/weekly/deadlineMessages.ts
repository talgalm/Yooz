import { emailHtml, formatDate, type OutgoingMessage } from '../learning/messages';
import type { LearningLanguage } from '../learning/types';
import { MISSED_LISTED, type MissedWorker } from './deadline';

function message(language: LearningLanguage, subject: string, lines: string[], sms: string, button: { label: string; url: string }): OutgoingMessage {
  const dir = language === 'he' ? 'rtl' : 'ltr';
  return {
    subject,
    text: [...lines, `${button.label}: ${button.url}`].join('\n\n'),
    sms,
    html: emailHtml({ dir, lines, button }),
    dir,
  };
}

export function weeklyReminderMessage(input: { language: LearningLanguage; workerName: string; organization: string; activityName: string; dueAt: Date; url: string }): OutgoingMessage {
  const when = formatDate(input.dueAt, input.language);
  if (input.language === 'en') {
    return message(
      'en',
      `Reminder: "${input.activityName}" is open until ${when}`,
      [`Hi ${input.workerName},`, `The activity "${input.activityName}" from ${input.organization} is still waiting for you.`, `You can do it until ${when}. After that it closes.`, 'It takes a few minutes, and you can do it from your phone.'],
      `Reminder from ${input.organization}: "${input.activityName}" is open until ${when}. ${input.url}`,
      { label: 'Open the activity', url: input.url },
    );
  }
  return message(
    'he',
    `תזכורת: "${input.activityName}" פתוחה עד ${when}`,
    [`היי ${input.workerName},`, `הפעילות "${input.activityName}" של ${input.organization} עדיין מחכה לך.`, `אפשר לעשות אותה עד ${when}. אחרי זה היא נסגרת.`, 'זה לוקח כמה דקות, ואפשר לעשות את זה מהטלפון.'],
    `תזכורת מ${input.organization}: הפעילות "${input.activityName}" פתוחה עד ${when}. ${input.url}`,
    { label: 'לפעילות', url: input.url },
  );
}

export interface MissedSummary {
  language: LearningLanguage;
  organization: string;
  unit: string | null;
  activityName: string;
  dueAt: Date;
  done: number;
  total: number;
  missed: MissedWorker[];
  url: string;
}

function listed(missed: MissedWorker[]): string[] {
  return missed.slice(0, MISSED_LISTED).map((worker) => `- ${worker.name}${worker.unit ? ` (${worker.unit})` : ''}`);
}

export function weeklyMissedMessage(input: MissedSummary): OutgoingMessage {
  const place = input.unit ? `${input.organization}, ${input.unit}` : input.organization;
  const when = formatDate(input.dueAt, input.language);
  const count = input.missed.length;
  const more = count - Math.min(count, MISSED_LISTED);
  if (input.language === 'en') {
    const subject = `${count === 1 ? '1 worker' : `${count} workers`} did not do the weekly activity: ${place}`;
    const lines = [
      `The weekly activity "${input.activityName}" of ${place} closed on ${when}.`,
      `${input.done} of ${input.total} workers did it. ${count === 1 ? 'This worker did not:' : 'These workers did not:'}`,
      ...listed(input.missed),
      ...(more > 0 ? [`And ${more} more.`] : []),
    ];
    return message('en', subject, lines, subject, { label: 'Open the activity report', url: input.url });
  }
  const subject = `${count === 1 ? 'עובד אחד לא עשה' : `${count} עובדים לא עשו`} את הפעילות השבועית: ${place}`;
  const lines = [
    `הפעילות השבועית "${input.activityName}" של ${place} נסגרה ב${when}.`,
    `${input.done} מתוך ${input.total} עובדים עשו אותה. ${count === 1 ? 'העובד הזה לא עשה אותה:' : 'העובדים האלה לא עשו אותה:'}`,
    ...listed(input.missed),
    ...(more > 0 ? [`ועוד ${more}.`] : []),
  ];
  return message('he', subject, lines, subject, { label: 'לדוח הפעילות', url: input.url });
}
