import type { Texts } from '../../../context/LanguageContext';

const he = {
  title: 'מה קורה עם מי שלא עובר',
  hint: 'חל על כל המחלקות של החברה. שינוי כאן חל מיד גם על מי שכבר נכשל ומחכה למבחן החוזר.',
  learning: 'למידה מתקנת',
  passMark: 'ציון עובר',
  retestWhen: 'מבחן חוזר אחרי',
  retestUnit: 'ימים, שעות או דקות',
  days: 'ימים',
  hours: 'שעות',
  minutes: 'דקות',
  rightAfterLesson: 'כלומר מיד אחרי השיעור',
  zeroOption: '0 - מיד אחרי השיעור',
  lessonFirst: 'קודם שיעור קצר, אחר כך מבחן חוזר.',
  lessonFirstHint: 'השיעור על מה שטעו בו, והמבחן עם שאלות חדשות.',
  saved: 'נשמר',
  savedLive: (count: number) => (count === 1 ? 'נשמר, ועודכן גם עובד אחד שבאמצע למידה מתקנת' : `נשמר, ועודכנו גם ${count} עובדים שבאמצע למידה מתקנת`),
  failed: 'השמירה נכשלה. נסו שוב.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    title: 'What happens to whoever does not pass',
    hint: 'Applies to every department of the company. A change here also applies at once to whoever already failed and is waiting for the retest.',
    learning: 'Remedial learning',
    passMark: 'Pass mark',
    retestWhen: 'Retest after',
    retestUnit: 'Days, hours or minutes',
    days: 'days',
    hours: 'hours',
    minutes: 'minutes',
    rightAfterLesson: 'that is, right after the lesson',
    zeroOption: '0 - right after the lesson',
    lessonFirst: 'A short lesson first, then the retest.',
    lessonFirstHint: 'The lesson covers what they got wrong, and the test has new questions.',
    saved: 'Saved',
    savedLive: (count: number) => (count === 1 ? 'Saved, and 1 worker in the middle of remedial learning was updated too' : `Saved, and ${count} workers in the middle of remedial learning were updated too`),
    failed: 'Saving failed. Try again.',
  },
};
