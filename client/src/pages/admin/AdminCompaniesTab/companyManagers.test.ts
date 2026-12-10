import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasBadManagerEmail, managerEmails } from './companyManagers';

test('client manager emails are split on commas, spaces or new lines, lowercased and kept once', () => {
  assert.deepEqual(managerEmails(' Dana@Site.co.il, avi@site.co.il\ndana@site.co.il ;'), ['dana@site.co.il', 'avi@site.co.il']);
  assert.deepEqual(managerEmails(''), []);
});

test('a client manager email that is not an email is caught', () => {
  assert.equal(hasBadManagerEmail('a@b.co, not-an-email'), true);
  assert.equal(hasBadManagerEmail('a@b.co'), false);
  assert.equal(hasBadManagerEmail(''), false);
});
