import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGE_CODES } from '../../utils/languages';
import { refreshMessage, retestMessage } from '../learning/messages';
import { smsUnits } from '../sms/smsUnits';
import { weeklyReminderMessage } from './deadlineMessages';
import { newWeeklyMessage } from './messages';
import { smsWeekOf } from './weeklySms';

const LONG_URL = 'https://www.yooz.org.il/my';
const LONG_ACTIVITY = 'משמרת קליטה מושלמת: קבלת סחורה, בדיקת משלוחים ואישור תעודות';

test('the SMS week starts on Sunday, Israel time', () => {
  assert.equal(smsWeekOf(new Date('2026-12-20T06:00:00Z')), '2026-12-20');
  assert.equal(smsWeekOf(new Date('2026-12-24T10:00:00Z')), '2026-12-20');
  assert.equal(smsWeekOf(new Date('2026-12-26T21:30:00Z')), '2026-12-20');
  assert.equal(smsWeekOf(new Date('2026-12-26T22:30:00Z')), '2026-12-27');
});

test('the new-activity and reminder SMS fit in one unit in every language, whatever the names', () => {
  for (const language of LANGUAGE_CODES) {
    for (const organization of ['אופק', 'מגדלי השרון בנייה ותשתיות בע"מ (דמו) - סניף צפון']) {
      const published = newWeeklyMessage({ language, workerName: 'דנה', organization, activityName: LONG_ACTIVITY, url: LONG_URL });
      const reminder = weeklyReminderMessage({ language, workerName: 'דנה', organization, activityName: LONG_ACTIVITY, dueAt: new Date('2026-12-24T10:00:00Z'), url: LONG_URL });
      for (const sms of [published.sms, reminder.sms]) {
        assert.equal(smsUnits(sms), 1, `${language}: ${sms}`);
        assert.ok(sms.endsWith(LONG_URL), sms);
      }
    }
  }
});

test('a short company name stays in the SMS, a long one is left out', () => {
  assert.ok(newWeeklyMessage({ language: 'he', workerName: 'דנה', organization: 'אופק', activityName: LONG_ACTIVITY, url: LONG_URL }).sms.includes('אופק'));
  assert.ok(!newWeeklyMessage({ language: 'he', workerName: 'דנה', organization: 'מגדלי השרון בנייה ותשתיות בע"מ (דמו) - סניף צפון', activityName: LONG_ACTIVITY, url: LONG_URL }).sms.includes('מגדלי'));
});

test('the retest and refresh SMS fit in one unit in every language, with the date when it opens', () => {
  const dueAt = new Date('2026-12-24T07:00:00Z');
  for (const language of LANGUAGE_CODES) {
    for (const reminder of [false, true]) {
      const retest = retestMessage({ language, name: 'דנה', topics: ['a'], dueAt, link: LONG_URL, reminder }).sms;
      const refresh = refreshMessage({ language, name: 'דנה', testName: LONG_ACTIVITY, topics: ['a'], questionCount: 5, dueAt, link: LONG_URL, reminder }).sms;
      for (const sms of [retest, refresh]) {
        assert.equal(smsUnits(sms), 1, `${language}: ${sms}`);
        if (!reminder) assert.ok(sms.includes('24'), sms);
      }
    }
  }
});
