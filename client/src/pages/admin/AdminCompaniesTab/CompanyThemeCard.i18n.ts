import type { Texts } from '../../../context/LanguageContext';

const he = {
  title: 'עיצוב הפעילויות',
  hint: 'הפעילויות שה-AI בונה לחברה מקבלות את העיצוב הזה, והעובדים רואים אותו גם באזור האישי. גם הפעילויות השבועיות שכבר נבנו מתעדכנות מיד.',
  saved: 'נשמר',
  failed: 'השמירה נכשלה. אפשר לנסות שוב.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    title: 'Activity design',
    hint: 'Activities the AI builds for this company get this design, and workers see it in their personal area too. Weekly activities already built update right away too.',
    saved: 'Saved',
    failed: 'Saving failed. Try again.',
  },
};
