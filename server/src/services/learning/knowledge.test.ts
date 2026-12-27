import { test } from 'node:test';
import assert from 'node:assert/strict';
import { companyTopics, isForgetting, levelOf, nextRoundTopics, questionStats, refreshDue, refreshTopics, summaryOf, testResults, topicProfiles, type KnowledgePoint } from './knowledge';
import { attentionOf, recordGroups, timelineOf, withEventTopics } from './knowledgeStore';
import { mediaKindOf, pickLessonMedia, questionMediaOf, topicsMatch, youtubeId } from './lessonMedia';
import { retestStationProblems } from './content';
import { itemsPerStation, retestItemCount, retestStationSettings, retestStationsOf, stationItemTexts } from './retestStations';
import { channelsFor, retestKinds, retestStationCount, sanitizeLearningSettings, sanitizeTopicMedia } from './settings';
import { parseExternalResult } from './externalResults';
import { externalGraded, externalOriginals, sanitizeLessonMedia } from './processRunner';
import { countersFor, weakTopicsOf } from './report';
import { isQuizOnly, itemCountOf, processView, resultView, type HomeProcess } from './workerHome';
import type { ILearningProcess } from '../../models';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-02T10:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);

function point(topic: string, percent: number, at: Date, source: KnowledgePoint['source'] = 'test'): KnowledgePoint {
  return { topic, correct: Math.round(percent / 10), total: 10, percent, at, source };
}

test('a retake replaces the earlier result', () => {
  assert.equal(levelOf([33.3, 100]), 100);
  assert.equal(levelOf([90, 55]), 55);
  assert.equal(levelOf([100]), 100);
  assert.equal(levelOf([]), 0);
});

test('a topic is forgotten when it was strong and dropped by at least 25 points', () => {
  assert.equal(isForgetting([90, 55]), true);
  assert.equal(isForgetting([90, 70]), false);
  assert.equal(isForgetting([50, 20]), false);
  assert.equal(isForgetting([90, 55, 95]), false);
  assert.equal(isForgetting([90]), false);
});

test('topic profiles rank weak, forgotten and stale topics first', () => {
  const profiles = topicProfiles([
    point('עבודה בגובה', 33, daysAgo(2)),
    point('עבודה בגובה', 100, daysAgo(1), 'retest'),
    point('עזרה ראשונה', 90, daysAgo(40)),
    point('עזרה ראשונה', 55, daysAgo(3), 'refresh'),
    point('סולמות ופיגומים', 50, daysAgo(2)),
    point('פינוי בחירום', 100, daysAgo(120)),
  ], now);
  assert.deepEqual(profiles.map((p) => p.topic), ['סולמות ופיגומים', 'עזרה ראשונה', 'פינוי בחירום', 'עבודה בגובה']);
  const firstAid = profiles.find((p) => p.topic === 'עזרה ראשונה');
  assert.equal(firstAid?.forgetting, true);
  assert.equal(firstAid?.trend, -35);
  assert.equal(firstAid?.status, 'weak');
  assert.equal(profiles.find((p) => p.topic === 'פינוי בחירום')?.stale, true);
  assert.equal(profiles.find((p) => p.topic === 'עבודה בגובה')?.status, 'strong');
  const summary = summaryOf(profiles);
  assert.deepEqual(summary.weak, ['סולמות ופיגומים', 'עזרה ראשונה']);
  assert.deepEqual(summary.forgetting, ['עזרה ראשונה']);
  assert.deepEqual(summary.stale, ['פינוי בחירום']);
  assert.equal(summary.topics, 4);
});

test('the company view counts each topic across workers', () => {
  const a = topicProfiles([point('גובה', 40, daysAgo(1)), point('ציוד', 90, daysAgo(1))], now);
  const b = topicProfiles([point('גובה', 85, daysAgo(1))], now);
  const topics = companyTopics([{ name: 'דנה', profiles: a }, { name: 'יוסי', profiles: b }]);
  assert.deepEqual(topics[0], { topic: 'גובה', weakWorkers: ['דנה'], workers: 2, strong: 1, ok: 0, weak: 1, forgetting: 0, stale: 0, average: 62.5 });
  assert.equal(topics[1].topic, 'ציוד');
});

