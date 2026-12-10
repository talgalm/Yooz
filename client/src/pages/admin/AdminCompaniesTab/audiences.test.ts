import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audienceGroups, audienceLabel, filesFor, hasStructure, parentAudience, placementLabel, WHOLE_COMPANY } from './audiences';

const labels = { whole: 'כל החברה' };
const company = {
  sites: [
    { _id: 's1', name: 'חיפה', departments: [{ _id: 'd1', name: 'גבס' }, { _id: 'd2', name: 'חשמל' }] },
    { _id: 's2', name: 'אילת', departments: [] },
  ],
};

test('the audiences are every site on its own and each of its departments', () => {
  const groups = audienceGroups(company);
  assert.deepEqual(groups.map((g) => g.site), ['חיפה', 'אילת']);
  assert.deepEqual(groups[0].options.map((o) => o.value), ['site:s1', 'dept:d1', 'dept:d2']);
  assert.deepEqual(groups[0].options.map((o) => o.label), ['חיפה', 'חיפה - גבס', 'חיפה - חשמל']);
  assert.equal(hasStructure(company), true);
  assert.equal(hasStructure({}), false);
});

test('an audience reads as its name, and an unknown one falls back to the whole company', () => {
  assert.equal(audienceLabel(company, 'dept:d2', labels), 'חיפה - חשמל');
  assert.equal(audienceLabel(company, WHOLE_COMPANY, labels), 'כל החברה');
  assert.equal(audienceLabel(company, 'dept:gone', labels), 'כל החברה');
  assert.equal(placementLabel(company, 's1', 'd1'), 'חיפה - גבס');
  assert.equal(placementLabel(company, 's2', null), 'אילת');
  assert.equal(placementLabel(company, null, null), null);
});

test('a department sees its own files and the general files of its site it was not hidden from', () => {
  const documents = [
    { _id: 'general', audience: 'site:s1' },
    { _id: 'hidden', audience: 'site:s1', hiddenIn: ['dept:d1'] },
    { _id: 'own', audience: 'dept:d1' },
    { _id: 'neighbour', audience: 'dept:d2' },
    { _id: 'elsewhere', audience: 'site:s2' },
  ];
  assert.equal(parentAudience(company, 'dept:d2'), 'site:s1');
  assert.equal(parentAudience(company, 'site:s1'), null);
  assert.deepEqual(filesFor(documents, company, 'dept:d1').map((d) => d._id), ['general', 'own']);
  assert.deepEqual(filesFor(documents, company, 'dept:d2').map((d) => d._id), ['general', 'hidden', 'neighbour']);
  assert.deepEqual(filesFor(documents, company, 'site:s1').map((d) => d._id), ['general', 'hidden']);
});
