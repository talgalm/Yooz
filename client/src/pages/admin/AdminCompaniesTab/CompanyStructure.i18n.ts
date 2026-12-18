import type { Texts } from '../../../context/LanguageContext';

const he = {
  title: 'מבנה החברה',
  hint: 'מחלקים את העובדים לקבוצות ובכל קבוצה למחלקות. קבצים, פעילויות שבועיות ודוחות מתחלקים לפי זה.',
  unitName: 'שם הקבוצה',
  departmentName: 'שם המחלקה',
  addUnit: 'הוספת קבוצה',
  addDepartment: 'מחלקה',
  removeUnit: 'מחיקת הקבוצה',
  removeDepartment: (name: string) => `מחיקת המחלקה ${name}`,
  noUnits: 'עוד אין קבוצות.',
  save: 'שמירת המבנה',
  saving: 'שומר...',
  saved: 'נשמר',
  missingName: 'לכל אחד צריך שם.',
  duplicate: (name: string) => `השם "${name}" מופיע פעמיים. לכל קבוצה, ולכל מחלקה באותה קבוצה, צריך שם משלה.`,
  inUse: (units: string) => `אי אפשר למחוק קבוצה או מחלקה שיש בה עובדים${units ? ` (${units})` : ''}. מעבירים את העובדים לקבוצה או למחלקה אחרת בלשונית העובדים, ואז מוחקים. הלוז העתידי שלה מתבטל לבד, והפעילויות שכבר פורסמו נשמרות.`,
  building: 'ממש עכשיו נבנית פעילות שבועית לקבוצה או למחלקה שמוחקים. מנסים שוב בעוד כמה דקות.',
  failed: 'השמירה נכשלה. נסו שוב.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    title: 'Company structure',
    hint: 'Split the workers into groups and every group into departments. Files, weekly activities and reports follow this split.',
    unitName: 'Group name',
    departmentName: 'Department name',
    addUnit: 'Add a group',
    addDepartment: 'Department',
    removeUnit: 'Delete the group',
    removeDepartment: (name: string) => `Delete the ${name} department`,
    noUnits: 'No groups yet.',
    save: 'Save the structure',
    saving: 'Saving...',
    saved: 'Saved',
    missingName: 'Every one needs a name.',
    duplicate: (name: string) => `The name "${name}" appears twice. Every group, and every department in the same group, needs a name of its own.`,
    inUse: (units: string) => `A group or department with workers cannot be deleted${units ? ` (${units})` : ''}. Move the workers to another group or department in the Workers tab, then delete. Its future schedule is cancelled on its own, and activities already published are kept.`,
    building: 'A weekly activity is being built right now for the group or department you are deleting. Try again in a few minutes.',
    failed: 'Saving failed. Try again.',
  },
};
