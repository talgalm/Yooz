import { emailHtml, type OutgoingMessage } from '../learning/messages';
import type { LearningLanguage } from '../learning/types';

export function newWeeklyMessage(input: { language: LearningLanguage; workerName: string; organization: string; activityName: string; url: string }): OutgoingMessage {
  const he = input.language === 'he';
  const dir = he ? 'rtl' : 'ltr';
  const subject = he ? `פעילות חדשה מחכה לך: ${input.activityName}` : `A new activity is waiting for you: ${input.activityName}`;
  const lines = he
    ? [`היי ${input.workerName},`, `${input.organization} פרסמה את הפעילות של השבוע: "${input.activityName}".`, 'זה לוקח כמה דקות, ואפשר לעשות את זה מהטלפון.']
    : [`Hi ${input.workerName},`, `${input.organization} published this week's activity: "${input.activityName}".`, 'It takes a few minutes, and you can do it from your phone.'];
  const button = { label: he ? 'לפעילות' : 'Open the activity', url: input.url };
  return {
    subject,
    text: [...lines, `${button.label}: ${button.url}`].join('\n\n'),
    sms: `${subject} ${button.url}`,
    html: emailHtml({ dir, lines, button }),
    dir,
  };
}
