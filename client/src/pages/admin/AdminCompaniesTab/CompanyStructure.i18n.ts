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
  inUse: 'אי אפשר למחוק קבוצה או מחלקה שיש בה עובדים, קבצים או פעילויות. מעבירים אותם קודם, ואז מוחקים.',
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
    inUse: 'A group or department with workers, files or activities cannot be deleted. Move them first, then delete.',
    failed: 'Saving failed. Try again.',
  },
};
