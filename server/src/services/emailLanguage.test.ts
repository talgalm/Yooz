import { test } from 'node:test';
import assert from 'node:assert/strict';
import { companyReportMessage } from './companyReports';
import { contactMessage } from './learning/messages';
import { failureAlertGroups, weeklyFailedMessage } from './weekly/messages';

const HEBREW_LETTER = /[\u05d0-\u05ea]/;
const when = new Date('2026-12-20T06:00:00Z');

test('the notice to the contact about a worker who did not pass is written in the company language', () => {
  const report = { employeeName: 'Dana', employeeContact: 'd@x.co', testName: 'Safety', firstScore: 50, passMark: 60, lessonOpened: false, retestDone: false, dueAt: when, weakTopics: ['Ladders'], reportLink: 'https://x', rounds: 2, refresh: true };
  const english = contactMessage({ ...report, language: 'en' });
  assert.equal(english.subject, 'Remedial learning did not end successfully - Dana');
  assert.equal(english.dir, 'ltr');
  assert.match(english.html, /dir="ltr"/);
  assert.match(english.text, /first test 50%, the retest was not taken, pass mark 60%/);
  assert.match(english.text, /Rounds: 2\. You can start another round from the report\./);
  assert.match(english.text, /Topics that are still weak: Ladders/);
  assert.equal(HEBREW_LETTER.test(english.text + english.subject), false);
  const hebrew = contactMessage(report);
  assert.equal(hebrew.dir, 'rtl');
  assert.match(hebrew.subject, /^למידה מתקנת שלא הסתיימה בהצלחה/);
});

test('the weekly build failure alert is written in the company language', () => {
  const english = weeklyFailedMessage({ organization: 'Acme', unit: 'Haifa - Electric', when, reason: 'no_valid_stations', attempts: 1, url: 'https://x', language: 'en' });
  assert.equal(english.subject, 'The weekly activity was not built: Acme, Haifa - Electric');
  assert.equal(english.dir, 'ltr');
  assert.match(english.text, /Reason: The agent could not build enough valid stations\./);
  assert.match(english.text, /We tried once\./);
  assert.equal(HEBREW_LETTER.test(english.text), false);
  assert.equal(weeklyFailedMessage({ organization: 'Acme', unit: null, when, reason: 'other', attempts: 2, url: 'https://x' }).dir, 'rtl');
});

test('the plan owner gets the alert in the company language and the YOOZ admin keeps Hebrew', () => {
  assert.deepEqual(failureAlertGroups('owner@acme.com', 'admin@yooz.com', 'en'), [
    { to: ['owner@acme.com'], language: 'en' },
    { to: ['admin@yooz.com'], language: 'he' },
  ]);
  assert.deepEqual(failureAlertGroups('owner@acme.com', 'admin@yooz.com', 'he'), [{ to: ['owner@acme.com', 'admin@yooz.com'], language: 'he' }]);
  assert.deepEqual(failureAlertGroups(undefined, 'admin@yooz.com', 'en'), [{ to: ['admin@yooz.com'], language: 'he' }]);
  assert.deepEqual(failureAlertGroups('admin@yooz.com', 'admin@yooz.com', 'en'), [{ to: ['admin@yooz.com'], language: 'en' }]);
  assert.deepEqual(failureAlertGroups(undefined, undefined, 'en'), []);
});

test('the periodic worker report email is written in the company language', () => {
  const english = companyReportMessage('Acme', when, 'en');
  assert.equal(english.subject, 'Worker report - Acme');
  assert.equal(english.text, 'Attached is the worker report of Acme as of 20/12/2026: participation, average scores, weak topics and who needs attention.');
  assert.match(english.html, /dir="ltr"/);
  const hebrew = companyReportMessage('אקמה', when, 'he');
  assert.equal(hebrew.subject, 'דוח עובדים - אקמה');
  assert.match(hebrew.text, /נכון ל-20\.12\.2026/);
  assert.match(hebrew.html, /dir="rtl"/);
});
