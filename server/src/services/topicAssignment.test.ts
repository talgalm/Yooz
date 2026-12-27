import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { bankFilterFor, departmentsOf, parseOwners, parsePicks, sharedTopics, topicsFor } from './topicAssignment';

const electric = new Types.ObjectId();
const plumbing = new Types.ObjectId();

const doc = {
  topics: ['Ladders', 'Live wires', 'Pipes'],
  departmentTopics: [
    { departmentId: electric, topic: 'Ladders' },
    { departmentId: electric, topic: 'Live wires' },
    { departmentId: plumbing, topic: 'Pipes' },
  ],
};

test('a department sees only the topics assigned to it, in the document order', () => {
  assert.deepEqual(topicsFor(doc, `dept:${electric}`), ['Ladders', 'Live wires']);
  assert.deepEqual(topicsFor(doc, `dept:${plumbing}`), ['Pipes']);
  assert.deepEqual(topicsFor(doc, `dept:${new Types.ObjectId()}`), []);
});

test('the whole company and a site see every topic', () => {
  assert.deepEqual(topicsFor(doc, ''), doc.topics);
  assert.deepEqual(topicsFor(doc, `site:${new Types.ObjectId()}`), doc.topics);
});

test('the bank filter narrows only for a department', () => {
  assert.deepEqual(bankFilterFor(''), {});
  assert.deepEqual(bankFilterFor('dept:nonsense'), {});
  assert.equal(String((bankFilterFor(`dept:${electric}`) as Record<string, unknown>)['departmentTopics.departmentId']), String(electric));
});

test('parsePicks keeps known keys and valid topic numbers only', () => {
  const text = JSON.stringify({ departments: [{ key: 'D1', topics: [1, 3, 3, 9, 0, 1.5] }, { key: 'D7', topics: [1] }, { key: 'D2', topics: 'x' }] });
  const picks = parsePicks(text, ['D1', 'D2'], 3);
  assert.deepEqual(picks.get('D1'), [1, 3]);
  assert.equal(picks.has('D2'), false);
  assert.equal(picks.has('D7'), false);
  assert.equal(parsePicks('not json', ['D1'], 3).size, 0);
});

test('a key written with the name of its department is read as the key alone', () => {
  const keys = ['D1', 'D2', 'D10'];
  assert.deepEqual([...parseOwners(JSON.stringify({ writtenFor: ['D1: סניף חיפה - מעדנייה וקצבייה', 'D10 - Haifa', 'D11: Eilat'] }), keys)], ['D1', 'D10']);
  assert.deepEqual([...parsePicks(JSON.stringify({ departments: [{ key: 'D2: Haifa - Deli', topics: [2] }] }), keys, 3)], [['D2', [2]]]);
});

test('a file goes only to the departments it is written for, never to one the AI merely gave topics to', () => {
  const text = JSON.stringify({ writtenFor: [' D2 ', 'D9', 7], departments: [{ key: 'D1', topics: [2] }, { key: 'D2', topics: [1] }] });
  assert.deepEqual([...parseOwners(text, ['D1', 'D2'])], ['D2']);
  assert.equal(parseOwners(JSON.stringify({ departments: [{ key: 'D1', topics: [1] }] }), ['D1']).size, 0);
  assert.equal(parseOwners('not json', ['D1']).size, 0);
});

test('departmentsOf lists every department with its site', () => {
  const site = { _id: new Types.ObjectId(), name: 'North', departments: [{ _id: electric, name: 'Electric' }] };
  assert.deepEqual(departmentsOf({ sites: [site] }), [{ id: String(electric), name: 'Electric', site: 'North' }]);
  assert.deepEqual(departmentsOf({ sites: [] }), []);
});

test('a department the AI left empty falls back to the topics most departments share, or to every topic', () => {
  const pool = [
    { documentId: 'a', topic: 'Safety', departments: 3 },
    { documentId: 'a', topic: 'Live wires', departments: 1 },
    { documentId: 'b', topic: 'Fire', departments: 3 },
  ];
  assert.deepEqual(sharedTopics(pool).map((entry) => entry.topic), ['Safety', 'Fire']);
  const untouched = pool.map((entry) => ({ ...entry, departments: 0 }));
  assert.deepEqual(sharedTopics(untouched), untouched);
});
