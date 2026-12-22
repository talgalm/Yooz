import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assigningTopics, audienceGroups, audienceLabel, filesFor, hasStructure, parentAudience, placementLabel, WHOLE_COMPANY } from './audiences';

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

const pick = (departmentId: string, topic: string) => ({ departmentId, topic, by: 'ai' as const });

test('a department sees only the files with topics assigned to it, narrowed to those topics; a site sees the union of its departments', () => {
  const documents = [
    { _id: 'shared', topics: ['גובה', 'חירום'], departmentTopics: [pick('d1', 'גובה'), pick('d2', 'גובה'), pick('d2', 'חירום')] },
    { _id: 'gypsum', topics: ['לוחות'], departmentTopics: [pick('d1', 'לוחות')] },
    { _id: 'none', topics: ['מנופים'], departmentTopics: [] },
  ];
  assert.equal(parentAudience(company, 'dept:d2'), 'site:s1');
  assert.deepEqual(filesFor(documents, company, 'dept:d1').map((d) => [d._id, d.topics]), [['shared', ['גובה']], ['gypsum', ['לוחות']]]);
  assert.deepEqual(filesFor(documents, company, 'dept:d2').map((d) => [d._id, d.topics]), [['shared', ['גובה', 'חירום']]]);
  assert.deepEqual(filesFor(documents, company, 'site:s1').map((d) => d._id), ['shared', 'gypsum']);
  assert.deepEqual(filesFor(documents, company, 'site:s2'), []);
  assert.equal(filesFor(documents, company, WHOLE_COMPANY).length, 3);
});

test('topics are still being assigned while a ready file has not been placed in one of the departments', () => {
  const placed = { status: 'ready', topics: ['גובה'], assignedDepartments: ['d1'] };
  assert.equal(assigningTopics([placed], ['d1']), false);
  assert.equal(assigningTopics([placed], ['d1', 'd2']), true);
  assert.equal(assigningTopics([{ ...placed, status: 'processing', assignedDepartments: [] }], ['d1']), false);
});
