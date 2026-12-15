import type { Texts } from '../../../context/LanguageContext';

const he = {
  departmentTitle: 'הנושאים של המחלקה',
  departmentHint: 'הפעילויות השבועיות של המחלקה נכתבות רק מהנושאים המסומנים. כל שינוי נשמר מיד.',
  addTopics: 'הוספת נושאים',
  addSelected: (count: number) => (count === 0 ? 'הוספה' : count === 1 ? 'הוספת נושא אחד' : `הוספת ${count} נושאים`),
  cancel: 'ביטול',
  siteTitle: 'הנושאים של האתר',
  siteHint: 'כל הנושאים של המחלקות באתר. כדי לשנות נושאים, בחרו מחלקה.',
  openBank: 'לבנק הידע של החברה',
  assigning: 'ה-AI משייך עכשיו נושאים מהקבצים למחלקות. זה לוקח דקה או שתיים.',
  topicsCount: (count: number) => (count === 1 ? 'נושא אחד' : `${count} נושאים`),
  emptyTitle: 'אין עוד נושאים כאן',
  emptyBody: 'ה-AI לא מצא בבנק הידע נושאים שמתאימים למחלקה. אפשר לבחור אותם ידנית.',
  emptyDepartment: 'ה-AI לא מצא בבנק הידע קובץ שנכתב בשביל המחלקה. אפשר להוסיף נושאים מבנק הידע.',
  failed: 'השמירה נכשלה. נסו שוב.',
  loadFailed: 'לא הצלחנו לטעון את בנק הידע.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    departmentTitle: 'Department topics',
    departmentHint: 'The weekly activities of this department are written only from the ticked topics. Every change is saved at once.',
    addTopics: 'Add topics',
    addSelected: (count: number) => (count === 0 ? 'Add' : count === 1 ? 'Add 1 topic' : `Add ${count} topics`),
    cancel: 'Cancel',
    siteTitle: 'Site topics',
    siteHint: 'Every topic of the departments on this site. To change topics, pick a department.',
    openBank: 'Company knowledge bank',
    assigning: 'The AI is assigning topics from the files to the departments now. It takes a minute or two.',
    topicsCount: (count: number) => (count === 1 ? '1 topic' : `${count} topics`),
    emptyTitle: 'No topics here yet',
    emptyBody: 'The AI found no topics in the knowledge bank that fit this department. You can choose them yourself.',
    emptyDepartment: 'The AI found no file in the knowledge bank written for this department. You can add topics from the knowledge bank.',
    failed: 'Saving failed. Try again.',
    loadFailed: 'We could not load the knowledge bank.',
  },
};
