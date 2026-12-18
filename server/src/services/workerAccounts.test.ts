import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { JWT_SECRET } from '../config';
import { Employee, Organization } from '../models';
import { createRateLimiter } from '../utils/participantRateLimit';
import { setSmsProvider, StubSmsProvider } from './sms/smsProvider';
import { claimCodeMessage } from './workerClaimMessage';
import {
  CLAIM_MAX_ATTEMPTS,
  WorkerAccountError,
  acceptablePassword,
  accessAttemptKey,
  checkWorkerToken,
  displayNameFor,
  hashClaimCode,
  hashResetToken,
  issueWorkerToken,
  loginEmail,
  loginPhone,
  loginUsername,
  loginWorker,
  newClaimCode,
  newInviteToken,
  readWorkerToken,
  recordsOnWorker,
  registerWorker,
  requestPasswordReset,
  resetPassword,
  sameClaimCode,
  tokenStillValid,
  verifyWorkerClaim,
  workerForActivity,
  workerIdFromRequest,
  workerLanguage,
} from './workerAccounts';
import { passwordResetMessage } from './learning/messages';
import { belongsToEmployee, lessonLink, personalAreaLink } from './learning/processRunner';

afterEach(() => {
  mock.restoreAll();
  setSmsProvider(new StubSmsProvider());
});

function query<T>(value: T) {
  return Object.assign(Promise.resolve(value), { lean: async () => value });
}

const failsWith = (code: WorkerAccountError['code']) => (err: unknown) => err instanceof WorkerAccountError && err.code === code;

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

test('a worker token opens only the worker realm and carries the token version', () => {
  const employee = { _id: new Types.ObjectId(), organizationId: new Types.ObjectId(), tokenVersion: 3 };
  const worker = readWorkerToken(issueWorkerToken(employee));
  assert.deepEqual(worker, { realm: 'worker', employeeId: String(employee._id), organizationId: String(employee.organizationId), v: 3 });
  const older = jwt.sign({ realm: 'worker', employeeId: String(employee._id), organizationId: String(employee.organizationId) }, JWT_SECRET);
  assert.equal(readWorkerToken(older)?.v, 0, 'a token from before versions counts as version 0');
  assert.equal(readWorkerToken(jwt.sign({ participantName: 'x', activityCode: 'abc' }, JWT_SECRET)), null);
  assert.equal(readWorkerToken(jwt.sign({ role: 'admin', email: 'a@b.c' }, JWT_SECRET)), null);
  assert.equal(readWorkerToken(jwt.sign({ realm: 'worker', employeeId: 'nope', organizationId: 'nope' }, JWT_SECRET)), null);
  assert.equal(readWorkerToken(jwt.sign({ realm: 'worker', employeeId: String(employee._id), organizationId: String(employee.organizationId) }, 'another-secret')), null);
  assert.equal(readWorkerToken(undefined), null);
});

test('a token stops working when the worker is disabled or the version moves on', () => {
  assert.equal(tokenStillValid({}, { v: 0 }), true, 'no version stored yet is version 0');
  assert.equal(tokenStillValid({ tokenVersion: 2 }, { v: 2 }), true);
  assert.equal(tokenStillValid({ tokenVersion: 3 }, { v: 2 }), false);
  assert.equal(tokenStillValid({ tokenVersion: 1 }, {}), false);
  assert.equal(tokenStillValid({ tokenVersion: 0, disabledAt: new Date() }, { v: 0 }), false);
});

