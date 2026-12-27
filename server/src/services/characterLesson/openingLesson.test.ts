import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';

process.env.GEMINI_API_KEY = 'offline-test-key';

afterEach(() => mock.restoreAll());

const PASSAGE = 'רק מלגזן בעל רישיון בתוקף רשאי לנהוג במלגזה. הולכי רגל נעים רק במסלול הצהוב. אין לעמוד מתחת למזלגות מורמים.';

const answer = {
  character: { name: 'יוסי', role: 'מנהל מחסן', look: 'A man of about 45 in a safety vest' },
  title: 'מלגזות במחסן',
  intro: 'שלום, אני יוסי, ונדבר על נהיגה, על המסלול ועל המזלגות.',
  points: [
    { proof: 'רק מלגזן בעל רישיון בתוקף רשאי לנהוג במלגזה', title: 'מי נוהג', text: 'בלי רישיון בתוקף לא עולים על מלגזה.' },
    { proof: 'הולכי רגל נעים רק במסלול הצהוב', title: 'איפה הולכים', text: 'נשארים על הפס הצהוב, גם כשממהרים.' },
    { proof: 'אין לעמוד מתחת למזלגות מורמים', title: 'מזלגות למעלה', text: 'המזלגות באוויר? שומרים מרחק.' },
  ],
  question: { text: 'ממהרים להפסקה, והמסלול הצהוב ארוך. מה עושים?', correct: 'הולכים בו בכל זאת', wrong: ['חותכים בין המדפים', 'עולים על מלגזה'], explanation: 'רק שם המלגזנים מצפים לראות אתכם.' },
  takeaway: 'רישיון, פס צהוב ומרחק מהמזלגות.',
};

interface StationRow {
  _id: Types.ObjectId;
  type: string;
  name: string;
  tags: string[];
  settings: Record<string, unknown>;
}

type Item = { type: string; ref: Types.ObjectId };

interface World {
  lesson?: { tags: string[]; style?: string };
  status?: string;
  sharedLesson?: boolean;
  reply?: unknown;
}

const lean = <T>(value: T) => ({ lean: async () => value });

