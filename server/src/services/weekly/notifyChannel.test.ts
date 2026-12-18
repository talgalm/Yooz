import test from 'node:test';
import assert from 'node:assert/strict';
import { notifyChannelOf } from './notifyChannel';

test('a worker is told about a new activity the way it is actually sent', () => {
  assert.equal(notifyChannelOf({ email: 'a@x.com', phone: '0541234567' }), 'email');
  assert.equal(notifyChannelOf({ username: 'a@x.com' }), 'email');
  assert.equal(notifyChannelOf({ username: '0541234567', phone: '0541234567' }), 'sms');
  assert.equal(notifyChannelOf({ username: '0541234567' }), null);
  assert.equal(notifyChannelOf({}), null);
});
