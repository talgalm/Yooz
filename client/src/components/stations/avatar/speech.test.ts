import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speechText } from './speech';

test('a slash form is spoken as one neutral word', () => {
  assert.equal(speechText('אם את/ה לא בטוח/ה, תשאל/י את הממונה'), 'אם אתם לא בטוחים, תשאלו את הממונה');
});

test('text without slash forms stays as written', () => {
  for (const text of ['המשמרת מתחילה ב-06:30', 'קסדה ו/או כפפות', 'Open 24/7, call the manager and/or the guard']) {
    assert.equal(speechText(text), text);
  }
});