async function worldWith({ lesson, status = 'preview', sharedLesson = false, reply = answer }: World) {
  const { Activity, GenerationRequest, Station } = await import('../../models');
  const activityId = new Types.ObjectId();
  const requestId = new Types.ObjectId();
  const game: Item = { type: 'game', ref: new Types.ObjectId() };
  const stations: StationRow[] = lesson ? [{ _id: new Types.ObjectId(), type: 'characterLesson', name: 'שיעור', tags: lesson.tags, settings: { style: lesson.style ?? 'scene', title: 'קיים' } }] : [];
  const activity = { _id: activityId, status, module: { type: 'story', items: [...stations.map((row): Item => ({ type: 'station', ref: row._id })), game], popups: [{ title: 'p', contentType: 'text', enabled: true, trigger: { point: 'afterItem', itemIndex: stations.length } }] } };
  const log: { step: string; costUsd: number }[] = [];
  const request = {
    _id: requestId,
    requestedByEmail: 'a@b.c',
    topics: ['מלגזות'],
    settings: { language: 'he' },
    evidence: [{ id: 'B1', kind: 'bank', documentTitle: 'נוהל', page: 1, text: PASSAGE }],
    drafts: [{ title: 'מלגזות', intro: '', outro: '', stations: [{ kind: 'trueFalse', title: 'ת', description: '', evidenceIds: ['B1'], problems: [], attempts: 1, content: { statements: [{ text: 'מותר לנהוג במלגזה בלי הסמכה פנימית', isTrue: false }] } }] }],
  };
  for (const method of ['warn', 'error'] as const) mock.method(console, method, () => undefined);
  mock.method(GenerationRequest, 'findById', () => lean(request));
  mock.method(GenerationRequest, 'updateOne', async (_filter: unknown, change: { $push: { log: { step: string; costUsd: number } } }) => { log.push(change.$push.log); });
  mock.method(Activity, 'findOne', (filter: { status: string }) => lean(activity.status === filter.status ? activity : null));
  mock.method(Activity, 'exists', async () => (sharedLesson ? { _id: new Types.ObjectId() } : null));
  mock.method(Activity, 'updateOne', async (filter: { status: string }, change: { $set: Record<string, unknown> }) => {
    if (activity.status !== filter.status) return { modifiedCount: 0 };
    if (change.$set['module.items']) activity.module.items = change.$set['module.items'] as Item[];
    if (change.$set['module.popups']) activity.module.popups = change.$set['module.popups'] as typeof activity.module.popups;
    const swapped = change.$set['module.items.$[item].ref'];
    if (swapped) activity.module.items = activity.module.items.map((item) => (item.type === 'station' ? { ...item, ref: swapped as Types.ObjectId } : item));
    return { modifiedCount: 1 };
  });
  mock.method(Station, 'find', (filter: { _id: { $in: unknown[] }; type: string }) => lean(stations.filter((row) => row.type === filter.type && filter._id.$in.map(String).includes(String(row._id)))));
  mock.method(Station, 'create', async (row: Omit<StationRow, '_id'>) => {
    const made = { ...row, _id: new Types.ObjectId() };
    stations.push(made);
    return made;
  });
  mock.method(Station, 'updateOne', async (filter: { _id: Types.ObjectId }, change: { $set: Record<string, unknown> }) => { stations.find((row) => row._id === filter._id)!.settings.style = change.$set['settings.style']; });
  mock.method(Station, 'deleteOne', async (filter: { _id: Types.ObjectId }) => { stations.splice(stations.findIndex((row) => String(row._id) === String(filter._id)), 1); });
  const asked: string[] = [];
  mock.method(globalThis, 'fetch', async (_url: unknown, init?: { body?: unknown }) => {
    const sent = JSON.parse(String(init?.body));
    const prompt = String(sent.contents[0].parts[0].text);
    const step = sent.generationConfig.responseModalities ? 'image' : prompt.startsWith('You are the senior editor') ? 'check' : 'write';
    asked.push(step);
    if (step === 'image') return new Response('no', { status: 400 });
    const text = JSON.stringify(step === 'check' ? { fixes: [] } : reply);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 1000 } }), { status: 200 });
  });
  return { target: { activityId, requestId }, activity, stations, game, log, asked };
}

const refsOf = (activity: { module: { items: Item[] } }) => activity.module.items.map((item) => String(item.ref));

test('a missing lesson is written, tagged and placed first, and goes out without an image when drawing fails', async () => {
  const { addMissingLesson } = await import('./openingLesson');
  const { target, activity, stations, game, log, asked } = await worldWith({});
  assert.equal(await addMissingLesson(target, 'cards'), true);
  const [lesson] = stations;
  assert.deepEqual(refsOf(activity), [String(lesson._id), String(game.ref)]);
  assert.equal(activity.module.popups[0].trigger.itemIndex, 1);
  assert.deepEqual([lesson.type, lesson.tags, lesson.name], ['characterLesson', ['ai'], 'שיעור קצר: מלגזות במחסן']);
  assert.deepEqual([lesson.settings.style, lesson.settings.characterName, lesson.settings.characterImage], ['cards', 'יוסי', '']);
  assert.deepEqual(asked, ['write', 'check', 'image']);
  assert.deepEqual(log.map((entry) => entry.step), ['opening_lesson', 'opening_lesson_check', 'opening_lesson_image_failed']);
  assert.ok(log[0].costUsd > 0 && log[1].costUsd > 0);
  assert.equal(await addMissingLesson(target, 'cards'), false);
  assert.equal(asked.length, 3);
});

