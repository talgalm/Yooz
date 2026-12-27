import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spokenText } from './spokenText';

test('Hebrew quote marks become the plain ones the voice reads as an acronym', () => {
  assert.equal(spokenText('המנכ״ל ועו״ד שרה לוי אישרו 2.5 מ׳'), 'המנכ"ל ועו"ד שרה לוי אישרו 2.5 מ\'');
});

test('short forms the voice misreads are said in full, with either quote mark', () => {
  assert.equal(spokenText('ממלאים ת״ז, מס׳ עובד וחתימה'), 'ממלאים תעודת זהות, מספר עובד וחתימה');
  assert.equal(spokenText('ממלאים ת"ז, מס\' עובד וחתימה'), 'ממלאים תעודת זהות, מספר עובד וחתימה');
  assert.equal(spokenText('בת"ז ובמס\' הטלפון'), 'בתעודת זהות ובמספר הטלפון');
});

test('and/or is said as or', () => {
  assert.equal(spokenText('חובשים קסדה ו/או כפפות'), 'חובשים קסדה או כפפות');
});

test('other words and other languages stay as written', () => {
  for (const text of ['ה\'מס\' הזה', 'צה"ל והדו"ח', 'מס הכנסה', "Don't open the \"red\" door", 'لا تفتح الباب']) {
    assert.equal(spokenText(text), text);
  }
});
