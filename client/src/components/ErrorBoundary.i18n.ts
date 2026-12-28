import type { Texts } from '../context/LanguageContext';

export const texts = {
  he: {
    title: 'משהו השתבש',
    message: 'קרתה תקלה לא צפויה. אפשר לנסות שוב.',
    retry: 'לנסות שוב',
  },
  en: {
    title: 'Something went wrong',
    message: 'An unexpected error occurred. Please try again.',
    retry: 'Try again',
  },
} satisfies Texts<{ title: string; message: string; retry: string }>;
