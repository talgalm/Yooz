import type { Texts } from '../../../context/LanguageContext';

const he = {
  title: 'מה קורה עם מי שלא עובר',
  hint: 'שינוי כאן מעדכן את כל המחלקות בבת אחת.',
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
  failed: 'השמירה נכשלה. נסו שוב.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    title: 'What happens to whoever does not pass',
    hint: 'A change here updates every department at once.',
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
    failed: 'Saving failed. Try again.',
  },
};
