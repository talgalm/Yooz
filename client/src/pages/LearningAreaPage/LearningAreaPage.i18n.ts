import type { Texts } from '../../context/LanguageContext';

const he = {
  notFound: 'הקישור לא תקין. בדקו שהעתקתם אותו במלואו מההודעה.',
  expiredLink: 'הקישור כבר לא בתוקף.',
  loadFailed: 'משהו השתבש. נסו לרענן את העמוד.',
  areaTitle: 'האזור האישי שלך',
  areaLead: 'הקישור לאזור האישי נשלח אליך במייל יחד עם קטע הלימוד. לא מוצאים אותו? נשלח אותו שוב.',
  linkTitle: 'לקבל את הקישור שוב',
  linkLead: 'הזינו את המייל שאיתו נכנסתם למבחן, ונשלח אליו את הקישור לאזור האישי.',
  emailLabel: 'מייל',
  sendLink: 'שלחו לי את הקישור',
  sendingLink: 'שולח...',
  linkSent: 'אם המייל רשום אצלנו, הקישור כבר בדרך. כדאי לבדוק גם בתיקיית הספאם.',
  linkInvalid: 'המייל לא נראה תקין.',
  linkLimited: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.',
  linkFailed: 'השליחה לא הצליחה. נסו שוב.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    notFound: 'The link is not valid. Check that you copied all of it from the message.',
    expiredLink: 'This link has expired.',
    loadFailed: 'Something went wrong. Try refreshing the page.',
    areaTitle: 'Your personal area',
    areaLead: 'The link to your personal area was emailed to you with your lesson. Cannot find it? We will send it again.',
    linkTitle: 'Get the link again',
    linkLead: 'Enter the email you used to sign in to the test, and we will send the link to your personal area there.',
    emailLabel: 'Email',
    sendLink: 'Send me the link',
    sendingLink: 'Sending...',
    linkSent: 'If this email is registered with us, the link is on its way. Check your spam folder too.',
    linkInvalid: 'This email does not look valid.',
    linkLimited: 'Too many attempts. Try again in a few minutes.',
    linkFailed: 'Sending failed. Please try again.',
  },
};
