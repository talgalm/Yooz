import { emailHtml, formatDate, type OutgoingMessage } from '../learning/messages';
import type { LearningLanguage } from '../learning/types';

export function newWeeklyMessage(input: { language: LearningLanguage; workerName: string; organization: string; activityName: string; url: string }): OutgoingMessage {
  const he = input.language === 'he';
  const dir = he ? 'rtl' : 'ltr';
  const subject = he ? `פעילות חדשה מחכה לך: ${input.activityName}` : `A new activity is waiting for you: ${input.activityName}`;
  const lines = he
    ? [`היי ${input.workerName},`, `${input.organization} פרסמה פעילות חדשה: "${input.activityName}".`, 'זה לוקח כמה דקות, ואפשר לעשות את זה מהטלפון.']
    : [`Hi ${input.workerName},`, `${input.organization} published a new activity: "${input.activityName}".`, 'It takes a few minutes, and you can do it from your phone.'];
  const button = { label: he ? 'לפעילות' : 'Open the activity', url: input.url };
  return {
    subject,
    text: [...lines, `${button.label}: ${button.url}`].join('\n\n'),
    sms: `${subject} ${button.url}`,
    html: emailHtml({ dir, lines, button }),
    dir,
  };
}

const FAILURE_REASONS: Record<LearningLanguage, Record<string, string>> = {
  he: {
    no_material: 'לא היה ממה לבנות: אין קבצים מוכנים בבנק הידע של היחידה.',
    no_valid_stations: 'הסוכן לא הצליח לבנות מספיק תחנות תקינות.',
    interrupted: 'השרת הופעל מחדש באמצע הבנייה.',
  },
  en: {
    no_material: "There was nothing to build from: the unit's knowledge bank has no ready files.",
    no_valid_stations: 'The agent could not build enough valid stations.',
    interrupted: 'The server restarted in the middle of the build.',
  },
};

function failedLines(language: LearningLanguage, place: string, when: Date, reason: string, attempts: number): { subject: string; lines: string[]; label: string } {
  if (language === 'en') {
    return {
      subject: `The weekly activity was not built: ${place}`,
      lines: [
        `The weekly activity of ${place} for ${formatDate(when, 'en')} was not built, and the workers did not get an activity this week.`,
        `Reason: ${FAILURE_REASONS.en[reason] ?? 'The build failed.'}`,
        `We tried ${attempts === 1 ? 'once' : `${attempts} times`}. You can build it again from the schedule.`,
      ],
      label: 'Open the schedule',
    };
  }
  return {
    subject: `הפעילות השבועית לא נבנתה: ${place}`,
    lines: [
      `הפעילות השבועית של ${place} למועד ${formatDate(when, 'he')} לא נבנתה, והעובדים לא קיבלו פעילות השבוע.`,
      `הסיבה: ${FAILURE_REASONS.he[reason] ?? 'הבנייה נכשלה.'}`,
      `ניסינו ${attempts === 1 ? 'פעם אחת' : `${attempts} פעמים`}. אפשר לבנות אותה שוב מהלוז.`,
    ],
    label: 'ללוז',
  };
}

export function weeklyFailedMessage(input: { organization: string; unit: string | null; when: Date; reason: string; attempts: number; url: string; language?: LearningLanguage }): OutgoingMessage {
  const language = input.language ?? 'he';
  const place = input.unit ? `${input.organization}, ${input.unit}` : input.organization;
  const { subject, lines, label } = failedLines(language, place, input.when, input.reason, input.attempts);
  const button = { label, url: input.url };
  const dir = language === 'he' ? 'rtl' : 'ltr';
  return {
    subject,
    text: [...lines, `${button.label}: ${button.url}`].join('\n\n'),
    sms: `${subject} ${button.url}`,
    html: emailHtml({ dir, lines, button }),
    dir,
  };
}

export function failureAlertGroups(ownerEmail: string | undefined, adminEmail: string | undefined, language: LearningLanguage): { to: string[]; language: LearningLanguage }[] {
  const recipients = [
    ...(ownerEmail ? [{ email: ownerEmail, language }] : []),
    ...(adminEmail && adminEmail !== ownerEmail ? [{ email: adminEmail, language: 'he' as const }] : []),
  ];
  const languages = [...new Set(recipients.map((recipient) => recipient.language))];
  return languages.map((each) => ({ to: recipients.filter((recipient) => recipient.language === each).map((recipient) => recipient.email), language: each }));
}
