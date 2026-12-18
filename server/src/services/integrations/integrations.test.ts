import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashApiKey, newApiKey, newWebhookSecret, parseApiKey, sameHash, signPayload, validWebhookUrl } from './apiKeys';
import { apiProcess } from './apiViews';
import { postWebhook, reachesOnlyPublicAddresses } from './webhooks';
import { templateText, whatsAppNumber, whatsAppPayload } from '../whatsapp/whatsapp';
import type { ILearningProcess } from '../../models';

test('an API key round-trips through its prefix and hash', () => {
  const { key, prefix, hash } = newApiKey();
  assert.match(key, /^yz_[0-9a-f]{8}_/);
  assert.deepEqual(parseApiKey(key), { prefix });
  assert.equal(hashApiKey(key), hash);
  assert.equal(sameHash(hash, hashApiKey(key)), true);
  assert.equal(sameHash(hash, hashApiKey(`${key}x`)), false);
  assert.equal(parseApiKey('yz_short'), null);
  assert.equal(parseApiKey(`Bearer ${key}`), null);
});

test('webhook payloads are signed with the secret', () => {
  const secret = newWebhookSecret();
  assert.match(secret, /^whsec_/);
  const body = JSON.stringify({ event: 'ping' });
  assert.equal(signPayload(body, secret), signPayload(body, secret));
  assert.notEqual(signPayload(body, secret), signPayload(`${body} `, secret));
  assert.match(signPayload(body, secret), /^sha256=[0-9a-f]{64}$/);
});

test('webhook URLs must be https outside development', () => {
  assert.equal(validWebhookUrl('https://hooks.example.com/yooz', false), 'https://hooks.example.com/yooz');
  assert.equal(validWebhookUrl('http://localhost:4000/hook', false), null);
  assert.equal(validWebhookUrl('http://localhost:4000/hook', true), 'http://localhost:4000/hook');
  assert.equal(validWebhookUrl('ftp://x', true), null);
  assert.equal(validWebhookUrl('not a url', true), null);
});

test('outside development a webhook cannot name an internal host', () => {
  for (const url of ['https://10.0.0.5/hook', 'https://169.254.169.254/latest', 'https://[::1]/hook', 'https://localhost/hook', 'https://intranet/hook', 'https://db.internal/hook']) {
    assert.equal(validWebhookUrl(url, false), null, url);
  }
  assert.equal(validWebhookUrl('https://8.8.8.8/hook', false), 'https://8.8.8.8/hook');
});

const publicDns = async () => [{ address: '93.184.216.34' }];

test('a webhook is not followed through a redirect', async () => {
  const sent: RequestInit[] = [];
  const send = async (_url: string, init: RequestInit) => {
    sent.push(init);
    return { ok: false, status: 302 };
  };
  const result = await postWebhook('https://hooks.example.com/yooz', newWebhookSecret(), 'ping', {}, { allowPrivate: false, resolve: publicDns, send });
  assert.deepEqual(result, { ok: false, status: 302, error: 'redirect_refused' });
  assert.equal(sent[0].redirect, 'manual');
});

test('a webhook whose host resolves to an internal address is never sent', async () => {
  let calls = 0;
  const send = async () => {
    calls += 1;
    return { ok: true, status: 200 };
  };
  const internalDns = async () => [{ address: '93.184.216.34' }, { address: '10.1.2.3' }];
  assert.deepEqual(await postWebhook('https://hooks.example.com/yooz', 'whsec_x', 'ping', {}, { allowPrivate: false, resolve: internalDns, send }), { ok: false, error: 'private_address' });
  assert.deepEqual(await postWebhook('https://127.0.0.1/yooz', 'whsec_x', 'ping', {}, { allowPrivate: false, resolve: publicDns, send }), { ok: false, error: 'private_address' });
  assert.equal(calls, 0);
  assert.deepEqual(await postWebhook('https://hooks.example.com/yooz', 'whsec_x', 'ping', {}, { allowPrivate: false, resolve: publicDns, send }), { ok: true, status: 200 });
  assert.equal(await reachesOnlyPublicAddresses('https://nowhere.example.com/', async () => []), false);
});

test('Israeli phone numbers become WhatsApp numbers', () => {
  assert.equal(whatsAppNumber('050-123-4567'), '972501234567');
  assert.equal(whatsAppNumber('+972 50 123 4567'), '972501234567');
  assert.equal(whatsAppNumber('00972501234567'), '972501234567');
  assert.equal(whatsAppNumber('+44 7700 900123'), '447700900123');
  assert.equal(whatsAppNumber('12'), null);
  assert.equal(templateText('שורה\nשנייה\t     רווחים'), 'שורה שנייה   רווחים');
  const payload = whatsAppPayload('972501234567', 'היי', 'yooz_learning', 'he');
  assert.deepEqual(payload.template.components[0].parameters, [{ type: 'text', text: 'היי' }]);
});

test('the API shows a process without internal fields', () => {
  const view = apiProcess({
    _id: 'p1',
    kind: 'remedial',
    status: 'failed_again',
    round: 2,
    activityId: 't1',
    employeeId: 'e1',
    firstScore: 40,
    retest: { questions: [], score: 50 },
    settings: { passMark: 60 },
    topics: [{ topic: 'גובה', correct: 1, total: 3, percent: 33.3, weak: true }, { topic: 'ציוד', correct: 3, total: 3, percent: 100, weak: false }],
    externalId: 'lms-1',
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-02T00:00:00Z'),
    closedAt: null,
  } as unknown as ILearningProcess, 'מבחן בטיחות', { name: 'דנה', email: 'dana@example.com' });
  assert.deepEqual(view.weakTopics, ['גובה']);
  assert.equal(view.retestScore, 50);
  assert.equal(view.worker.email, 'dana@example.com');
  assert.equal(view.externalId, 'lms-1');
  assert.equal('log' in view, false);
});
