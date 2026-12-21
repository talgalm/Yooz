import type { Texts } from '../../../context/LanguageContext';

interface Deadline {
  daysToComplete: number;
  reminderHoursBefore: number;
  reportMissed: boolean;
}

const heDays = (days: number) => (days === 1 ? 'יום אחד' : days === 2 ? 'יומיים' : `${days} ימים`);
const heHours = (hours: number) => (hours === 1 ? 'שעה' : hours === 2 ? 'שעתיים' : `${hours} שעות`);
const enDays = (days: number) => (days === 1 ? '1 day' : `${days} days`);
const enHours = (hours: number) => (hours === 1 ? '1 hour' : `${hours} hours`);

const he = {
  cardTitle: 'זמן לביצוע הפעילות השבועית',
  cardHint: 'ברירת המחדל לכל היחידות. לוז של יחידה יכול לקבוע זמן משלו. שינוי כאן חל על פעילויות שיעלו מעכשיו.',
  daysLabel: 'אפשר לעשות אותה במשך',
  daysWord: 'ימים',
  noDeadlineOption: '0 - בלי מועד אחרון',
  reminderLabel: 'תזכורת',
  hoursWord: 'שעות לפני הסגירה',
  noReminderOption: '0 - בלי תזכורת',
  reportMissed: 'דוח לאיש הקשר על מי שלא עשה',
  closesNote: (days: number) => `הפעילות נסגרת ${heDays(days)} אחרי שעלתה, באותה שעה. מי שהתחיל לפני הסגירה יכול לסיים בשעתיים שאחריה. תזכורות לא יוצאות בלילה ובשבת.`,
  noDeadlineNote: 'בלי מועד אחרון הפעילות נשארת פתוחה, בלי תזכורת ובלי דוח.',
  contactNote: (emails: string) => `הדוח יישלח אל ${emails}.`,
  noContact: 'לאתר הזה אין איש קשר, אז הדוח לא יישלח. מוסיפים אנשי קשר בהגדרות של האתר.',
  sitesNote: 'כל אתר מקבל דוח על העובדים שלו, אל אנשי הקשר שהוגדרו בהגדרות של האתר.',
  save: 'שמירה',
  saving: 'שומר...',
  saved: 'נשמר',
  discard: 'ביטול השינויים',
  unsaved: 'השינוי עוד לא נשמר.',
  failed: 'השמירה נכשלה. נסו שוב.',
  planLabel: 'זמן לביצוע:',
  companyDefault: 'כמו בהגדרות החברה',
  customize: 'זמן אחר ללוז הזה',
  useCompany: 'חזרה להגדרות החברה',
  summary: (deadline: Deadline) => deadline.daysToComplete === 0
    ? 'בלי מועד אחרון'
    : [heDays(deadline.daysToComplete), deadline.reminderHoursBefore > 0 ? `תזכורת ${heHours(deadline.reminderHoursBefore)} לפני` : 'בלי תזכורת', deadline.reportMissed ? 'דוח על מי שלא עשה' : ''].filter(Boolean).join(', '),
  dueBy: (when: string) => `פתוחה עד ${when}`,
  closedOn: (when: string) => `נסגרה ${when}`,
  missedCount: (count: number) => (count === 0 ? 'כולם עשו' : count === 1 ? 'עובד אחד לא עשה' : `${count} לא עשו`),
  reminded: (count: number) => `תזכורת נשלחה ל-${count}`,
  reported: 'דוח נשלח לאיש הקשר',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    cardTitle: 'Time to do the weekly activity',
    cardHint: 'The default for every unit. A unit schedule can set its own. A change here applies to activities that go up from now on.',
    daysLabel: 'Workers can do it for',
    daysWord: 'days',
    noDeadlineOption: '0 - no deadline',
    reminderLabel: 'Reminder',
    hoursWord: 'hours before it closes',
    noReminderOption: '0 - no reminder',
    reportMissed: 'Report who did not do it to the contact',
    closesNote: (days: number) => `The activity closes ${enDays(days)} after it went up, at the same hour. Whoever started before it closed can finish within two hours. Reminders are not sent at night or on Shabbat.`,
    noDeadlineNote: 'With no deadline the activity stays open, with no reminder and no report.',
    contactNote: (emails: string) => `The report goes to ${emails}.`,
    noContact: 'This site has no contact, so the report will not be sent. Add contacts in the site settings.',
    sitesNote: 'Each site gets a report on its own workers, sent to the contacts set in the site settings.',
    save: 'Save',
    saving: 'Saving...',
    saved: 'Saved',
    discard: 'Discard changes',
    unsaved: 'This change is not saved yet.',
    failed: 'Saving failed. Try again.',
    planLabel: 'Time to do it:',
    companyDefault: 'as in the company settings',
    customize: 'A different time for this schedule',
    useCompany: 'Back to the company settings',
    summary: (deadline: Deadline) => deadline.daysToComplete === 0
      ? 'No deadline'
      : [enDays(deadline.daysToComplete), deadline.reminderHoursBefore > 0 ? `a reminder ${enHours(deadline.reminderHoursBefore)} before` : 'no reminder', deadline.reportMissed ? 'a report on who did not do it' : ''].filter(Boolean).join(', '),
    dueBy: (when: string) => `Open until ${when}`,
    closedOn: (when: string) => `Closed ${when}`,
    missedCount: (count: number) => (count === 0 ? 'everyone did it' : count === 1 ? '1 worker did not' : `${count} did not`),
    reminded: (count: number) => `Reminder sent to ${count}`,
    reported: 'Report sent to the contact',
  },
};
