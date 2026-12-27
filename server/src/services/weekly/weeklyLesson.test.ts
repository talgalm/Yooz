import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { Activity, Lease, Organization, Station, WeeklyActivity, type IOrganization } from '../../models';
import { LESSON_STYLES } from '../characterLesson/types';
import { DEFAULT_PLAN, planOf, savePlan, type PlanInput } from './weeklyRunner';
import { completeLesson, matchWeekLesson, openWithLesson, ownLesson, parsePlanLesson } from './weeklyLesson';

afterEach(() => mock.restoreAll());

const lean = <T>(value: T) => ({ lean: async () => value });
const sorted = <T>(value: T) => ({ sort: () => lean(value) });
const input: PlanInput = { enabled: true, daysOfWeek: [0], hour: 8, stationCount: 3, languages: ['he'], notifyWorkers: true, brief: '', weeks: 12 };
const company = (weeklyPlan?: object, weeklyPlans: object[] = []) => ({ _id: new Types.ObjectId(), name: 'אופק', weeklyPlan, weeklyPlans }) as unknown as IOrganization;

test('the plan field keeps a missing key, turns off on null, and refuses an unknown style', () => {
  assert.deepEqual(parsePlanLesson(undefined), { openingLesson: undefined });
  assert.deepEqual(parsePlanLesson(null), { openingLesson: null });
  for (const style of LESSON_STYLES) assert.deepEqual(parsePlanLesson(style), { openingLesson: style });
  for (const unknown of ['comic', '', true, 1, {}, ['chat']]) assert.equal(parsePlanLesson(unknown), null);
});

test('a company that never chose a lesson has none, and each audience has its own', () => {
  assert.equal(DEFAULT_PLAN.openingLesson, null);
  assert.equal(planOf(company(), '').openingLesson, null);
  assert.equal(planOf(company({ enabled: true, hour: 8 }), '').openingLesson, null);
  const organization = company({ enabled: true, openingLesson: 'chat' }, [{ audience: 'dept:1', enabled: true }, { audience: 'dept:2', enabled: true, openingLesson: 'quick' }]);
  assert.deepEqual(['', 'dept:1', 'dept:2', 'dept:3'].map((audience) => ownLesson(organization, audience)), ['chat', null, 'quick', null]);
  assert.equal(planOf(organization, 'dept:2').openingLesson, 'quick');
});

test('both stored plans accept a style or nothing, and only the known styles', () => {
  const errorOf = (openingLesson: unknown) => new Organization({ name: 'אופק', weeklyPlan: { openingLesson }, weeklyPlans: [{ audience: 'dept:1', openingLesson }] }).validateSync();
  for (const style of [...LESSON_STYLES, null, undefined]) assert.equal(errorOf(style), undefined);
  assert.deepEqual(Object.keys(errorOf('comic')?.errors ?? {}).sort(), ['weeklyPlan.openingLesson', 'weeklyPlans.0.openingLesson']);
});

test('saving a plan keeps the stored lesson unless it was sent, and looks at the prepared weeks only when it changed', async () => {
  const saved: unknown[] = [];
  mock.method(Organization, 'updateOne', async (_filter: unknown, change: { $set: { weeklyPlan: { openingLesson: unknown } } }) => { saved.push(change.$set.weeklyPlan.openingLesson); });
  const find = mock.method(WeeklyActivity, 'find', () => sorted([]));
  const organization = company({ enabled: true, daysOfWeek: [0], hour: 8, openingLesson: 'chat' });
  await savePlan(organization, '', input, 'a@b.c');
  await savePlan(organization, '', { ...input, openingLesson: 'chat' }, 'a@b.c');
  assert.equal(find.mock.callCount(), 0);
  await savePlan(organization, '', { ...input, openingLesson: null }, 'a@b.c');
  await savePlan(organization, '', { ...input, openingLesson: 'quick' }, 'a@b.c');
  assert.deepEqual(saved, ['chat', 'chat', null, 'quick']);
  assert.equal(find.mock.callCount(), 2);
  assert.deepEqual((find.mock.calls[0].arguments as unknown as [Record<string, unknown>])[0], { organizationId: organization._id, audience: '', status: 'planned', 'prepare.status': 'ready', activityId: { $exists: true } });
});

function leases(): string[] {
  const taken: string[] = [];
  mock.method(Lease, 'updateOne', async (filter: { _id: string }) => { taken.push(filter._id); return { matchedCount: 1 }; });
  mock.method(Lease, 'deleteOne', async () => ({ deletedCount: 1 }));
  return taken;
}

test('a prepared week follows the plan as it is saved now, and a week that started publishing is left alone', async () => {
  const week = { _id: new Types.ObjectId(), activityId: new Types.ObjectId(), organizationId: new Types.ObjectId(), audience: 'dept:1', requestId: new Types.ObjectId() };
  const lesson = { _id: new Types.ObjectId(), type: 'characterLesson', tags: ['ai'], settings: { style: 'scene' } };
  const taken = leases();
  let reads = 0;
  let publishing = false;
  mock.method(WeeklyActivity, 'findOne', () => lean(publishing && (reads += 1) > 1 ? null : week));
  mock.method(Organization, 'findById', () => lean(company(undefined, [{ audience: 'dept:1', openingLesson: 'cards' }])));
  mock.method(Activity, 'findOne', () => lean({ module: { type: 'story', items: [{ type: 'station', ref: lesson._id }] } }));
  mock.method(Activity, 'exists', async () => null);
  mock.method(Station, 'find', () => lean([lesson]));
  const restyled = mock.method(Station, 'updateOne', async () => ({ modifiedCount: 1 }));
  await matchWeekLesson(String(week._id));
  assert.deepEqual(restyled.mock.calls.map((call) => (call.arguments as unknown[])[1]), [{ $set: { 'settings.style': 'cards' } }]);
  assert.deepEqual(taken, [`opening-lesson:${week.activityId}`]);
  publishing = true;
  await matchWeekLesson(String(week._id));
  assert.equal(restyled.mock.callCount(), 1);
});

test('publishing adds a lesson only to a week that was prepared by the plan and only when the plan wants one', async () => {
  const taken = leases();
  const looked = mock.method(Activity, 'findOne', () => lean(null));
  const activityId = new Types.ObjectId();
  const requestId = new Types.ObjectId();
  await completeLesson({ activityId, requestId }, 'scene');
  await completeLesson({ activityId, requestId, prepare: { status: 'ready' } }, null);
  assert.deepEqual([taken, looked.mock.callCount()], [[], 0]);
  await completeLesson({ activityId, requestId, prepare: { status: 'ready' } }, 'scene');
  assert.deepEqual([taken, looked.mock.callCount()], [[`opening-lesson:${activityId}`], 1]);
});

test('a lock that cannot be taken never fails the weekly build', async () => {
  mock.method(console, 'error', () => undefined);
  mock.method(Lease, 'updateOne', async () => { throw new Error('down'); });
  assert.equal(await openWithLesson({ activityId: new Types.ObjectId(), requestId: new Types.ObjectId() }, 'scene'), false);
});