test('no valid lesson, a plan without one, or a week without a request leave the activity as it is', async () => {
  const { addMissingLesson } = await import('./openingLesson');
  const broken = await worldWith({ reply: { ...answer, points: [] } });
  assert.equal(await addMissingLesson(broken.target, 'scene'), false);
  assert.deepEqual([refsOf(broken.activity), broken.stations], [[String(broken.game.ref)], []]);
  assert.deepEqual(broken.log.map((entry) => entry.step), ['opening_lesson_failed']);
  assert.ok(broken.log[0].costUsd > 0);
  mock.restoreAll();
  const plain = await worldWith({});
  assert.equal(await addMissingLesson(plain.target, null), false);
  assert.equal(await addMissingLesson({ activityId: plain.target.activityId }, 'scene'), false);
  assert.deepEqual(plain.asked, []);
});

test('a database error while adding the lesson never reaches the weekly build', async () => {
  const { addMissingLesson } = await import('./openingLesson');
  const { Station } = await import('../../models');
  const { target, activity, game } = await worldWith({});
  mock.method(Station, 'create', async () => { throw new Error('down'); });
  assert.equal(await addMissingLesson(target, 'scene'), false);
  assert.deepEqual(refsOf(activity), [String(game.ref)]);
});

test('an activity that was published while the lesson was written is not touched, and no station is left behind', async () => {
  const { addMissingLesson } = await import('./openingLesson');
  const { Station } = await import('../../models');
  const { target, activity, stations, game } = await worldWith({});
  const create = Station.create.bind(Station) as (row: unknown) => Promise<unknown>;
  mock.method(Station, 'create', async (row: unknown) => { activity.status = 'live'; return create(row); });
  assert.equal(await addMissingLesson(target, 'scene'), false);
  assert.deepEqual([refsOf(activity), stations], [[String(game.ref)], []]);
});

test('another style changes only the style, without AI', async () => {
  const { matchLesson } = await import('./openingLesson');
  const { target, stations, asked } = await worldWith({ lesson: { tags: ['ai'] } });
  assert.equal(await matchLesson(target, 'quick'), false);
  assert.deepEqual(stations.map((row) => row.settings), [{ style: 'quick', title: 'קיים' }]);
  assert.deepEqual(asked, []);
});

test('a lesson that another activity also uses is copied before its style changes, and never deleted', async () => {
  const { matchLesson } = await import('./openingLesson');
  const { target, activity, stations } = await worldWith({ lesson: { tags: ['ai'] }, sharedLesson: true });
  await matchLesson(target, 'chat');
  assert.deepEqual(stations.map((row) => row.settings.style), ['scene', 'chat']);
  assert.equal(refsOf(activity)[0], String(stations[1]._id));
  await matchLesson(target, null);
  assert.equal(activity.module.items.length, 1);
  assert.equal(stations.length, 2);
});

test('turning the lesson off takes the station out and moves the popups back', async () => {
  const { matchLesson } = await import('./openingLesson');
  const { target, activity, stations, game } = await worldWith({ lesson: { tags: ['ai'] } });
  await matchLesson(target, null);
  assert.deepEqual([refsOf(activity), stations], [[String(game.ref)], []]);
  assert.equal(activity.module.popups[0].trigger.itemIndex, 0);
});

test('a lesson made by hand and a published activity are left alone', async () => {
  const { matchLesson } = await import('./openingLesson');
  const byHand = await worldWith({ lesson: { tags: [] } });
  for (const style of ['quick', null] as const) assert.equal(await matchLesson(byHand.target, style), false);
  assert.deepEqual([byHand.stations[0].settings.style, byHand.activity.module.items.length, byHand.asked], ['scene', 2, []]);
  mock.restoreAll();
  const live = await worldWith({ lesson: { tags: ['ai'] }, status: 'live' });
  for (const style of ['quick', null] as const) assert.equal(await matchLesson(live.target, style), false);
  assert.deepEqual([live.stations[0].settings.style, live.activity.module.items.length], ['scene', 2]);
});
