import type { Texts } from '../../context/LanguageContext';

function heWhy(total: number, missed: number): string {
  if (total === 1) return 'במבחן הייתה כאן שאלה אחת, והיא התפספסה.';
  if (missed >= total) return `במבחן היו כאן ${total} שאלות, וכולן התפספסו.`;
  if (missed === 1) return `במבחן היו כאן ${total} שאלות, ואחת מהן התפספסה.`;
  return `במבחן היו כאן ${total} שאלות, ו-${missed} מהן התפספסו.`;
}

function enWhy(total: number, missed: number): string {
  if (total === 1) return 'The test had one question here, and it was missed.';
  if (missed >= total) return `The test had ${total} questions here, and all of them were missed.`;
  return `The test had ${total} questions here, and ${missed} of them ${missed === 1 ? 'was' : 'were'} missed.`;
}

const he = {
  back: 'חזרה לאזור האישי',
  what: (minutes: number) => `שיעור קצר · ${minutes === 1 ? 'דקה' : `${minutes} דקות`}`,
  whatRound: (minutes: number, round: number) => `הסבר חדש, סבב ${round} · ${minutes === 1 ? 'דקה' : `${minutes} דקות`}`,
  video: 'סרטון',
  why: heWhy,
  fromProcedure: 'זה מה שהנוהל של החברה אומר.',
  more: 'בהרחבה',
  sourceLabel: 'מתוך:',
  done: 'קראתי, אפשר להמשיך',
  saving: 'שומר...',
  scrollToEnd: 'כדי להמשיך, גוללים עד סוף השיעור',
  opensNow: 'המבחן החוזר נפתח מיד אחרי זה',
  markFailed: 'לא הצלחנו לשמור. נסו שוב.',
  opensOn: (day: string) => `המבחן החוזר נפתח ב${day}`,
  openUntil: (day: string, time: string) => `המבחן החוזר פתוח עד ${day} בשעה ${time}`,
  notFound: 'השיעור לא נמצא. אולי הקישור לא שלם.',
  loadFailed: 'משהו השתבש. נסו לרענן את העמוד.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    back: 'Back to your area',
    what: (minutes: number) => `Short lesson · ${minutes} min`,
    whatRound: (minutes: number, round: number) => `New explanation, round ${round} · ${minutes} min`,
    video: 'Video',
    why: enWhy,
    fromProcedure: 'This is what the company procedure says.',
    more: 'In more detail',
    sourceLabel: 'From:',
    done: 'Done reading, continue',
    saving: 'Saving...',
    scrollToEnd: 'Scroll to the end of the lesson to continue',
    opensNow: 'The retest opens right after this',
    markFailed: 'We could not save that. Please try again.',
    opensOn: (day: string) => `The retest opens on ${day}`,
    openUntil: (day: string, time: string) => `The retest is open until ${day} at ${time}`,
    notFound: 'This lesson was not found. The link may be incomplete.',
    loadFailed: 'Something went wrong. Try refreshing the page.',
  },
};
