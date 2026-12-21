import type { Texts } from '../context/LanguageContext';

const heWorkers = (n: number) => (n === 1 ? 'עובד אחד' : `${n} עובדים`);
const enWorkers = (n: number) => (n === 1 ? '1 worker' : `${n} workers`);

const he = {
  workers: heWorkers,
  range: (from: number, to: number) => `ציון ${from}-${to}`,
  band: (from: number, to: number, n: number) => `${from}-${to}: ${heWorkers(n)}`,
  passMark: (mark: number) => `ציון עובר ${mark}`,
  untested: (n: number) => (n === 1 ? 'עובד אחד עוד לא נבחן ולכן לא מופיע כאן.' : `${n} עובדים עוד לא נבחנו ולכן לא מופיעים כאן.`),
  empty: 'עוד אין כאן עובדים עם ציון.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    workers: enWorkers,
    range: (from: number, to: number) => `Score ${from}-${to}`,
    band: (from: number, to: number, n: number) => `${from}-${to}: ${enWorkers(n)}`,
    passMark: (mark: number) => `Pass mark ${mark}`,
    untested: (n: number) => (n === 1 ? 'One worker was not tested yet, so they are not shown here.' : `${n} workers were not tested yet, so they are not shown here.`),
    empty: 'No worker has a score here yet.',
  },
};
