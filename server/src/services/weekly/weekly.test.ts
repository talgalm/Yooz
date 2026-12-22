import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { israelDayOfWeek, israelHour } from '../../utils/israelTime';
import { chooseMaterial, TOPIC_MAX, topicsInTurn, topicsOf, topicsToPlan, unitMaterialDoc, weekTopic, withBrief, type MaterialDoc } from './material';
import { DEFAULT_WEEKS, MAX_WEEKS, planOf, pointsOf, preparationLease, scheduleState, scheduleUrl, stationsDone, unitDepartments, weeklyLearning, writtenLanguage } from './weeklyRunner';
import { leaseExpired } from '../leases';
import { newWeeklyMessage, weeklyFailedMessage } from './messages';
import { BUILD_ATTEMPTS, dueSlot, isDue, lastSlot, nextPublication, publishDays, publishTimeFor, reslotWeeks, retryAtFor, shiftSlot, upcomingSlots } from './slots';

const SUNDAY_8 = { daysOfWeek: [0], hour: 8 };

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
  const moved = shiftSlot(slot, { daysOfWeek: [2], hour: 17 });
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

test('a preparation is recovered by its own lease, not by how long it has been running', () => {
  const now = new Date('2026-12-10T12:30:00Z');
  const startedLongAgo = new Date('2026-12-10T09:00:00Z');
  const alive = { prepare: { leaseUntil: new Date('2026-12-10T12:31:00Z'), startedAt: startedLongAgo }, updatedAt: startedLongAgo };
  const dead = { prepare: { leaseUntil: new Date('2026-12-10T12:29:00Z'), startedAt: startedLongAgo }, updatedAt: new Date('2026-12-10T12:29:50Z') };
  assert.equal(leaseExpired(preparationLease(alive), now), false);
  assert.equal(leaseExpired(preparationLease(dead), now), true);
  assert.equal(leaseExpired(preparationLease({ prepare: {}, updatedAt: new Date('2026-12-10T12:29:30Z') }), now), false);
  assert.equal(leaseExpired(preparationLease({ prepare: {}, updatedAt: startedLongAgo }), now), true);
});

test('moving the plan from Sunday to Thursday on a Friday keeps every coming week, each in the next free Thursday', () => {
  const now = new Date('2026-12-18T10:00:00Z');
  const sundays = upcomingSlots(SUNDAY_8, now, 2);
  const thursday = { daysOfWeek: [4], hour: 8 };
  const placed = reslotWeeks(sundays.map((slot, index) => ({ id: `w${index}`, slot })), thursday, now, []);
  const first = placed.get('w0');
  const second = placed.get('w1');
  assert.ok(first && second);
  assert.ok(first > now);
  assert.equal(israelDayOfWeek(first), 4);
  assert.equal(israelHour(first), 8);
  assert.equal(second.getTime() - first.getTime(), 7 * 24 * 3600 * 1000);
  const taken = reslotWeeks([{ id: 'w0', slot: sundays[0] }], thursday, now, [first]);
  assert.equal(taken.get('w0')?.getTime(), second.getTime());
  const ended = reslotWeeks([{ id: 'w0', slot: sundays[1] }], { ...thursday, weeks: 1, enabledAt: now }, now, [first]);
  assert.equal(ended.get('w0'), null);
});

test('a failed build is retried after 10 and then 30 minutes while the week is current, and no more after three attempts', () => {
  const due = new Date('2026-12-13T06:00:00Z');
  const now = new Date('2026-12-13T06:05:00Z');
  assert.equal(retryAtFor(1, due, now)?.toISOString(), '2026-12-13T06:15:00.000Z');
  assert.equal(retryAtFor(2, due, now)?.toISOString(), '2026-12-13T06:35:00.000Z');
  assert.equal(retryAtFor(BUILD_ATTEMPTS, due, now), null);
  assert.equal(retryAtFor(1, due, new Date('2026-12-13T17:55:00Z')), null);
  assert.equal(retryAtFor(1, due, now, true)?.toISOString(), now.toISOString());
});

