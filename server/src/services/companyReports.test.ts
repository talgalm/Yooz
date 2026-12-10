import { test } from 'node:test';
import assert from 'node:assert/strict';
import { companyReportOf, managersOf, parseCompanyReport } from './companyReports';

const company = { contactEmail: 'boss@site.co.il', customerEmails: ['boss@site.co.il', 'hr@site.co.il'] };

test('a company that never set a report starts off, weekly, addressed to its managers', () => {
  assert.deepEqual(managersOf(company), ['boss@site.co.il', 'hr@site.co.il']);
  const report = companyReportOf(company);
  assert.equal(report.enabled, false);
  assert.equal(report.frequency, 'weekly');
  assert.deepEqual(report.recipients, ['boss@site.co.il', 'hr@site.co.il']);
  assert.equal(report.nextSendAt, null);
});

test('a saved schedule keeps only the fields of its frequency and the last send', () => {
  const lastSentAt = new Date('2026-12-01T06:00:00Z');
  const weekly = parseCompanyReport({ enabled: true, recipients: [' Boss@Site.co.il '], frequency: 'weekly', dayOfWeek: 4, intervalDays: 5, scheduleHour: 9 }, { enabled: false, recipients: [], frequency: 'daily', scheduleHour: 8, lastSentAt });
  assert.deepEqual(weekly, { enabled: true, recipients: ['boss@site.co.il'], frequency: 'weekly', scheduleHour: 9, dayOfWeek: 4, lastSentAt });
  assert.deepEqual(parseCompanyReport({ enabled: false, recipients: [], frequency: 'interval', intervalDays: 3, scheduleHour: 8 }), { enabled: false, recipients: [], frequency: 'interval', scheduleHour: 8, intervalDays: 3 });
});

test('a schedule that cannot be sent is refused', () => {
  assert.equal(parseCompanyReport({ enabled: true, recipients: [], frequency: 'daily', scheduleHour: 8 }), null);
  assert.equal(parseCompanyReport({ enabled: false, recipients: ['not-mail'], frequency: 'daily', scheduleHour: 8 }), null);
  assert.equal(parseCompanyReport({ enabled: false, recipients: [], frequency: 'weekly', scheduleHour: 8 }), null);
  assert.equal(parseCompanyReport({ enabled: false, recipients: [], frequency: 'interval', intervalDays: 30, scheduleHour: 8 }), null);
  assert.equal(parseCompanyReport({ enabled: false, recipients: [], frequency: 'monthly', scheduleHour: 8 }), null);
  assert.equal(parseCompanyReport({ enabled: false, recipients: [], frequency: 'daily', scheduleHour: 24 }), null);
});
