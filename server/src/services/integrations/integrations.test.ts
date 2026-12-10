import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashApiKey, newApiKey, newWebhookSecret, parseApiKey, sameHash, signPayload, validWebhookUrl } from './apiKeys';
import { apiProcess } from './apiViews';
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
