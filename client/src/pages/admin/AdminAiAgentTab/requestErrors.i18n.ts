import type { Texts } from '../../../context/LanguageContext';

const he = {
  saveNotReady: 'אי אפשר לשמור את הבקשה במצב שלה עכשיו. אולי היא כבר נשמרה, או שהיא עוד נבנית. מרעננים את הדף ובודקים.',
  saveBusy: 'שינוי אחר בבקשה הזו עוד רץ. מחכים רגע ומנסים שוב.',
  saveNotFound: 'הבקשה לא נמצאה. אולי היא נמחקה.',
  saveInvalid: (stations: string) => `בחלק מהתחנות חסר תוכן, ולכן אי אפשר לשמור (${stations}). משלימים אותן או מוחקים אותן, ושומרים שוב.`,
  stationRef: (station: number) => `תחנה ${station}`,
  activityStationRef: (activity: number, station: number) => `פעילות ${activity} תחנה ${station}`,
  saveFailed: 'השמירה נכשלה. נסו שוב.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    saveNotReady: 'The request cannot be saved in its current state. It may already be saved, or still being built. Refresh the page and check.',
    saveBusy: 'Another change to this request is still running. Wait a moment and try again.',
    saveNotFound: 'The request was not found. It may have been deleted.',
    saveInvalid: (stations: string) => `Some stations are missing content, so the request cannot be saved (${stations}). Complete or delete them, then save again.`,
    stationRef: (station: number) => `station ${station}`,
    activityStationRef: (activity: number, station: number) => `activity ${activity} station ${station}`,
    saveFailed: 'Saving failed. Please try again.',
  },
};