test('a refresh picks forgotten, then stale, then unseen topics', () => {
  const profiles = topicProfiles([
    point('חזק', 100, daysAgo(10)),
    point('נשכח', 95, daysAgo(80)),
    point('נשכח', 50, daysAgo(5)),
    point('ישן', 90, daysAgo(200)),
    point('חלש', 40, daysAgo(10)),
  ], now);
  assert.deepEqual(refreshTopics(['חזק', 'חלש', 'חדש', 'ישן', 'נשכח', 'נשכח'], profiles, 4), ['נשכח', 'ישן', 'חדש', 'חלש']);
});

test('a refresh is due only after a pass and enough days', () => {
  assert.equal(refreshDue({ status: 'passed', closedAt: daysAgo(61) }, 60, now), true);
  assert.equal(refreshDue({ status: 'passed_first', closedAt: daysAgo(10) }, 60, now), false);
  assert.equal(refreshDue({ status: 'failed_again', closedAt: daysAgo(100) }, 60, now), false);
  assert.equal(refreshDue(undefined, 60, now), false);
  assert.equal(refreshDue({ status: 'no_response', kind: 'refresh', closedAt: daysAgo(61) }, 60, now), true);
  assert.equal(refreshDue({ status: 'error', kind: 'refresh', closedAt: daysAgo(10) }, 60, now), false);
  assert.equal(refreshDue({ status: 'no_response', kind: 'remedial', closedAt: daysAgo(100) }, 60, now), false);
});

test('the next round teaches what is still weak, or the lowest topic', () => {
  const retest = [{ topic: 'א', percent: 50, weak: true, correct: 1, total: 2 }, { topic: 'ב', percent: 100, weak: false, correct: 2, total: 2 }];
  assert.deepEqual(nextRoundTopics(retest, []).map((t) => t.topic), ['א']);
  const none = [{ topic: 'א', percent: 70, weak: false, correct: 7, total: 10 }, { topic: 'ב', percent: 60, weak: false, correct: 6, total: 10 }];
  assert.deepEqual(nextRoundTopics(none, []), [{ topic: 'ב', percent: 60, weak: true, correct: 6, total: 10 }]);
  assert.deepEqual(nextRoundTopics([], retest).map((t) => t.topic), ['א']);
});

test('attention reasons come from statuses and the profile', () => {
  const summary = summaryOf(topicProfiles([point('א', 40, daysAgo(1))], now));
  assert.deepEqual(attentionOf(summary, ['failed_again']), ['failed_again', 'weak']);
  assert.deepEqual(attentionOf(summaryOf([]), []), []);
});

test('the timeline lists rounds, the refresh quiz and weekly activities newest first', () => {
  const proc = {
    activityId: 't1',
    kind: 'refresh',
    status: 'passed',
    createdAt: daysAgo(10),
    round: 1,
    rounds: [{ round: 0, topics: [], retest: { score: 40, finishedAt: daysAgo(9) }, outcome: 'failed', closedAt: daysAgo(9) }],
    lessonReadAt: daysAgo(8),
    retest: { questions: [], score: 100, finishedAt: daysAgo(6) },
  } as unknown as ILearningProcess;
  const events = timelineOf([proc], new Map([['t1', 'מבחן בטיחות']]), [{ at: daysAgo(1), title: 'פעילות שבועית' }]);
  assert.deepEqual(events.map((e) => e.kind), ['weekly_done', 'retest_passed', 'lesson_read', 'refresh_failed']);
  assert.equal(events[1].score, 100);
  assert.equal(events[3].score, 40);
});

