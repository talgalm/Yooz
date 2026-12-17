import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { israelDayOfWeek, israelHour } from '../../utils/israelTime';
import { chooseMaterial, topicsInTurn, topicsOf, topicsToPlan, withBrief, type MaterialDoc } from './material';
import { buildOrphaned, planOf, pointsOf, stationsDone, weeklyLearning, writtenLanguage } from './weeklyRunner';
import { newWeeklyMessage } from './messages';
import { dueSlot, isDue, lastSlot, nextPublication, publishTimeFor, shiftSlot, upcomingSlots } from './slots';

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

test('a week topic names the file it came from, so the build stays inside that file', () => {
  const docs = [{ ...doc('a', '2026-11-01', ['הונאות טלפוניות', 'אימות לקוח']), title: 'זיהוי הונאות' }, doc('b', '2026-11-02', ['מזומן'])];
  const material = chooseMaterial({ topic: 'הונאות טלפוניות', language: 'he', docs, since: null, weak: [], past: [] });
  assert.match(material?.prompt ?? '', /מהקובץ "זיהוי הונאות"/);
  assert.match(material?.prompt ?? '', /עוסק גם ב: אימות לקוח\./);
  assert.doesNotMatch(material?.prompt ?? '', /מזומן/);
  const unknown = chooseMaterial({ topic: 'כיבוי אש', language: 'he', docs, since: null, weak: [], past: [] });
  assert.equal(unknown?.prompt, 'פעילות שבועית לעובדי החברה על: כיבוי אש');
});

