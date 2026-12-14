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
  lessonFirst: 'לפני המבחן החוזר יש שיעור.',
  lessonFirstHint: 'מי שלא עובר מקבל שיעור חיזוק קצר על מה שטעה בו, והמבחן החוזר נפתח לו רק אחרי שקרא אותו. המבחן החוזר הוא פעילות חדשה עם שאלות חדשות על הנושאים שבהם טעה.',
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
    lessonFirst: 'A lesson comes before the retest.',
    lessonFirstHint: 'Whoever does not pass gets a short lesson on what they got wrong, and their retest opens only after they have read it. The retest is a new activity with new questions on the topics they got wrong.',
    saved: 'Saved',
    savedLive: (count: number) => (count === 1 ? 'Saved, and 1 worker in the middle of remedial learning was updated too' : `Saved, and ${count} workers in the middle of remedial learning were updated too`),
    failed: 'Saving failed. Try again.',
  },
};