test('lesson media: kinds, YouTube ids and topic matching', () => {
  assert.equal(mediaKindOf('https://cdn.example.com/a/b.JPG?x=1'), 'image');
  assert.equal(mediaKindOf('https://cdn.example.com/clip.mp4'), 'video');
  assert.equal(mediaKindOf('https://youtu.be/abcdefghijk'), 'video');
  assert.equal(mediaKindOf('https://example.com/page'), null);
  assert.equal(mediaKindOf('javascript:alert(1)'), null);
  assert.equal(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(topicsMatch('עבודה בגובה', 'עבודה  בגובה!'), true);
  assert.equal(topicsMatch('ציוד מגן אישי', 'ציוד מגן'), true);
  assert.equal(topicsMatch('גובה', 'מים'), false);
});

test('lesson media prefers the admin topic media, then question media, without repeats', () => {
  const games = new Map([['g1', {
    type: 'trivia',
    settings: { questions: [
      { text: 'מה לובשים?', media: 'https://cdn.example.com/harness.png' },
      { text: 'מתי בודקים?', topic: 'בדיקת ציוד', successPopup: { contentType: 'video', video: 'https://cdn.example.com/check.mp4' } },
      { text: 'בלי מדיה' },
    ] },
  }]]);
  const questionMedia = questionMediaOf(games, new Map([['g1:0', 'ציוד מגן']]));
  assert.deepEqual(questionMedia.map((m) => [m.kind, m.topic]), [['image', 'ציוד מגן'], ['video', 'בדיקת ציוד']]);
  const picked = pickLessonMedia({
    weakTopics: ['ציוד מגן'],
    topicMedia: [{ topic: 'ציוד מגן', kind: 'image', url: 'https://cdn.example.com/harness.png', caption: 'רתמה' }, { topic: 'אחר', kind: 'image', url: 'https://cdn.example.com/x.png', caption: '' }],
    questionMedia,
  });
  assert.deepEqual(picked, [{ kind: 'image', url: 'https://cdn.example.com/harness.png', topic: 'ציוד מגן', caption: 'רתמה' }]);
});

test('true/false statements are checked like the trivia retest', () => {
  const ids = new Set(['P1']);
  const good = [
    { text: 'עבודה מעל 2 מטר היא עבודה בגובה.', isTrue: true, topic: 'גובה', sourceIds: ['P1'] },
    { text: 'מותר לעלות לפיגום בלי אישור.', isTrue: false, topic: 'גובה', sourceIds: ['P1'] },
    { text: 'רתמה נבדקת לפני כל שימוש.', isTrue: true, topic: 'גובה', sourceIds: ['P1'] },
    { text: 'סולם מתקפל משמש גם כפיגום.', isTrue: false, topic: 'גובה', sourceIds: ['P1'] },
  ];
  const problems = (statements: unknown[], count: number, original: string[] = []) => retestStationProblems('trueFalse', { statements }, count, ['גובה'], ids, original);
  assert.deepEqual(problems(good, 4), []);
  const bad = problems([{ ...good[0] }, { ...good[0], topic: 'אחר', sourceIds: ['P9'] }], 4, ['עבודה מעל 2 מטר היא עבודה בגובה']);
  assert.ok(bad.some((p) => p.includes('exactly 4')));
  assert.ok(bad.some((p) => p.includes('unknown topic')));
  assert.ok(bad.some((p) => p.includes('unknown_source')));
  assert.ok(bad.some((p) => p.includes('duplicate')));
  assert.ok(bad.some((p) => p.includes('repeats an original')));
  assert.ok(bad.some((p) => p.includes('both_values')));
});

test('phase 2 and 3 settings are sanitized with safe defaults', () => {
  const plain = sanitizeLearningSettings({ enabled: true });
  assert.equal(plain.retestFormat, 'mixed');
  assert.equal(plain.rounds, 1);
  assert.equal(plain.lessonMedia, true);
  assert.deepEqual(plain.refresh, { enabled: false, afterDays: 60, questions: 5 });
  const custom = sanitizeLearningSettings({ retestFormat: 'mixed', rounds: 9, lessonMedia: false, channel: 'whatsapp', refresh: { enabled: true, afterDays: 2, questions: 20 } });
  assert.equal(custom.retestFormat, 'mixed');
  assert.equal(custom.rounds, 3);
  assert.equal(custom.lessonMedia, false);
  assert.equal(custom.channel, 'whatsapp');
  assert.deepEqual(custom.refresh, { enabled: true, afterDays: 7, questions: 8 });
  assert.equal(sanitizeLearningSettings({ retestFormat: 'ball' }).retestFormat, 'mixed');
  assert.equal(sanitizeLearningSettings({ retestFormat: 'trivia' }).retestFormat, 'trivia');
  assert.deepEqual(sanitizeTopicMedia([
    { topic: 'גובה', url: 'https://cdn.example.com/a.png', kind: 'image', caption: 'רתמה' },
    { topic: '', url: 'https://cdn.example.com/b.png' },
    { topic: 'גובה', url: 'javascript:alert(1)' },
    { topic: 'גובה', url: 'https://cdn.example.com/c.mp4', kind: 'video' },
  ]), [
    { topic: 'גובה', url: 'https://cdn.example.com/a.png', kind: 'image', caption: 'רתמה' },
    { topic: 'גובה', url: 'https://cdn.example.com/c.mp4', kind: 'video', caption: '' },
  ]);
});

test('WhatsApp goes to the phone and falls back to email', () => {
  assert.deepEqual(channelsFor('whatsapp', { email: 'a@b.co', phone: '0501234567' }), ['whatsapp']);
  assert.deepEqual(channelsFor('whatsapp', { email: 'a@b.co' }), ['email']);
  assert.deepEqual(channelsFor('email', { phone: '0501234567' }), ['sms']);
});

test('the retest grows with the share of weak topics, never past the test, and rotates through every kind', () => {
  assert.equal(retestStationCount(5, 5, 5), 5);
  assert.equal(retestStationCount(5, 1, 5), 1);
  assert.equal(retestStationCount(5, 2, 5), 2);
  assert.equal(retestStationCount(5, 3, 7), 3);
  assert.equal(retestStationCount(3, 9, 4), 3);
  assert.equal(retestStationCount(0, 2, 3), 1);
  assert.equal(retestStationCount(4, 0, 3), 1);
  assert.deepEqual(retestKinds('mixed', 7), ['trivia', 'trueFalse', 'ballGame', 'order', 'riddle', 'trivia', 'trueFalse']);
  assert.deepEqual(retestKinds('trueFalse', 2), ['trueFalse', 'trueFalse']);
  assert.equal(itemsPerStation('trueFalse', 3), 4);
  assert.equal(itemsPerStation('order', 5), 3);
  assert.equal(itemsPerStation('riddle', 5), 1);
});

test('retest stations count their items, keep each item topic, and read older retests', () => {
  const legacy = { questions: [{ text: 'שאלה', answers: ['א', 'ב', 'ג', 'ד'], correctIndex: 0, explanation: '', topic: 'גובה' }], statements: [{ text: 'היגד', isTrue: true, topic: 'גובה' }] };
  assert.deepEqual(retestStationsOf(legacy).map((s) => s.kind), ['trivia', 'trueFalse']);
  assert.equal(retestItemCount(legacy), 2);
  const order = { kind: 'order' as const, title: 'סדר', content: { rounds: [{ title: 'שלבי עלייה לפיגום', cards: ['א', 'ב', 'ג'], topic: 'פיגומים' }] } };
  const riddle = { kind: 'riddle' as const, title: 'חידה', content: { clue: 'מה מחברים לנקודת עיגון?', answer: 'רתמה', successMessage: 'כן', topic: 'גובה' } };
  assert.equal(retestItemCount({ questions: [], stations: [order, riddle] }), 2);
  assert.deepEqual(stationItemTexts(order), ['שלבי עלייה לפיגום']);
  assert.deepEqual(stationItemTexts(riddle), ['מה מחברים לנקודת עיגון?']);
  const settings = retestStationSettings(order) as { rounds: { title: string; topic: string }[] };
  assert.deepEqual(settings.rounds.map((r) => [r.title, r.topic]), [['שלבי עלייה לפיגום', 'פיגומים']]);
  assert.equal((retestStationSettings(riddle) as { answer: string }).answer, 'רתמה');
});

test('external results are validated before they open a process', () => {
  const body = {
    testId: '6b0d84df1169898b108b807d',
    resultId: 'lms-981',
    worker: { email: ' Dana@Example.com ', name: 'דנה' },
    answers: [{ question: 'מאיזה גובה?', correct: false, topic: 'עבודה בגובה', correctAnswer: '2 מטר' }, { question: 'מה לובשים?', correct: true }],
    completedAt: '2026-12-01T08:00:00Z',
  };
  const { value, error } = parseExternalResult(body, now);
  assert.equal(error, undefined);
  assert.equal(value?.worker.email, 'dana@example.com');
  assert.equal(value?.answers.length, 2);
  assert.deepEqual(externalGraded(value?.answers ?? []).map((a) => [a.gameId, a.questionIndex, a.isCorrect, a.topic]), [['external', 0, false, 'עבודה בגובה'], ['external', 1, true, undefined]]);
  assert.deepEqual(externalOriginals(value?.answers ?? []), [{ text: 'מאיזה גובה?', correctAnswer: '2 מטר' }]);
  assert.match(parseExternalResult({ ...body, resultId: '' }, now).error ?? '', /resultId/);
  assert.match(parseExternalResult({ ...body, worker: {} }, now).error ?? '', /email or worker.phone/);
  assert.match(parseExternalResult({ ...body, answers: [{ question: 'x', correct: 'yes' }] }, now).error ?? '', /correct/);
  assert.match(parseExternalResult({ ...body, completedAt: '2030-01-01' }, now).error ?? '', /future/);
  assert.match(parseExternalResult({ ...body, testId: 'abc' }, now).error ?? '', /testId/);
});

test('approved lesson media keeps only safe links', () => {
  assert.deepEqual(sanitizeLessonMedia([{ kind: 'video', url: 'https://cdn.example.com/a.mp4', caption: 'סרטון' }, { url: 'ftp://x' }]), [{ kind: 'video', url: 'https://cdn.example.com/a.mp4', caption: 'סרטון' }]);
  assert.equal(sanitizeLessonMedia('nope'), null);
});

test('counters keep refresh quizzes apart from remedial learning', () => {
  const counters = countersFor([
    { status: 'passed', firstScore: 40, kind: 'remedial', round: 1 },
    { status: 'passed', firstScore: 90, kind: 'refresh', round: 0 },
    { status: 'passed', firstScore: 40, kind: 'refresh', round: 1 },
    { status: 'retest_sent', kind: 'refresh', round: 0 } as never,
  ], 10);
  assert.equal(counters.failedFirst, 1);
  assert.equal(counters.passedAfter, 2);
  assert.equal(counters.refreshes, 3);
  assert.equal(counters.refreshPassed, 1);
});

test('the worker sees a refresh quiz without empty topic bars', () => {
  const proc: HomeProcess = {
    _id: 'p1',
    activityId: 't1',
    status: 'retest_sent',
    kind: 'refresh',
    round: 0,
    createdAt: daysAgo(1),
    topics: [{ topic: 'גובה', correct: 0, total: 0, percent: 0, weak: true }],
    settings: { passMark: 60, retestQuestions: 5, channel: 'email', daysToComplete: 3, sendHour: 9 },
    retest: { questions: [{}, {}, {}], statements: [{}, {}], dueAt: new Date(now.getTime() + DAY) },
  };
  assert.equal(isQuizOnly(proc), true);
  assert.equal(itemCountOf(proc.retest), 5);
  const view = processView(proc, 'מבחן בטיחות', null, '', now);
  assert.equal(view?.stage, 'retest');
  assert.equal(view?.quizOnly, true);
  assert.deepEqual(view?.topics, []);
  assert.equal(view?.retest.questionCount, 5);
  const passed = resultView({ ...proc, status: 'passed', language: 'he', retest: { ...proc.retest, score: 100, topics: [{ topic: 'גובה', correct: 5, total: 5, percent: 100, weak: false }], finishedAt: now } }, { name: 'מאיה', language: 'he', testName: 'מבחן בטיחות', theme: null });
  assert.equal(passed?.kind, 'refresh');
  assert.equal(passed?.topics[0].before, null);
});

test('events get the topic results of their own report', () => {
  const groups = recordGroups([
    { key: 'r:A:גובה', topic: 'גובה', percent: 33, at: daysAgo(5), source: 'test', processId: 'p1' },
    { key: 'r:A:ציוד', topic: 'ציוד', percent: 75, at: daysAgo(5), source: 'test', processId: 'p1' },
    { key: 'r:B:גובה', topic: 'גובה', percent: 100, at: daysAgo(3), source: 'retest', processId: 'p1' },
    { key: 'r:C:גובה', topic: 'גובה', percent: 90, at: daysAgo(1), source: 'weekly', activityId: 'w1' },
  ]);
  assert.equal(groups.length, 3);
  const events = withEventTopics([
    { at: daysAgo(1), kind: 'weekly_done', title: 'שבועית', activityId: 'w1' },
    { at: daysAgo(3), kind: 'retest_passed', title: 'מבחן', processId: 'p1' },
    { at: daysAgo(4), kind: 'lesson_read', title: 'מבחן', processId: 'p1' },
    { at: daysAgo(5), kind: 'test_failed', title: 'מבחן', processId: 'p1' },
  ], groups);
  assert.deepEqual(events.map((e) => (e.topics ?? []).map((t) => `${t.topic} ${t.percent}`)), [['גובה 90'], ['גובה 100'], [], ['גובה 33', 'ציוד 75']]);
});

test('a refresh quiz lists as weak only what the quiz showed', () => {
  const chosen = [{ topic: 'גובה', correct: 0, total: 0, percent: 0, weak: true }];
  assert.deepEqual(weakTopicsOf({ kind: 'refresh', round: 0, topics: chosen, retest: { questions: [] } }), []);
  assert.deepEqual(weakTopicsOf({ kind: 'refresh', round: 0, topics: chosen, retest: { questions: [], topics: [{ topic: 'גובה', correct: 1, total: 3, percent: 33, weak: true }] } }), ['גובה']);
  assert.deepEqual(weakTopicsOf({ kind: 'remedial', round: 1, topics: chosen, retest: { questions: [] } }), ['גובה']);
});

test('question stats keep only the latest attempt of each worker at a test and rank the hardest questions first', () => {
  const answer = (questionIndex: number, isCorrect: boolean) => ({ gameId: 'g1', questionIndex, text: `Q${questionIndex}`, isCorrect, topic: 'גובה' });
  const stats = questionStats([
    { employeeId: 'dana', activityId: 'a1', at: daysAgo(5), answers: [answer(0, false), answer(1, false)] },
    { employeeId: 'dana', activityId: 'a1', at: daysAgo(1), answers: [answer(0, true), answer(1, false)] },
    { employeeId: 'yossi', activityId: 'a1', at: daysAgo(2), answers: [answer(0, true), answer(1, true), { ...answer(2, true), text: '' }] },
  ]);
  assert.deepEqual(stats.map((s) => [s.text, s.correct, s.answered, s.percent]), [['Q1', 1, 2, 50], ['Q0', 2, 2, 100]]);
  assert.equal(stats[0].topic, 'גובה');
});

test('testResults counts each worker once, by their latest attempt', () => {
  const first = new Date('2026-12-01T08:00:00Z');
  const retake = new Date('2026-12-03T08:00:00Z');
  const rows = [
    { employeeId: 'a', correct: 1, total: 4, at: first },
    { employeeId: 'a', correct: 1, total: 4, at: first },
    { employeeId: 'a', correct: 3, total: 4, at: retake },
    { employeeId: 'a', correct: 4, total: 4, at: retake },
    { employeeId: 'b', correct: 2, total: 5, at: first },
    { employeeId: 'c', correct: 0, total: 0, at: first },
  ];
  assert.deepEqual(testResults(rows, 60), { average: 64, scored: 2, passed: 1 });
  assert.deepEqual(testResults([], 60), { average: null, scored: 0, passed: 0 });
});
