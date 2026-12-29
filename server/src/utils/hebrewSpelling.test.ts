import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctHebrewSpelling } from './hebrewSpelling';

test('the spelling mistakes that kept coming back are corrected, with any prefix', () => {
  const pairs: [string, string][] = [
    ['זיהוי נסיונות השתלטות מרחוק', 'זיהוי ניסיונות השתלטות מרחוק'],
    ['מהנסיון שלנו, ולנסיונות נוספים', 'מהניסיון שלנו, ולניסיונות נוספים'],
    ['בזכות העירנות שלכם', 'בזכות הערנות שלכם'],
    ['עובד עירני מבצע דיקלום.', 'עובד ערני מבצע דקלום.'],
    ['עובד אחזקה נגש לבצע בידוד', 'עובד אחזקה ניגש לבצע בידוד'],
    ['היא נגשת למכונה', 'היא ניגשת למכונה'],
  ];
  for (const [written, expected] of pairs) assert.equal(correctHebrewSpelling(written), expected);
});

test('correct words and other languages stay as they are', () => {
  for (const text of ['ניסיונות, ערנות, דקלום, ניגש', 'שטח עירוני', 'הנגשת האתר לנכים', 'מנגש', 'העובד הגיש דוח', 'Attempt 5 of 10', '']) assert.equal(correctHebrewSpelling(text), text);
});
