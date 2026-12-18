import type { Texts } from '../../context/LanguageContext';

const he = {
  hint: 'הפעילות של החברה שלכם. נכנסים עם המשתמש של האזור האישי.',
  email: 'מייל או טלפון',
  password: 'סיסמה',
  submit: 'כניסה לפעילות',
  entering: 'נכנסים...',
  forgot: 'שכחתי סיסמה',
  noAccount: 'עוד אין לכם משתמש? בקשו מהמנהל את קישור ההזמנה של החברה.',
  badCredentials: 'פרטי הכניסה לא נכונים.',
  tooMany: 'יותר מדי ניסיונות כניסה. נסו שוב בעוד דקה.',
  otherCompany: 'המשתמש הזה שייך לחברה אחרת. היכנסו עם המשתמש של החברה שלכם.',
  failed: 'הכניסה נכשלה. נסו שוב.',
};

export const texts: Texts<typeof he> = {
  he,
  en: {
    hint: "This is your company's activity. Sign in with your personal area account.",
    email: 'Email or phone',
    password: 'Password',
    submit: 'Enter the activity',
    entering: 'Signing in...',
    forgot: 'Forgot password',
    noAccount: "No account yet? Ask your manager for your company's invite link.",
    badCredentials: 'These sign-in details are wrong.',
    tooMany: 'Too many sign-in attempts. Try again in a minute.',
    otherCompany: 'This account belongs to another company. Sign in with your company account.',
    failed: 'Sign-in failed. Try again.',
  },
};
