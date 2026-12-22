import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { parseTopicChanges, siteUse } from './topicEdits';

const site = [new Types.ObjectId(), new Types.ObjectId()];
const elsewhere = new Types.ObjectId();
const siteIds = site.map(String);
const doc = {
  topics: ['Safety', 'Ladders', 'Fire'],
  departmentTopics: [
    { departmentId: site[0], topic: 'Safety', by: 'ai' as const },
    { departmentId: site[1], topic: 'Ladders', by: 'manual' as const },
    { departmentId: elsewhere, topic: 'Fire', by: 'ai' as const },
  ],
};

test('unticking a file on a site parks its topics for the site, and other sites keep theirs', () => {
  const off = siteUse(doc, siteIds, false);
  assert.ok(off);
  assert.deepEqual(off.departmentTopics.map((e) => e.topic), ['Fire']);
  assert.deepEqual(off.parkedTopics.map((e) => [String(e.departmentId), e.topic, e.by]), [[siteIds[0], 'Safety', 'ai'], [siteIds[1], 'Ladders', 'manual']]);
});

test('ticking it again brings the same topics back, also after leaving the page', () => {
  const off = siteUse(doc, siteIds, false);
  assert.ok(off);
  const on = siteUse({ topics: doc.topics, ...off }, siteIds, true);
  assert.ok(on);
  assert.deepEqual(on.departmentTopics.map((e) => e.topic).sort(), ['Fire', 'Ladders', 'Safety']);
  assert.deepEqual(on.parkedTopics, []);
});

test('nothing to move means nothing to write, and a topic no longer in the file is not restored', () => {
  assert.equal(siteUse(doc, siteIds, true), null);
  const parked = { topics: ['Safety'], departmentTopics: [], parkedTopics: [{ departmentId: site[0], topic: 'Gone', by: 'ai' as const }, { departmentId: site[1], topic: 'Safety', by: 'ai' as const }] };
  assert.deepEqual(siteUse(parked, siteIds, true)?.departmentTopics.map((e) => e.topic), ['Safety']);
});

test('topic changes are read as additions and removals, never as a whole list', () => {
  const id = String(new Types.ObjectId());
  assert.deepEqual(parseTopicChanges({ add: [{ documentId: id, topic: ' Fire ' }] }), { add: [{ documentId: id, topic: 'Fire' }], remove: [] });
  assert.deepEqual(parseTopicChanges({ remove: [{ documentId: 'nope', topic: 'Fire' }] }), { add: [], remove: [] });
  assert.equal(parseTopicChanges({ topics: [] }), null);
  assert.equal(parseTopicChanges({ add: 'Fire' }), null);
});
