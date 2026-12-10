import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMAIL_PATTERN, loginOf, orgMark, passwordStrength, phoneOf } from './accessRules';

test('the organization mark keeps an abbreviation whole and otherwise takes the first letter', () => {
  assert.equal(orgMark('א.ב. בנייה ותשתיות'), 'אב');
  assert.equal(orgMark('חברת בנייה לדוגמה'), 'ח');
  assert.equal(orgMark('  Acme Builders'), 'A');
});

test('password strength grows with length and with kinds of characters', () => {
  assert.equal(passwordStrength(''), 0);
  assert.equal(passwordStrength('abc123'), 1);
  assert.equal(passwordStrength('abcdefgh'), 2);
  assert.equal(passwordStrength('safety123'), 3);
  assert.equal(passwordStrength('abcdefghijkl'), 3);
  assert.equal(passwordStrength('Safety-2026!'), 4);
});

test('the email check matches the server rule', () => {
  assert.ok(EMAIL_PATTERN.test('ron.alon@example.com'));
  assert.ok(!EMAIL_PATTERN.test('ron.alon'));
  assert.ok(!EMAIL_PATTERN.test('ron @example.com'));
});

test('a phone login is normalized the way the server stores it', () => {
  assert.equal(phoneOf('050-123-4567'), '0501234567');
  assert.equal(phoneOf('+972 50 123 4567'), '0501234567');
  assert.equal(phoneOf('03-1234567'), '031234567');
  assert.equal(phoneOf('12345'), null);
  assert.equal(phoneOf('ron@example.com'), null);
  assert.equal(loginOf(' Ron@Example.com '), 'ron@example.com');
  assert.equal(loginOf('0501234567'), '0501234567');
  assert.equal(loginOf('ron'), null);
});