test('the async check and the activity lookup load the employee and honour revocation', async () => {
  const organizationId = new Types.ObjectId();
  const employee = { _id: new Types.ObjectId(), organizationId, tokenVersion: 1, name: 'דנה', phone: '0521234567' };
  const token = issueWorkerToken(employee);
  let stored: Record<string, unknown> | null = { ...employee };
  mock.method(Employee, 'findOne', (() => query(stored)) as never);

  assert.equal((await checkWorkerToken(token))?.employeeId, String(employee._id));
  assert.equal((await workerForActivity(token, organizationId))?.name, 'דנה');
  assert.equal(await workerForActivity(token, new Types.ObjectId()), null, 'another company');

  stored = { ...employee, tokenVersion: 2 };
  assert.equal(await checkWorkerToken(token), null, 'password was reset');
  assert.equal(await workerForActivity(token, organizationId), null);

  stored = { ...employee, disabledAt: new Date() };
  assert.equal(await checkWorkerToken(token), null, 'left the company');
  assert.equal(await workerForActivity(token, organizationId), null);

  stored = null;
  assert.equal(await checkWorkerToken(token), null, 'deleted');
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

test('a claim code is six digits, stored as a keyed hash bound to the employee', () => {
  for (let i = 0; i < 50; i++) assert.match(newClaimCode(), /^\d{6}$/);
  const id = new Types.ObjectId();
  const hash = hashClaimCode(id, '012345');
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(sameClaimCode(hash, id, '012345'), true);
  assert.equal(sameClaimCode(hash, id, '012346'), false);
  assert.equal(sameClaimCode(hash, new Types.ObjectId(), '012345'), false, 'the same code for someone else does not match');
  assert.equal(sameClaimCode('', id, '012345'), false);
});

test('the claim code message carries the code in both languages, with plain hyphens', () => {
  const he = claimCodeMessage({ language: 'he', code: '482913', organization: 'אופק', validMinutes: 10 });
  const en = claimCodeMessage({ language: 'en', code: '482913', organization: 'Ofek', validMinutes: 10 });
  for (const message of [he, en]) {
    assert.match(message.sms, /482913/);
    assert.match(message.text, /482913/);
    assert.match(message.html, /482913/);
    assert.doesNotMatch(`${message.subject}${message.text}${message.sms}`, new RegExp('[\\u2013\\u2014\\u05BE]'));
  }
  assert.equal(he.dir, 'rtl');
  assert.match(he.text, /אופק/);
  assert.match(en.text, /10 minutes/);
});

const requestFrom = (ip: string, body: unknown, authorization?: string) =>
  ({ ip, socket: {}, headers: authorization ? { authorization } : {}, body }) as never;

test('login attempts are counted per address and login, however the login was typed', () => {
  assert.equal(accessAttemptKey(requestFrom('1.1.1.1', { login: '052-123-4567' })), '1.1.1.1|0521234567');
  assert.equal(accessAttemptKey(requestFrom('1.1.1.1', { login: '0521234567' })), '1.1.1.1|0521234567');
  assert.equal(accessAttemptKey(requestFrom('1.1.1.1', { email: ' Dana@X.com ' })), '1.1.1.1|dana@x.com');
  assert.equal(accessAttemptKey(requestFrom('2.2.2.2', { login: 'dana@x.com' })), '2.2.2.2|dana@x.com');
  assert.equal(accessAttemptKey(requestFrom('1.1.1.1', { token: 'abc' })), null);
  assert.equal(accessAttemptKey(requestFrom('1.1.1.1', undefined)), null);
  assert.equal(accessAttemptKey(requestFrom('1.1.1.1', { login: { $ne: null } })), null);
});

test('a site behind one address can sign in a whole team, but one login is still held back', () => {
  const isLimited = createRateLimiter({ perParticipant: 10, perAnonymous: 30, perAddress: 100 }, accessAttemptKey);
  for (let i = 0; i < 10; i++) assert.equal(isLimited(requestFrom('5.5.5.5', { login: 'dana@x.com' })), false);
  assert.equal(isLimited(requestFrom('5.5.5.5', { login: 'dana@x.com' })), true, 'the 11th try on one login');
  for (let worker = 0; worker < 90; worker++) {
    assert.equal(isLimited(requestFrom('5.5.5.5', { login: `worker${worker}@x.com` })), false, `worker ${worker}`);
  }
  assert.equal(isLimited(requestFrom('5.5.5.5', { login: 'last@x.com' })), true, 'the address cap');
  assert.equal(isLimited(requestFrom('6.6.6.6', { login: 'dana@x.com' })), false, 'another address');
});

test('the general worker limit is per signed-in worker', () => {
  const token = issueWorkerToken({ _id: new Types.ObjectId(), organizationId: new Types.ObjectId() });
  assert.equal(workerIdFromRequest({ headers: { authorization: `Bearer ${token}` } }), readWorkerToken(token)?.employeeId);
  assert.equal(workerIdFromRequest({ headers: {} }), null);
  assert.equal(workerIdFromRequest({ headers: { authorization: 'Bearer nonsense' } }), null);
});

test('only a solo company activity outside staff preview is recorded on the worker', () => {
  const organizationId = new Types.ObjectId();
  assert.equal(recordsOnWorker({ organizationId, connectionType: 'single' }, false), true);
  assert.equal(recordsOnWorker({ organizationId }, false), true);
  assert.equal(recordsOnWorker({ organizationId, connectionType: 'group' }, false), false, 'a group activity');
  assert.equal(recordsOnWorker({ organizationId, connectionType: 'single' }, true), false, 'staff trying a draft');
  assert.equal(recordsOnWorker({ connectionType: 'single' }, false), false, 'not a company activity');
});

test('a missing account still pays for a password comparison', async () => {
  const compare = mock.method(bcrypt, 'compare', (async () => false) as never);
  mock.method(Employee, 'findOne', (() => query(null)) as never);
  await assert.rejects(loginWorker({ login: 'nobody@x.com', password: 'whatever1' }), failsWith('bad_credentials'));
  assert.equal(compare.mock.callCount(), 1);
  assert.match(String(compare.mock.calls[0].arguments[1]), /^\$2[aby]\$/);
});

test('a disabled worker cannot sign in even with the right password', async () => {
  const passwordHash = await bcrypt.hash('correct-horse', 4);
  const employee = { _id: new Types.ObjectId(), organizationId: new Types.ObjectId(), passwordHash, language: 'he', tokenVersion: 0 };
  const update = mock.method(Employee, 'updateOne', (() => query({})) as never);
  mock.method(Employee, 'findOne', (() => query({ ...employee, disabledAt: new Date() })) as never);
  await assert.rejects(loginWorker({ login: 'dana@x.com', password: 'correct-horse' }), failsWith('bad_credentials'));
  assert.equal(update.mock.callCount(), 0);

  mock.restoreAll();
  mock.method(Employee, 'updateOne', (() => query({})) as never);
  mock.method(Employee, 'findOne', (() => query(employee)) as never);
  const { token } = await loginWorker({ login: 'dana@x.com', password: 'correct-horse' });
  assert.equal(readWorkerToken(token)?.employeeId, String(employee._id));
});

test('a password reset revokes the old tokens and skips disabled workers', async () => {
  const employee = { _id: new Types.ObjectId(), organizationId: new Types.ObjectId(), language: 'he', tokenVersion: 4 };
  const reset = mock.method(Employee, 'findOneAndUpdate', (() => query(employee)) as never);
  const { token } = await resetPassword({ token: newInviteToken(), password: 'new-password' });
  const [filter, update] = reset.mock.calls[0].arguments as unknown as [Record<string, unknown>, Record<string, Record<string, unknown>>];
  assert.equal(filter.disabledAt, null);
  assert.deepEqual(update.$inc, { tokenVersion: 1 });
  assert.equal(readWorkerToken(token)?.v, 4);
});

test('forgot password stays silent for a disabled worker', async () => {
  const find = mock.method(Employee, 'findOne', (() => query(null)) as never);
  await requestPasswordReset('dana@x.com');
  const [filter] = find.mock.calls[0].arguments as unknown as [Record<string, unknown>];
  assert.deepEqual(filter, { username: 'dana@x.com', disabledAt: null });
});

function fakeCompany() {
  const organization = { _id: new Types.ObjectId(), name: 'אופק', workerLogin: 'phone', sites: [] };
  mock.method(Organization, 'findOne', (() => query(organization)) as never);
  mock.method(Employee, 'exists', (() => query(null)) as never);
  return organization;
}

const joining = { inviteToken: newInviteToken(), login: '052-123-4567', password: 'my-password', language: 'he' };

test('joining with the phone of an imported worker sends a code instead of handing over the account', async () => {
  fakeCompany();
  const imported = { _id: new Types.ObjectId() };
  mock.method(Employee, 'findOne', (() => query(imported)) as never);
  const pending = mock.method(Employee, 'findOneAndUpdate', (() => query(imported)) as never);
  const create = mock.method(Employee, 'create', (() => query(null)) as never);
  const sent: { to: string; message: string }[] = [];
  setSmsProvider({ name: 'test', send: async (to, message) => { sent.push({ to, message }); return { success: true }; } });

  assert.deepEqual(await registerWorker(joining), { verify: 'sent' });
  assert.equal(create.mock.callCount(), 0);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, '0521234567');
  const code = /\d{6}/.exec(sent[0].message)?.[0] ?? '';
  const [filter, update] = pending.mock.calls[0].arguments as unknown as [Record<string, unknown>, { $set: Record<string, unknown> }];
  assert.equal(filter.username && typeof filter.username, 'object', 'only an unregistered employee');
  assert.equal(update.$set.claimCodeHash, hashClaimCode(imported._id, code));
  assert.equal(update.$set.claimAttempts, 0);
  assert.equal('passwordHash' in update.$set, false, 'nothing is claimed yet');
});

test('a code sent less than a minute ago is not sent again', async () => {
  fakeCompany();
  mock.method(Employee, 'findOne', (() => query({ _id: new Types.ObjectId() })) as never);
  mock.method(Employee, 'findOneAndUpdate', (() => query(null)) as never);
  const send = mock.fn(async () => ({ success: true }));
  setSmsProvider({ name: 'test', send });
  assert.deepEqual(await registerWorker(joining), { verify: 'sent' });
  assert.equal(send.mock.callCount(), 0);
});

test('a disabled imported worker cannot be claimed', async () => {
  fakeCompany();
  mock.method(Employee, 'findOne', (() => query({ _id: new Types.ObjectId(), disabledAt: new Date() })) as never);
  await assert.rejects(registerWorker(joining), failsWith('phone_taken'));
});

test('a code that cannot be delivered is withdrawn', async () => {
  fakeCompany();
  mock.method(Employee, 'findOne', (() => query({ _id: new Types.ObjectId() })) as never);
  mock.method(Employee, 'findOneAndUpdate', (() => query({ _id: new Types.ObjectId() })) as never);
  const withdraw = mock.method(Employee, 'updateOne', (() => query({})) as never);
  setSmsProvider({ name: 'test', send: async () => ({ success: false, error: 'down' }) });
  await assert.rejects(registerWorker(joining), failsWith('send_failed'));
  assert.equal(withdraw.mock.callCount(), 1);
});

test('a brand-new worker still registers on the spot', async () => {
  const organization = fakeCompany();
  mock.method(Employee, 'findOne', (() => query(null)) as never);
  const created = { _id: new Types.ObjectId(), organizationId: organization._id, tokenVersion: 0 };
  const create = mock.method(Employee, 'create', (async () => created) as never);
  const result = await registerWorker({ ...joining, name: 'דנה' });
  assert.ok('token' in result);
  assert.equal(readWorkerToken(result.token)?.employeeId, String(created._id));
  const [doc] = create.mock.calls[0].arguments as unknown as [Record<string, unknown>];
  assert.equal(doc.username, '0521234567');
  assert.equal(doc.name, 'דנה');
});

test('the right code claims the imported worker, a wrong one only spends an attempt', async () => {
  const organization = fakeCompany();
  const id = new Types.ObjectId();
  const attempt = { _id: id, claimCodeHash: hashClaimCode(id, '123456') };
  const claimed = { _id: id, organizationId: organization._id, tokenVersion: 0, language: 'he' };
  const calls = mock.method(Employee, 'findOneAndUpdate', ((filter: Record<string, unknown>) => query('claimAttempts' in filter ? attempt : claimed)) as never);

  await assert.rejects(verifyWorkerClaim({ ...joining, code: '654321' }), failsWith('invalid_code'));
  assert.equal(calls.mock.callCount(), 1);
  const [filter, update] = calls.mock.calls[0].arguments as unknown as [Record<string, unknown>, Record<string, unknown>];
  assert.deepEqual(filter.claimAttempts, { $lt: CLAIM_MAX_ATTEMPTS });
  assert.deepEqual(update, { $inc: { claimAttempts: 1 } });

  const { token } = await verifyWorkerClaim({ ...joining, code: '123456' });
  assert.equal(readWorkerToken(token)?.employeeId, String(id));
  const [claimFilter, claimUpdate] = calls.mock.calls[2].arguments as unknown as [Record<string, unknown>, { $set: Record<string, unknown>; $unset: Record<string, unknown> }];
  assert.equal(claimFilter.claimCodeHash, attempt.claimCodeHash);
  assert.equal(claimFilter.disabledAt, null);
  assert.equal(claimUpdate.$set.username, '0521234567');
  assert.ok(claimUpdate.$unset.claimCodeHash);
});

test('an expired or used-up code, or a malformed one, never claims', async () => {
  fakeCompany();
  mock.method(Employee, 'findOneAndUpdate', (() => query(null)) as never);
  await assert.rejects(verifyWorkerClaim({ ...joining, code: '123456' }), failsWith('code_expired'));
  await assert.rejects(verifyWorkerClaim({ ...joining, code: '12345' }), failsWith('invalid_code'));
  await assert.rejects(verifyWorkerClaim({ ...joining, code: { $ne: null } }), failsWith('invalid_code'));
});
