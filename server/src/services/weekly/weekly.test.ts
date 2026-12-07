import { test } from 'node:test';
import assert from 'node:assert/strict';
import { israelDayOfWeek, israelHour } from '../../utils/israelTime';
import { chooseMaterial, topicsInTurn, topicsToPlan, type MaterialDoc } from './material';
import { planOf, weeklyLearning } from './weeklyRunner';
import { newWeeklyMessage } from './messages';
import { dueSlot, isDue, publishTimeFor, shiftSlot, upcomingSlots } from './slots';

const SUNDAY_8 = { dayOfWeek: 0, hour: 8 };

function doc(id: string, createdAt: string, topics: string[] = []): MaterialDoc {
  return { _id: id, title: `file ${id}`, topics, createdAt: new Date(createdAt) };
}

test('upcoming slots are the plan day and hour in Israel, in order, after now', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  const slots = upcomingSlots(SUNDAY_8, now, 3);
  assert.equal(slots.length, 3);
  for (const slot of slots) {
    assert.equal(israelDayOfWeek(slot), 0);
    assert.equal(israelHour(slot), 8);
    assert.ok(slot > now);
  }
  assert.equal(slots[1].getTime() - slots[0].getTime(), 7 * 24 * 3600 * 1000);
});

test('the hour stays 8:00 in Israel across the switch back from summer time', () => {
  const slots = upcomingSlots(SUNDAY_8, new Date('2026-10-15T12:00:00Z'), 4);
  assert.deepEqual(slots.map((s) => israelHour(s)), [8, 8, 8, 8]);
});

test('a slot is due during its hour and for half a day after, never before the plan was turned on', () => {
  const slot = upcomingSlots(SUNDAY_8, new Date('2026-12-01T10:00:00Z'), 1)[0];
  assert.equal(dueSlot(SUNDAY_8, new Date(slot.getTime() + 60_000))?.getTime(), slot.getTime());
  assert.equal(dueSlot(SUNDAY_8, new Date(slot.getTime() + 11 * 3600_000))?.getTime(), slot.getTime());
  assert.equal(dueSlot(SUNDAY_8, new Date(slot.getTime() + 13 * 3600_000)), null);
  assert.equal(dueSlot(SUNDAY_8, new Date(slot.getTime() - 60_000)), null);
  assert.equal(dueSlot({ ...SUNDAY_8, enabledAt: new Date(slot.getTime() + 1000) }, new Date(slot.getTime() + 60_000)), null);
});

test('moving the plan to another day keeps each planned week in the same week', () => {
  const slot = upcomingSlots(SUNDAY_8, new Date('2026-12-01T10:00:00Z'), 1)[0];
  const moved = shiftSlot(slot, { dayOfWeek: 2, hour: 17 });
  assert.equal(israelDayOfWeek(moved), 2);
  assert.equal(israelHour(moved), 17);
  assert.ok(Math.abs(moved.getTime() - slot.getTime()) < 4 * 24 * 3600 * 1000);
});

test('a topic set for the week wins over everything else', () => {
  const material = chooseMaterial({ topic: ' עבודה בגובה ', language: 'he', docs: [doc('a', '2026-11-01')], since: null, weak: [{ topic: 'x', count: 3 }], past: [] });
  assert.equal(material?.source, 'topic');
  assert.deepEqual(material?.topics, ['עבודה בגובה']);
  assert.deepEqual(material?.documentIds, []);
});

test('new files come first, oldest first, three a week, and the rest wait for next week', () => {
  const docs = [doc('d', '2026-11-04', ['t4']), doc('a', '2026-11-01', ['t1']), doc('c', '2026-11-03', ['t3']), doc('b', '2026-11-02', ['t1', 't2']), doc('old', '2026-10-01')];
  const material = chooseMaterial({ language: 'he', docs, since: new Date('2026-10-15'), weak: [], past: [] });
  assert.equal(material?.source, 'new_files');
  assert.deepEqual(material?.documentIds, ['a', 'b', 'c']);
  assert.deepEqual(material?.topics, ['t1', 't2', 't3']);
  assert.equal(material?.materialUpTo?.toISOString(), new Date('2026-11-03').toISOString());
  const next = chooseMaterial({ language: 'he', docs, since: material!.materialUpTo!, weak: [], past: [] });
  assert.deepEqual(next?.documentIds, ['d']);
});

test('without new files, the topics workers got wrong, leaving out those of the last two weeks', () => {
  const material = chooseMaterial({
    language: 'he',
    docs: [doc('a', '2026-10-01', ['t1'])],
    since: new Date('2026-10-02'),
    weak: [{ topic: 'גובה', count: 5 }, { topic: 'קסדה', count: 2 }, { topic: 'דיווח', count: 4 }],
    past: [{ slot: new Date('2026-11-29'), topics: ['גובה'] }],
  });
  assert.equal(material?.source, 'gaps');
  assert.equal(material?.mode, 'gaps');
  assert.deepEqual(material?.topics, ['דיווח', 'קסדה']);
});