test('the department own files lead the plan, so week 1 differs between departments that share a fire file', () => {
  const production = ['production'];
  const departments = 3;
  const entries = (departmentIds: string[], topics: string[]) => departmentIds.flatMap((departmentId) => topics.map((topic) => ({ departmentId, topic })));
  const injection = { _id: 'inj', title: 'מכונות הזרקה', topics: ['i1', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7'], createdAt: new Date('2026-12-03') };
  const fire = { _id: 'fire', title: 'שריפות', topics: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'], createdAt: new Date('2026-12-01') };
  const docs = [
    unitMaterialDoc({ ...injection, departmentTopics: entries(['production'], injection.topics) }, production, departments),
    unitMaterialDoc({ ...fire, departmentTopics: entries(['production', 'maintenance', 'quality'], fire.topics) }, production, departments),
  ];
  assert.deepEqual(docs.map((d) => [d.own, d.reach]), [[true, 1], [false, 3]]);
  const names = topicsToPlan(docs, [], 4).map((entry) => entry.topic);
  assert.deepEqual(names, ['i1', 'f1', 'i2', 'f2']);
  const maintenance = topicsToPlan([unitMaterialDoc({ ...fire, departmentTopics: entries(['production', 'maintenance', 'quality'], fire.topics) }, ['maintenance'], departments)], [], 1);
  assert.deepEqual(maintenance.map((entry) => entry.topic), ['f1']);
});

test('a unit reads only the topics of its departments: a site the union of its own, a site with no departments the whole bank', () => {
  const company = { sites: [{ _id: new Types.ObjectId(), name: 'אתר', departments: [{ _id: new Types.ObjectId(), name: 'גבס' }, { _id: new Types.ObjectId(), name: 'חשמל' }] }, { _id: new Types.ObjectId(), name: 'משרד', departments: [] }] } as never as Parameters<typeof unitDepartments>[0];
  const [site, office] = company.sites!;
  const [drywall, electric] = site.departments.map((d) => String(d._id));
  assert.deepEqual(unitDepartments(company, `site:${site._id}`), [drywall, electric]);
  assert.deepEqual(unitDepartments(company, `dept:${electric}`), [electric]);
  assert.equal(unitDepartments(company, `site:${office._id}`), null);
  assert.equal(unitDepartments(company, ''), null);
  const doc = { _id: 'd', title: 'נוהל', topics: ['a', 'b', 'c'], departmentTopics: [{ departmentId: drywall, topic: 'a' }, { departmentId: electric, topic: 'b' }], createdAt: new Date('2026-12-01') };
  assert.deepEqual(unitMaterialDoc(doc, [drywall, electric], 2).topics, ['a', 'b']);
  assert.deepEqual(unitMaterialDoc(doc, [drywall], 2).topics, ['a']);
  assert.deepEqual(unitMaterialDoc(doc, null, 2).topics, ['a', 'b', 'c']);
});

test('two topics of a week are each kept up to the limit, so the second one is never cut by the first', () => {
  const long = 'א'.repeat(150);
  const second = 'עבודה בגובה';
  assert.equal(weekTopic(`${long} + ${second}`), `${long} + ${second}`);
  assert.equal(weekTopic(`${'ב'.repeat(TOPIC_MAX + 50)} + ${second}`), `${'ב'.repeat(TOPIC_MAX)} + ${second}`);
  assert.equal(weekTopic('   '), '');
});

test('a schedule is none, paused, active or ended, and the failure email links to the unit schedule', () => {
  const plan = { enabled: true, daysOfWeek: [0], hour: 8, stationCount: 5, language: 'he', notifyWorkers: true };
  const now = new Date('2026-12-18T10:00:00Z');
  const organization = { weeklyPlans: [{ ...plan, audience: 'dept:a' }, { ...plan, audience: 'dept:b', enabled: false }, { ...plan, audience: 'dept:c', weeks: 2, enabledAt: new Date('2026-11-01T10:00:00Z') }] } as never;
  assert.equal(scheduleState(organization, 'dept:a', now), 'active');
  assert.equal(scheduleState(organization, 'dept:b', now), 'paused');
  assert.equal(scheduleState(organization, 'dept:c', now), 'ended');
  assert.equal(scheduleState(organization, 'dept:d', now), 'none');
  const siteId = new Types.ObjectId();
  const departmentId = new Types.ObjectId();
  const company = { _id: new Types.ObjectId(), sites: [{ _id: siteId, name: 'אתר', departments: [{ _id: departmentId, name: 'גבס' }] }] } as never;
  assert.match(scheduleUrl(company, `dept:${departmentId}`), new RegExp(`section=schedule&group=${siteId}&dept=${departmentId}$`));
  assert.match(scheduleUrl(company, `site:${siteId}`), new RegExp(`section=schedule&group=${siteId}$`));
  const message = weeklyFailedMessage({ organization: 'חברה', unit: 'אתר - גבס', when: now, reason: 'no_valid_stations', attempts: 3, url: 'https://yooz.test/x' });
  assert.match(message.subject, /אתר - גבס/);
  assert.match(message.text, /מספיק תחנות תקינות/);
  assert.match(message.text, /3 פעמים/);
  assert.doesNotMatch(message.text, /[–—־]/);
});

test('a plan can publish on several days a week, each day with its own activity at the same hour', () => {
  const sundayAndWednesday = { daysOfWeek: [0, 3], hour: 8 };
  const slots = upcomingSlots(sundayAndWednesday, new Date('2026-12-01T10:00:00Z'), 4);
  assert.deepEqual(slots.map((s) => israelDayOfWeek(s)), [3, 0, 3, 0]);
  assert.ok(slots.every((s) => israelHour(s) === 8));
  const everyDay = upcomingSlots({ daysOfWeek: [0, 1, 2, 3, 4, 5, 6], hour: 8 }, new Date('2026-12-01T10:00:00Z'), 7);
  assert.deepEqual([...everyDay.map((s) => israelDayOfWeek(s))].sort(), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(dueSlot(sundayAndWednesday, new Date(slots[0].getTime() + 60_000))?.getTime(), slots[0].getTime());
});

test('the number of weeks counts weeks, not activities, when there are several days', () => {
  const enabledAt = new Date('2026-10-14T09:00:00Z');
  const plan = { daysOfWeek: [0, 3], hour: 8, weeks: 2, enabledAt };
  const all = upcomingSlots({ daysOfWeek: [0, 3], hour: 8 }, enabledAt, 6);
  assert.equal(lastSlot(plan)?.getTime(), all[3].getTime());
  assert.equal(upcomingSlots(plan, enabledAt, 10).length, 4);
  assert.ok(lastSlot(plan)!.getTime() - enabledAt.getTime() <= 14 * 24 * 3600 * 1000);
});

test('changing the days moves each planned activity to the nearest chosen day and keeps them all', () => {
  const now = new Date('2026-12-18T10:00:00Z');
  const sundays = upcomingSlots(SUNDAY_8, now, 4);
  const placed = reslotWeeks(sundays.map((slot, index) => ({ id: `w${index}`, slot })), { daysOfWeek: [0, 4], hour: 8 }, now, []);
  assert.ok([...placed.values()].every((slot) => slot !== null));
  assert.deepEqual([...placed.values()].map((slot) => slot!.getTime()), sundays.map((s) => s.getTime()));
  const sunday = sundays[1];
  assert.equal(shiftSlot(sunday, { daysOfWeek: [0, 4], hour: 8 }).getTime(), sunday.getTime());
  assert.equal(israelDayOfWeek(shiftSlot(sunday, { daysOfWeek: [1, 4], hour: 8 })), 1);
});

test('publish days are cleaned up, and an old plan with one day still reads as that day', () => {
  assert.deepEqual(publishDays([3, 0, 3, 9, -1, 1.5]), [0, 3]);
  assert.deepEqual(publishDays(undefined, 4), [4]);
  assert.deepEqual(publishDays([], undefined), [0]);
  assert.deepEqual(planOf({ weeklyPlan: { enabled: true, dayOfWeek: 2, hour: 8, stationCount: 5, language: 'he', notifyWorkers: true } as never }, '').daysOfWeek, [2]);
});

test('a plan always has an end: a new plan gets the default number of weeks, an old endless one the most weeks', () => {
  assert.equal(planOf({}, '').weeks, DEFAULT_WEEKS);
  assert.equal(planOf({ weeklyPlan: { enabled: true, dayOfWeek: 0, hour: 8, stationCount: 5, language: 'he', notifyWorkers: true, weeks: null } as never }, '').weeks, MAX_WEEKS);
  assert.equal(planOf({ weeklyPlan: { enabled: true, daysOfWeek: [1], hour: 8, stationCount: 1, language: 'he', notifyWorkers: true, weeks: 5 } as never }, '').weeks, 5);
});
