import { test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { JWT_SECRET } from '../config';
import { acceptablePassword, displayNameFor, hashResetToken, issueWorkerToken, loginEmail, loginPhone, loginUsername, newInviteToken, readWorkerToken, workerLanguage } from './workerAccounts';
import { passwordResetMessage } from './learning/messages';
import { belongsToEmployee, lessonLink, personalAreaLink } from './learning/processRunner';

test('the email is the username: trimmed, lowercase, and a real address', () => {
  assert.equal(loginEmail('  Ron.Alon@Example.COM '), 'ron.alon@example.com');
  assert.equal(loginEmail('ron.alon'), null);
  assert.equal(loginEmail('ron@'), null);
  assert.equal(loginEmail({ $ne: null }), null);
  assert.equal(loginEmail(`${'a'.repeat(200)}@x.com`), null);
  assert.equal(displayNameFor('ron.alon@example.com'), 'ron.alon');
});

test('a phone login is the local mobile number, whatever way it was typed', () => {
  assert.equal(loginPhone('052-123-4567'), '0521234567');
  assert.equal(loginPhone('+972 52 123 4567'), '0521234567');
  assert.equal(loginPhone('12345'), null);
  assert.equal(loginPhone('ron@example.com'), null);
  assert.equal(loginPhone({ $ne: null }), null);
  assert.equal(loginUsername(' Ron@Example.com'), 'ron@example.com');
  assert.equal(loginUsername('0521234567'), '0521234567');
});

test('a password needs 8 to 128 characters', () => {
  assert.equal(acceptablePassword('1234567'), false);
  assert.equal(acceptablePassword('12345678'), true);
  assert.equal(acceptablePassword('x'.repeat(129)), false);
  assert.equal(acceptablePassword(12345678), false);
});

test('a worker token opens only the worker realm', () => {
  const employee = { _id: new Types.ObjectId(), organizationId: new Types.ObjectId() };
  const worker = readWorkerToken(issueWorkerToken(employee));
  assert.deepEqual(worker, { realm: 'worker', employeeId: String(employee._id), organizationId: String(employee.organizationId) });
  assert.equal(readWorkerToken(jwt.sign({ participantName: 'x', activityCode: 'abc' }, JWT_SECRET)), null);
  assert.equal(readWorkerToken(jwt.sign({ role: 'admin', email: 'a@b.c' }, JWT_SECRET)), null);
  assert.equal(readWorkerToken(jwt.sign({ realm: 'worker', employeeId: 'nope', organizationId: 'nope' }, JWT_SECRET)), null);
  assert.equal(readWorkerToken(jwt.sign({ realm: 'worker', employeeId: String(employee._id), organizationId: String(employee.organizationId) }, 'another-secret')), null);
  assert.equal(readWorkerToken(undefined), null);
});

test('invite tokens are long and unguessable, and the language falls back to Hebrew', () => {
  const a = newInviteToken();
  assert.match(a, /^[A-Za-z0-9_-]{32}$/);
  assert.notEqual(a, newInviteToken());
  assert.equal(workerLanguage('en'), 'en');
  assert.equal(workerLanguage('fr'), 'he');
});

test('a retest report belongs to an account by its employee id, even without email or phone', () => {
  const id = new Types.ObjectId();
  assert.equal(belongsToEmployee({ employeeId: id }, { _id: id }), true);
  assert.equal(belongsToEmployee({ employeeId: new Types.ObjectId() }, { _id: id }), false);
  assert.equal(belongsToEmployee({ email: 'a@b.c' }, { _id: id, email: 'a@b.c' }), true);
});

test('a reset link is stored only as a hash, and its email says how long it lasts', () => {
  const token = newInviteToken();
  assert.match(hashResetToken(token), /^[0-9a-f]{64}$/);
  assert.notEqual(hashResetToken(token), token);
  assert.equal(hashResetToken(token), hashResetToken(token));
  const he = passwordResetMessage({ language: 'he', link: 'https://yooz.org.il/my/reset/abc' });
  assert.match(he.text, /תקף לשעה/);
  assert.match(he.html, /my\/reset\/abc/);
  assert.match(passwordResetMessage({ language: 'en', link: 'https://x' }).subject, /Reset/);
});

test('emails send account holders to /my and everyone else to their personal link', () => {
  assert.match(personalAreaLink({ accessToken: 'tok123', username: 'ron.alon' }), /\/my$/);
  assert.match(personalAreaLink({ accessToken: 'tok123' }), /\/learn\/tok123$/);
  assert.match(lessonLink({ accessToken: 'tok123', username: 'ron.alon' }, 'p1'), /\/my\/lesson\/p1$/);
  assert.match(lessonLink({ accessToken: 'tok123' }, 'p1'), /\/learn\/tok123\/lesson\/p1$/);
});
