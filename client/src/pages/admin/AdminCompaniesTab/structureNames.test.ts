import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duplicateUnitName } from './structureNames';

test('two groups with the same name, ignoring case and spaces, are caught', () => {
  assert.equal(duplicateUnitName([{ name: 'Haifa', departments: [] }, { name: 'HAIFA ', departments: [] }]), 'HAIFA');
});

test('two departments of one group with the same name are caught, across groups they are fine', () => {
  assert.equal(duplicateUnitName([{ name: 'Haifa', departments: [{ name: 'גבס' }, { name: ' גבס' }] }]), 'גבס');
  assert.equal(duplicateUnitName([{ name: 'Haifa', departments: [{ name: 'גבס' }] }, { name: 'Eilat', departments: [{ name: 'גבס' }] }]), null);
});

test('names still being typed do not count as duplicates', () => {
  assert.equal(duplicateUnitName([{ name: '', departments: [] }, { name: '', departments: [] }]), null);
});