test('then a topic from the files that has not come up yet, or came up longest ago', () => {
  const material = chooseMaterial({
    language: 'en',
    docs: [doc('a', '2026-10-01', ['t1', 't2']), doc('b', '2026-10-02', ['t3'])],
    since: new Date('2026-10-05'),
    weak: [],
    past: [{ slot: new Date('2026-11-22'), topics: ['t1'] }, { slot: new Date('2026-11-29'), topics: ['t3'] }],
  });
  assert.equal(material?.source, 'bank');
  assert.deepEqual(material?.topics, ['t2', 't1']);
});

test('nothing to build from gives no material', () => {
  assert.equal(chooseMaterial({ language: 'he', docs: [], since: null, weak: [], past: [] }), null);
});

test('the worker email names the activity and links to the personal area', () => {
  const message = newWeeklyMessage({ language: 'he', workerName: 'מאיה', organization: 'חברת בנייה', activityName: 'בטיחות בגובה', url: 'https://yooz.test/my' });
  assert.match(message.subject, /בטיחות בגובה/);
  assert.match(message.html, /https:\/\/yooz\.test\/my/);
  assert.equal(message.dir, 'rtl');
});

test('a week can move to any future hour within a week of its slot, in Israel time', () => {
  const slot = new Date('2026-12-06T06:00:00Z');
  const now = new Date('2026-12-03T10:00:00Z');
  assert.equal(publishTimeFor(slot, '2026-12-08', 10, now)?.toISOString(), '2026-12-08T08:00:00.000Z');
  assert.equal(publishTimeFor(slot, '2026-12-04', 9, now)?.toISOString(), '2026-12-04T07:00:00.000Z');
  assert.equal(publishTimeFor(slot, '2026-12-03', 9, now), null);
  assert.equal(publishTimeFor(slot, '2026-12-13', 8, now), null);
  assert.equal(publishTimeFor(slot, '2026-12-08', 24, now), null);
  assert.equal(publishTimeFor(slot, '8.12.2026', 10, now), null);
});

test('a moved week is due from its hour until the late limit', () => {
  const at = new Date('2026-12-08T08:00:00Z');
  assert.equal(isDue(at, new Date('2026-12-08T07:59:00Z')), false);
  assert.equal(isDue(at, new Date('2026-12-08T08:00:00Z')), true);
  assert.equal(isDue(at, new Date('2026-12-08T19:00:00Z')), true);
  assert.equal(isDue(at, new Date('2026-12-08T21:00:00Z')), false);
});

test('new files share the week topics in turn, so a big file is not crowded out by the one uploaded before it', () => {
  const docs = [doc('procedure', '2026-11-01', ['a1', 'a2', 'a3', 'a4', 'a5']), doc('regulations', '2026-11-02', ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'])];
  const material = chooseMaterial({ language: 'he', docs, since: new Date('2026-10-15'), weak: [], past: [] });
  assert.deepEqual(material?.topics, ['a1', 'r1', 'a2', 'r2', 'a3', 'r3']);
  assert.deepEqual(topicsInTurn([['x1', 'x2', 'x3', 'x4'], ['y1', 'y2', 'y3'], ['z1']], 6), ['x1', 'y1', 'z1', 'x2', 'y2', 'x3']);
  assert.deepEqual(topicsInTurn([['t1', 't2'], ['t1', 't2', 't3'], []], 6), ['t1', 't2', 't3']);
  assert.deepEqual(topicsInTurn([[' גובה ', ''], ['גובה']], 6), ['גובה']);
});

test('planning the weeks gives one topic a week, the files in turn, oldest file first, leaving out topics already covered', () => {
  const docs = [doc('b', '2026-12-02', ['first aid kit', 'calling for help']), doc('a', '2026-12-01', ['harness', 'ladders', 'scaffolds'])];
  assert.deepEqual(topicsToPlan(docs, [], 10), ['harness', 'first aid kit', 'ladders', 'calling for help', 'scaffolds']);
  assert.deepEqual(topicsToPlan(docs, ['ladders', ' first aid kit '], 10), ['harness', 'calling for help', 'scaffolds']);
  assert.deepEqual(topicsToPlan(docs, [], 2), ['harness', 'first aid kit']);
  assert.deepEqual(topicsToPlan([doc('c', '2026-12-03')], [], 5), ['file c']);
});

test('weekly activities get remedial learning by default, also for a plan saved before the setting existed', () => {
  const old = planOf({ weeklyPlan: { enabled: true, dayOfWeek: 0, hour: 8, stationCount: 5, language: 'he', notifyWorkers: true } as never });
  assert.deepEqual(old.learning, { enabled: true, passMark: 60 });
  const learning = weeklyLearning({ ...old, learning: { enabled: true, passMark: 80 } }, 'Safety@Site.co.il');
  assert.equal(learning?.enabled, true);
  assert.equal(learning?.passMark, 80);
  assert.equal(learning?.contactEmail, 'safety@site.co.il');
  assert.equal(weeklyLearning({ ...old, learning: { enabled: false, passMark: 80 } }), null);
});
