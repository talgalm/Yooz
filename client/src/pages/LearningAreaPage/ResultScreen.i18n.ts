import type { Texts } from '../../context/LanguageContext';

const he = {
  passed: 'עברת',
  retestSuffix: ', מבחן חוזר',
  refreshSuffix: ', מבחן רענון',
  roundSuffix: (round: number) => `, מבחן חוזר בסבב ${round}`,
  scoreLine: (correct: number, total: number, passMark: number) => `${correct} מתוך ${total} · הסף ${passMark}%`,
  improved: 'מה השתפר',
  byTopic: 'לפי נושאים',
  change: (beforeCorrect: number, beforeTotal: number, afterCorrect: number, afterTotal: number) => `${beforeCorrect} מתוך ${beforeTotal} ← ${afterCorrect} מתוך ${afterTotal}`,
  single: (correct: number, total: number) => `${correct} מתוך ${total}`,
  saved: 'נשמר באזור האישי',
  savedLine: (date: string) => `עבר · ${date}`,
  back: 'חזרה לאזור האישי',
  notFound: 'התוצאה לא נמצאה.',
  loadFailed: 'משהו השתבש. נסו לרענן את העמוד.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    passed: 'You passed',
    retestSuffix: ', retest',
    refreshSuffix: ', refresh quiz',
    roundSuffix: (round: number) => `, retest in round ${round}`,
    scoreLine: (correct: number, total: number, passMark: number) => `${correct} of ${total} · pass mark ${passMark}%`,
    improved: 'What improved',
    byTopic: 'By topic',
    change: (beforeCorrect: number, beforeTotal: number, afterCorrect: number, afterTotal: number) => `${beforeCorrect} of ${beforeTotal} → ${afterCorrect} of ${afterTotal}`,
    single: (correct: number, total: number) => `${correct} of ${total}`,
    saved: 'Saved to your area',
    savedLine: (date: string) => `passed · ${date}`,
    back: 'Back to your area',
    notFound: 'This result was not found.',
    loadFailed: 'Something went wrong. Try refreshing the page.',
  },
};
