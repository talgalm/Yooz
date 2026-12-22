import type { MessageTexts } from './types';

export const he: MessageTexts = {
  dateLocale: 'he-IL',
  excelNames: ['he', 'heb', 'hebrew', 'עברית', 'עב'],
  list: (items) => items.join(', '),
  hello: (name) => `שלום ${name},`,
  hey: (name) => `היי ${name},`,
  helloAll: 'שלום,',
  ignoreIfNotAsked: 'אם לא ביקשת, אפשר להתעלם מההודעה.',
  inMinutes: (minutes) => `בעוד ${minutes} דקות`,
  inHours: (hours) => (hours === 1 ? 'בעוד שעה' : hours === 2 ? 'בעוד שעתיים' : `בעוד ${hours} שעות`),
  inDays: (days) => (days === 1 ? 'מחר' : days === 2 ? 'בעוד יומיים' : `בעוד ${days} ימים`),
  rightAfterReading: 'מיד אחרי הקריאה',
  takeUntil: (due) => `אפשר לבצע אותו עד ${due}.`,
  names: { retest: 'מבחן חוזר', refresh: 'מבחן רענון', round: 'סבב', general: 'כללי' },
  quiz: { true: 'נכון', false: 'לא נכון', whereGoes: (label) => `לאן ממיינים את "${label}"?` },
  lesson: {
    subject: (testName, again) => (again ? `הסבר חדש בעקבות "${testName}"` : `קטע לימוד קצר בעקבות "${testName}"`),
    opening: (kind, topics) => {
      if (kind === 'refresh') return `מבחן הרענון הראה שכדאי לחזור על כמה נושאים: ${topics}. הכנו לך עליהם קטע קצר.`;
      if (kind === 'again') return `עוד הזדמנות: הכנו לך הסבר חדש, מזווית אחרת, על ${topics}.`;
      return `בעקבות המשחק האחרון הכנו לך קטע קצר שיעזור לחזק את הידע בנושאים: ${topics}.`;
    },
    quizComing: (when) => `${when} יישלח אליך מבחן קצר.`,
    sms: (name, testName, link) => `שלום ${name}, הכנו לך קטע לימוד קצר בעקבות "${testName}": ${link}`,
    button: 'לקטע הלמידה',
  },
  refresh: {
    subject: (testName, reminder) => (reminder ? 'תזכורת: מבחן הרענון מחכה לך' : `הגיע הזמן לרענון קצר: ${testName}`),
    notYet: (topics) => `עוד לא ביצעת את מבחן הרענון על ${topics}.`,
    intro: (testName, questionCount, topics) => `עבר זמן מאז שעברת את "${testName}". מבחן קצר של ${questionCount} שאלות בודק שהנושאים ${topics} עדיין טריים.`,
    sms: {
      dated: (reminder, due, link) => `${reminder ? 'תזכורת: ' : ''}מבחן רענון מחכה לך עד ${due}: ${link}`,
      plain: (reminder, link) => `${reminder ? 'תזכורת: ' : ''}מבחן רענון מחכה לך: ${link}`,
    },
    button: 'למבחן',
  },
  retest: {
    subject: (reminder) => (reminder ? 'תזכורת: המבחן הקצר מחכה לך' : 'מבחן קצר מחכה לך'),
    opening: (topics, reminder) => (reminder ? `עוד לא ביצעת את המבחן הקצר על ${topics}.` : `המבחן הקצר על ${topics} מחכה לך.`),
    lessonFirst: 'המבחן נפתח אחרי שקוראים את השיעור הקצר שמחכה באזור האישי.',
    sms: {
      dated: (reminder, due, link) => `${reminder ? 'תזכורת: ' : ''}מבחן חוזר מחכה לך עד ${due}: ${link}`,
      plain: (reminder, link) => `${reminder ? 'תזכורת: ' : ''}מבחן חוזר מחכה לך: ${link}`,
    },
    button: 'למבחן',
  },
  instructions: {
    missionTitle: 'המבחן',
    questions: (questionCount, topics) => (topics ? `${questionCount} שאלות על ${topics}` : `${questionCount} שאלות`),
    onlyOnce: 'אפשר לבצע את המבחן פעם אחת בלבד',
    guidelinesTitle: 'לפני שמתחילים',
    secondsEach: (seconds) => `לכל שאלה יש ${seconds} שניות`,
    passMark: (passMark) => `כדי לעבור צריך לפחות ${passMark}%`,
    button: 'להתחלת המבחן',
  },
  passwordReset: {
    subject: 'איפוס הסיסמה לאזור האישי',
    lines: [
      'קיבלנו בקשה לאפס את הסיסמה לאזור האישי שלך. בקישור למטה בוחרים סיסמה חדשה. הוא תקף לשעה.',
      'אם לא ביקשת, אפשר להתעלם מההודעה. הסיסמה נשארת כמו שהיא.',
    ],
    sms: (link) => `איפוס הסיסמה לאזור האישי: ${link}`,
    button: 'לבחירת סיסמה חדשה',
  },
  personalLink: {
    subject: 'הקישור לאזור האישי שלך',
    why: 'ביקשת לקבל שוב את הקישור לאזור האישי שלך. שם מחכים קטעי הלימוד, המבחן שמחכה לך והתוצאות.',
    sms: (name, link) => `שלום ${name}, הקישור לאזור האישי שלך: ${link}`,
    button: 'לאזור האישי',
  },
  contactReport: {
    subject: (name) => `למידה מתקנת שלא הסתיימה בהצלחה - ${name}`,
    intro: (name, contact) => `הלמידה המתקנת של ${name} (${contact}) לא הסתיימה בהצלחה.`,
    test: (testName, fromRefresh) => `מבחן: ${testName}${fromRefresh ? ' (התחיל ממבחן רענון)' : ''}`,
    scores: (first, retest, passMark) => `ציונים: ${retest === null ? `מבחן ראשון ${first}%, המבחן החוזר לא בוצע, סף מעבר ${passMark}%` : `מבחן ראשון ${first}%, מבחן חוזר ${retest}%, סף מעבר ${passMark}%`}`,
    done: (lessonOpened, retestDone, due) => {
      const lesson = `נשלח קטע לימוד אישי (${lessonOpened ? 'נפתח' : 'לא נפתח'})`;
      return `מה נעשה: ${retestDone ? `${lesson}, ונערך מבחן חוזר.` : `${lesson}, ונשלח מבחן חוזר שלא בוצע${due ? ` עד ${due}` : ''}.`}`;
    },
    rounds: (rounds) => `מספר סבבים: ${rounds}. אפשר להפעיל סבב נוסף מהדוח.`,
    weakTopics: (topics) => `נושאים שעדיין חלשים: ${topics}`,
    button: 'לדוח הלמידה המתקנת',
  },
  claim: {
    subject: (code) => `קוד האימות שלך ל-YOOZ: ${code}`,
    yourCode: (code) => `קוד האימות שלך הוא ${code}.`,
    enterIt: (organization, minutes) => `מקלידים אותו בדף ההרשמה כדי לחבר את האזור האישי שלך ב${organization}. הקוד תקף ל-${minutes} דקות.`,
    sms: (code, minutes) => `קוד האימות שלך ל-YOOZ: ${code}. תקף ל-${minutes} דקות.`,
  },
  weekly: {
    fewMinutes: 'זה לוקח כמה דקות, ואפשר לעשות את זה מהטלפון.',
    button: 'לפעילות',
    newActivity: {
      subject: (activity) => `פעילות חדשה מחכה לך: ${activity}`,
      published: (organization, activity) => `${organization} פרסמה פעילות חדשה: "${activity}".`,
      sms: {
        named: (organization, url) => `פעילות חדשה מ${organization} מחכה לך: ${url}`,
        plain: (url) => `פעילות חדשה מחכה לך באזור האישי: ${url}`,
      },
    },
    reminder: {
      subject: (activity, when) => `תזכורת: "${activity}" פתוחה עד ${when}`,
      stillWaiting: (activity, organization) => `הפעילות "${activity}" של ${organization} עדיין מחכה לך.`,
      until: (when) => `אפשר לעשות אותה עד ${when}. אחרי זה היא נסגרת.`,
      sms: {
        named: (organization, url) => `תזכורת מ${organization}: פעילות עוד מחכה לך: ${url}`,
        plain: (url) => `תזכורת: פעילות עוד מחכה לך באזור האישי: ${url}`,
      },
    },
    failed: {
      subject: (place) => `הפעילות השבועית לא נבנתה: ${place}`,
      notBuilt: (place, when) => `הפעילות השבועית של ${place} למועד ${when} לא נבנתה, והעובדים לא קיבלו פעילות השבוע.`,
      reason: (reason) => `הסיבה: ${reason}`,
      reasons: {
        no_material: 'לא היה ממה לבנות: אין קבצים מוכנים בבנק הידע של היחידה.',
        no_valid_stations: 'הסוכן לא הצליח לבנות מספיק תחנות תקינות.',
        interrupted: 'השרת הופעל מחדש באמצע הבנייה.',
      },
      unknownReason: 'הבנייה נכשלה.',
      tried: (attempts) => `ניסינו ${attempts === 1 ? 'פעם אחת' : `${attempts} פעמים`}. אפשר לבנות אותה שוב מהלוז.`,
      button: 'ללוז',
    },
    missed: {
      subject: (count, place) => `${count === 1 ? 'עובד אחד לא עשה' : `${count} עובדים לא עשו`} את הפעילות השבועית: ${place}`,
      closed: (activity, place, when) => `הפעילות השבועית "${activity}" של ${place} נסגרה ב${when}.`,
      didIt: (done, total, count) => `${done} מתוך ${total} עובדים עשו אותה. ${count === 1 ? 'העובד הזה לא עשה אותה:' : 'העובדים האלה לא עשו אותה:'}`,
      more: (count) => `ועוד ${count}.`,
      button: 'לדוח הפעילות',
    },
  },
};
