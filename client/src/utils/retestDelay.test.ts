import { test } from 'node:test';
import assert from 'node:assert/strict';
import { delayAmount, delayPatch, delayTooShort, delayUnitOf, retestDelayMinutes, shownDelayUnit } from './retestDelay';

test('settings that arrive after the form opened show in their own unit', () => {
  assert.equal(shownDelayUnit(null, { daysUntilRetest: 0, hoursUntilRetest: 4 }), 'hours');
  assert.equal(shownDelayUnit('days', { daysUntilRetest: 0, hoursUntilRetest: 4 }), 'hours');
  assert.equal(shownDelayUnit('minutes', { daysUntilRetest: 2, hoursUntilRetest: 0 }), 'days');
});

test('a unit the admin picked stays while it can show the delay', () => {
  assert.equal(shownDelayUnit('minutes', { daysUntilRetest: 0, hoursUntilRetest: 1 }), 'minutes');
  assert.equal(shownDelayUnit('hours', { daysUntilRetest: 0, hoursUntilRetest: 0 }), 'hours');
  assert.equal(shownDelayUnit('hours', { daysUntilRetest: 0, hoursUntilRetest: 0.5 }), 'minutes');
});

test('a delay of 4 hours reads as 4 hours, not as 0 days', () => {
  const delay = { daysUntilRetest: 0, hoursUntilRetest: 4 };
  assert.equal(delayUnitOf(delay.hoursUntilRetest), 'hours');
  assert.equal(delayAmount(delay, 'hours'), 4);
  assert.equal(retestDelayMinutes(delay), 240);
});

test('minutes are kept as a fraction of an hour and read back whole', () => {
  const patch = delayPatch('minutes', 30);
  assert.deepEqual(patch, { daysUntilRetest: 0, hoursUntilRetest: 0.5 });
  assert.equal(delayUnitOf(patch.hoursUntilRetest), 'minutes');
  assert.equal(delayAmount(patch, 'minutes'), 30);
});

test('days clear the hours, and hours clear the days', () => {
  assert.deepEqual(delayPatch('days', 2), { daysUntilRetest: 2, hoursUntilRetest: 0 });
  assert.deepEqual(delayPatch('hours', 48), { daysUntilRetest: 0, hoursUntilRetest: 48 });
  assert.equal(retestDelayMinutes({ daysUntilRetest: 2, hoursUntilRetest: 0 }), 2880);
});

test('a retest a minute or two after the lesson is too short, right after the lesson is a choice', () => {
  assert.equal(delayTooShort({ daysUntilRetest: 0, hoursUntilRetest: 2 / 60 }), true);
  assert.equal(delayTooShort({ daysUntilRetest: 0, hoursUntilRetest: 5 / 60 }), false);
  assert.equal(delayTooShort({ daysUntilRetest: 0, hoursUntilRetest: 0 }), false);
});