test('a week set to two topics builds one activity on both', () => {
  const material = chooseMaterial({ topic: 'עבודה בגובה + כיבוי אש', language: 'he', docs: [], since: null, weak: [], past: [] });
  assert.deepEqual(material?.topics, ['עבודה בגובה', 'כיבוי אש']);
  assert.match(material?.prompt ?? '', /עבודה בגובה, כיבוי אש/);
  assert.deepEqual(topicsOf(' C++ + Excel '), ['C++', 'Excel']);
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

test('a week can move to any date and hour in Israel time, and a past one means now', () => {
  const now = new Date('2026-12-03T10:00:00Z');
  assert.equal(publishTimeFor('2026-12-08', 10, now)?.toISOString(), '2026-12-08T08:00:00.000Z');
  assert.equal(publishTimeFor('2026-12-04', 9, now)?.toISOString(), '2026-12-04T07:00:00.000Z');
  assert.equal(publishTimeFor('2027-01-20', 8, now)?.toISOString(), '2027-01-20T06:00:00.000Z');
  assert.equal(publishTimeFor('2026-12-03', 9, now)?.toISOString(), now.toISOString());
  assert.equal(publishTimeFor('2026-11-20', 8, now)?.toISOString(), now.toISOString());
  assert.equal(publishTimeFor('2026-12-08', 24, now), null);
  assert.equal(publishTimeFor('8.12.2026', 10, now), null);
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

test('planning the weeks gives one topic a week, each file spread evenly over the plan, oldest file first on a tie, leaving out topics already covered', () => {
  const docs = [doc('b', '2026-12-02', ['first aid kit', 'calling for help']), doc('a', '2026-12-01', ['harness', 'ladders', 'scaffolds'])];
  const names = (planned: { topic: string }[]) => planned.map((entry) => entry.topic);
  assert.deepEqual(names(topicsToPlan(docs, [], 10)), ['harness', 'first aid kit', 'ladders', 'calling for help', 'scaffolds']);
  assert.deepEqual(names(topicsToPlan(docs, ['ladders', ' first aid kit '], 10)), ['harness', 'calling for help', 'scaffolds']);
  assert.deepEqual(names(topicsToPlan(docs, [], 2)), ['harness', 'first aid kit']);
  assert.deepEqual(topicsToPlan([doc('c', '2026-12-03')], [], 5), [{ topic: 'file c', source: 'file c' }]);
  assert.deepEqual(topicsToPlan(docs, [], 2).map((entry) => entry.source), ['file a', 'file b']);
});

test('a file that gives the department one topic waits for the middle of the plan instead of taking an early week', () => {
  const own = doc('plumbing', '2026-12-03', ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
  const emergency = doc('emergency', '2026-12-02', ['e1', 'e2', 'e3', 'e4', 'e5', 'e6']);
  const electrical = doc('electrical', '2026-12-01', ['shock first aid']);
  const names = topicsToPlan([electrical, emergency, own], [], 20).map((entry) => entry.topic);
  assert.deepEqual(names.slice(0, 6), ['p1', 'e1', 'p2', 'e2', 'p3', 'e3']);
  assert.equal(names.indexOf('shock first aid'), 7);
  assert.equal(names.length, 14);
});

test('weekly activities get remedial learning by default, also for a plan saved before the setting existed', () => {
  const old = planOf({ weeklyPlan: { enabled: true, dayOfWeek: 0, hour: 8, stationCount: 5, language: 'he', notifyWorkers: true } as never }, '');
  assert.deepEqual(old.learning, { enabled: true, passMark: 60, daysUntilRetest: 2 });
  const learning = weeklyLearning({ ...old, learning: { enabled: true, passMark: 80, daysUntilRetest: 1 } }, 'Safety@Site.co.il');
  assert.equal(learning?.enabled, true);
  assert.equal(learning?.passMark, 80);
  assert.equal(learning?.daysUntilRetest, 1);
  assert.equal(learning?.contactEmail, 'safety@site.co.il');
  assert.equal(weeklyLearning({ ...old, learning: { enabled: false, passMark: 80, daysUntilRetest: 2 } }), null);
});

test('a stopped week counts each finished station once, and not the one still open', () => {
  const at = new Date('2026-12-01T08:00:00Z');
  assert.equal(stationsDone([{ itemIndex: 0, completedAt: at }, { itemIndex: 0, completedAt: at }, { itemIndex: 1, completedAt: at }, { itemIndex: 2 }]), 2);
  assert.equal(stationsDone(undefined), 0);
});

test('points count the first score of each station, so a replayed station is not counted twice', () => {
  assert.equal(pointsOf([{ itemIndex: 0, score: 10 }, { itemIndex: 0, score: 30 }, { itemIndex: 1, score: 15 }, { itemIndex: 2 }]), 25);
  assert.equal(pointsOf(undefined), 0);
});

test('the next publication skips a skipped week and takes a week moved earlier', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  const first = new Date('2026-12-13T08:00:00Z');
  const second = new Date('2026-12-20T08:00:00Z');
  assert.equal(nextPublication([first, second], [], now)?.toISOString(), first.toISOString());
  assert.equal(nextPublication([first, second], [{ slot: first, status: 'skipped' }], now)?.toISOString(), second.toISOString());
  const moved = new Date('2026-12-10T09:00:00Z');
  assert.equal(nextPublication([first, second], [{ slot: first, status: 'planned', publishAt: moved }], now)?.toISOString(), moved.toISOString());
  assert.equal(nextPublication([], [], now), null);
});

test('a plan offers several languages: written in Hebrew whenever Hebrew is in, in English only without it', () => {
  assert.equal(writtenLanguage(['he']), 'he');
  assert.equal(writtenLanguage(['he', 'en']), 'he');
  assert.equal(writtenLanguage(['en']), 'en');
  const old = planOf({ weeklyPlan: { enabled: true, dayOfWeek: 0, hour: 8, stationCount: 5, language: 'en', notifyWorkers: true } as never }, '');
  assert.deepEqual(old.languages, ['en']);
  assert.equal(old.language, 'en');
  const both = planOf({ weeklyPlans: [{ audience: 'dept:x', enabled: true, dayOfWeek: 0, hour: 8, stationCount: 5, language: 'en', languages: ['he', 'en'], notifyWorkers: true }] as never }, 'dept:x');
  assert.deepEqual(both.languages, ['he', 'en']);
  assert.equal(both.language, 'he');
  assert.deepEqual(planOf({}, '').languages, ['he']);
});

test('a department keeps its own remedial learning, and one without a setting gets the company default', () => {
  const company = { enabled: true, passMark: 60, daysUntilRetest: 2, hoursUntilRetest: 0 };
  const own = { enabled: false, passMark: 80, daysUntilRetest: 1, hoursUntilRetest: 0 };
  const organization = { learning: company, weeklyPlans: [{ audience: 'dept:a', enabled: true, dayOfWeek: 0, hour: 8, stationCount: 5, language: 'he', notifyWorkers: true, learning: own }] } as never;
  assert.deepEqual(planOf(organization, 'dept:a').learning, own);
  assert.deepEqual(planOf(organization, 'dept:b').learning, company);
});

test('what the company wrote for the plan reaches every weekly request, and an empty note changes nothing', () => {
  assert.equal(withBrief('פעילות שבועית על: גובה', '  שאלות קצרות  ', 'he'), 'פעילות שבועית על: גובה\nמה שהחברה ביקשה לשים לב אליו: שאלות קצרות');
  assert.equal(withBrief('A weekly activity', 'short questions', 'en'), 'A weekly activity\nWhat the company asked to keep in mind: short questions');
  assert.equal(withBrief('פעילות', '   ', 'he'), 'פעילות');
  assert.equal(withBrief('פעילות', undefined, 'he'), 'פעילות');
});

test('a plan for a number of weeks ends on its last week: no slot and no build after it, and no end without a number', () => {
  const enabledAt = new Date('2026-10-14T09:00:00Z');
  const plan = { ...SUNDAY_8, weeks: 3, enabledAt };
  const end = lastSlot(plan);
  assert.deepEqual(upcomingSlots(plan, enabledAt, 10).map((s) => s.getTime()), upcomingSlots(SUNDAY_8, enabledAt, 3).map((s) => s.getTime()));
  assert.equal(end?.getTime(), upcomingSlots(SUNDAY_8, enabledAt, 3)[2].getTime());
  assert.equal(dueSlot(plan, end!)?.getTime(), end!.getTime());
  const weekAfter = new Date(end!.getTime() + 7 * 24 * 3600 * 1000);
  assert.equal(dueSlot(plan, weekAfter), null);
  assert.equal(dueSlot({ ...SUNDAY_8, enabledAt }, weekAfter)?.getTime(), weekAfter.getTime());
  assert.equal(lastSlot({ ...SUNDAY_8, weeks: null, enabledAt }), null);
});

test('a build whose own agent request already failed is released at once, a running one waits for the stale limit', () => {
  const stale = new Date('2026-12-10T12:00:00Z');
  const startedAt = new Date('2026-12-10T12:30:00Z');
  const dead = new Types.ObjectId();
  const earlierAttempt = new Types.ObjectId();
  const running = new Types.ObjectId();
  const failed = new Map([[String(dead), new Date('2026-12-10T12:30:05Z')], [String(earlierAttempt), new Date('2026-12-10T12:10:00Z')]]);
  assert.equal(buildOrphaned({ requestId: dead, startedAt }, failed, stale), true);
  assert.equal(buildOrphaned({ requestId: earlierAttempt, startedAt }, failed, stale), false);
  assert.equal(buildOrphaned({ requestId: running, startedAt }, failed, stale), false);
  assert.equal(buildOrphaned({ startedAt }, failed, stale), false);
  assert.equal(buildOrphaned({ requestId: running, startedAt: new Date('2026-12-10T11:00:00Z') }, failed, stale), true);
});
