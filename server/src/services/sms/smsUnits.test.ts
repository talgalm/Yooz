import test from 'node:test';
import assert from 'node:assert/strict';
import { firstInOneUnit, smsUnits } from './smsUnits';

test('a Hebrew SMS is one unit up to 70 characters and 67 a unit after that', () => {
  assert.equal(smsUnits('א'.repeat(70)), 1);
  assert.equal(smsUnits('א'.repeat(71)), 2);
  assert.equal(smsUnits('א'.repeat(134)), 2);
  assert.equal(smsUnits('א'.repeat(135)), 3);
});

test('a plain English SMS is one unit up to 160 characters, and one Hebrew letter makes it Unicode', () => {
  assert.equal(smsUnits('a'.repeat(160)), 1);
  assert.equal(smsUnits('a'.repeat(161)), 2);
  assert.equal(smsUnits(`${'a'.repeat(69)}א`), 1);
  assert.equal(smsUnits(`${'a'.repeat(70)}א`), 2);
  assert.equal(smsUnits('{'.repeat(80)), 1);
  assert.equal(smsUnits('{'.repeat(81)), 2);
});

test('the first text that fits in one unit is picked, else the last one', () => {
  assert.equal(firstInOneUnit(['א'.repeat(71), 'short']), 'short');
  assert.equal(firstInOneUnit(['fits', 'also fits']), 'fits');
  assert.equal(firstInOneUnit(['א'.repeat(71), 'א'.repeat(80)]), 'א'.repeat(80));
});
