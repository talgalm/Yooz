import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectAnswers, passes, scoreOf, topicScores, withTopics, answerKey, type GameForGrading } from './gaps';
import { israelDayAt, personalAreaOpen, reminderAt, retestDueAt, retestSendAt } from './schedule';
import { channelsFor, learningBlockers, learningChannelsOf, sanitizeLearningSettings, DEFAULT_LEARNING_SETTINGS } from './settings';
import { contactMessage, lessonMessage, personalLinkMessage, retestInstructions, retestMessage } from './messages';
import { cutTextProblem, lessonProblems, lessonSentences, proofProblems, proofSourceOf, retestStationProblems, sourcesFor, taughtMaterial, withProofSentences } from './content';
import { countersFor } from './report';
import { belongsToEmployee, normalizedEmail, originalQuestionsOf, parallelLimit, resumeStatusOf, sendRetryDelayMs } from './processRunner';
import { OPEN_STATUSES } from './types';
import { historyOf, lessonView, resultView, pickCurrent, processView, readingMinutes, stageOf, topicsWeakFirst, type HomeProcess } from './workerHome';
import { israelDayString, israelHour } from '../../utils/israelTime';

const trivia: GameForGrading = {
  type: 'trivia',
  settings: { questions: [{ text: 'q1', topic: 'עבודה בגובה' }, { text: 'q2', topic: 'עבודה בגובה' }, { text: 'q3' }] },
};

function answer(questionIndex: number, isCorrect: boolean, text = `q${questionIndex + 1}`) {
  return { questionIndex, questionText: text, isCorrect, selectedAnswers: [], correctAnswers: [] };
}

test('answers are read once per game, topics come from the trivia question, and a repeated result is ignored', () => {
  const games = new Map([['g1', trivia], ['g2', { type: 'trueFalse', settings: {} }]]);
  const answers = collectAnswers([
    { itemId: 'g1', questionAnswers: [answer(0, true), answer(1, false), answer(1, true), answer(2, false)] },
    { itemId: 'g1', questionAnswers: [answer(0, false)] },
    { itemId: 'g2', questionAnswers: [answer(0, true, 'statement')] },
    { itemId: 'puzzle' },
  ], games);
  assert.equal(answers.length, 4);
  assert.deepEqual(answers.map((a) => a.topic), ['עבודה בגובה', 'עבודה בגובה', undefined, undefined]);
  assert.deepEqual(scoreOf(answers), { correct: 2, total: 4, percent: 50 });
});

test('true/false, ball and sort games give their topics by position too, and a sort item becomes lesson material', () => {
  const games = new Map<string, GameForGrading>([
    ['tf', { type: 'trueFalse', settings: { statements: [{ text: 's1', topic: 'ציוד מגן' }, { text: 's2' }] } }],
    ['ball', { type: 'ballGame', settings: { questions: [{ text: 'b1' }, { text: 'b2', topic: 'עבודה בגובה' }] } }],
    ['sort', { type: 'trashSort', settings: { bins: [{ id: 'red', label: 'פסולת מסוכנת' }], items: [{ label: 'סוללה', correctBinId: 'red', topic: 'חומרים מסוכנים' }] } }],
  ]);
  const answers = collectAnswers([
    { itemId: 'tf', questionAnswers: [answer(0, true), answer(1, false)] },
    { itemId: 'ball', questionAnswers: [answer(0, true), answer(1, false)] },
    { itemId: 'sort', questionAnswers: [answer(0, false, 'סוללה')] },
  ], games);
  assert.deepEqual(answers.map((a) => a.topic), ['ציוד מגן', undefined, undefined, 'עבודה בגובה', 'חומרים מסוכנים']);
  assert.deepEqual(originalQuestionsOf(new Map([['sort', games.get('sort')!]]), 'he'), [{ text: 'לאן ממיינים את "סוללה"?', correctAnswer: 'פסולת מסוכנת' }]);
});

test('a score exactly at the pass mark passes, one answer below does not', () => {
  assert.equal(passes(6, 10, 60), true);
  assert.equal(passes(5, 10, 60), false);
  assert.equal(passes(0, 0, 60), false);
});

test('weak topics are the ones below the pass mark, including topics the AI sorted', () => {
  const answers = collectAnswers([{ itemId: 'g1', questionAnswers: [answer(0, true), answer(1, false), answer(2, false)] }], new Map([['g1', trivia]]));
  const sorted = withTopics(answers, new Map([[answerKey(answers[2]), 'מצבי חירום']]));
  const topics = topicScores(sorted, 60);
  assert.deepEqual(topics.map((t) => [t.topic, t.correct, t.total, t.weak]), [['עבודה בגובה', 1, 2, true], ['מצבי חירום', 0, 1, true]]);
  const strong = topicScores([{ gameId: 'g', questionIndex: 0, text: 'x', isCorrect: true, topic: 'ציוד מגן' }], 60);
  assert.equal(strong[0].weak, false);
});

test('the retest goes out on the right day at the send hour, Israel time, and the reminder 24 hours before the end', () => {
  const finished = new Date('2026-12-01T14:30:00Z');
  const settings = DEFAULT_LEARNING_SETTINGS;
  const sendAt = retestSendAt(finished, settings);
  assert.equal(israelDayString(sendAt), '2026-12-03');
  assert.equal(israelHour(sendAt), 9);
  const dueAt = retestDueAt(sendAt, settings);
  assert.equal(israelDayString(dueAt), '2026-12-06');
  assert.equal(israelDayString(reminderAt(dueAt, settings) as Date), '2026-12-05');
  assert.equal(reminderAt(dueAt, { reminderHoursBefore: 0 }), null);
  assert.equal(israelHour(israelDayAt(new Date('2026-07-01T22:30:00Z'), 0, 9)), 9);
  assert.equal(israelDayString(israelDayAt(new Date('2026-07-01T22:30:00Z'), 0, 9)), '2026-07-02');
});

test('a retest set to zero days opens right after the lesson, and zero survives sanitizing', () => {
  const finished = new Date('2026-12-01T14:30:00Z');
  assert.equal(retestSendAt(finished, { daysUntilRetest: 0, sendHour: 9 }).getTime(), finished.getTime());
  assert.equal(sanitizeLearningSettings({ daysUntilRetest: 0 }).daysUntilRetest, 0);
  assert.equal(sanitizeLearningSettings({}).daysUntilRetest, 2);
});

test('a retest set in hours goes out that many hours after the lesson, ignoring the days and the send hour', () => {
  const finished = new Date('2026-12-01T14:30:00Z');
  assert.equal(retestSendAt(finished, { daysUntilRetest: 2, hoursUntilRetest: 4, sendHour: 9 }).toISOString(), '2026-12-01T18:30:00.000Z');
  assert.equal(sanitizeLearningSettings({ hoursUntilRetest: 5 }).hoursUntilRetest, 5);
  assert.equal(sanitizeLearningSettings({ hoursUntilRetest: 9999 }).hoursUntilRetest, 336);
  assert.equal(sanitizeLearningSettings({}).hoursUntilRetest, 0);
  assert.match(lessonMessage({ language: 'he', name: 'דנה', testName: 'בטיחות', topics: ['גובה'], daysUntilRetest: 0, hoursUntilRetest: 5, link: 'https://x' }).text, /בעוד 5 שעות יישלח אליך מבחן קצר\./);
  assert.match(lessonMessage({ language: 'en', name: 'Dana', testName: 'Safety', topics: ['Height'], daysUntilRetest: 0, hoursUntilRetest: 1, link: 'https://x' }).text, /sent to you in an hour\./);
});

test('a retest can come minutes after the lesson, kept in whole minutes', () => {
  const finished = new Date('2026-12-01T14:30:00Z');
  assert.equal(sanitizeLearningSettings({ hoursUntilRetest: 0.25 }).hoursUntilRetest, 0.25);
  assert.equal(sanitizeLearningSettings({ hoursUntilRetest: 0.2501 }).hoursUntilRetest, 0.25);
  assert.equal(retestSendAt(finished, { daysUntilRetest: 0, hoursUntilRetest: 0.25, sendHour: 9 }).toISOString(), '2026-12-01T14:45:00.000Z');
  assert.match(lessonMessage({ language: 'he', name: 'דנה', testName: 'בטיחות', topics: ['גובה'], daysUntilRetest: 0, hoursUntilRetest: 0.25, link: 'https://x' }).text, /בעוד 15 דקות יישלח אליך מבחן קצר\./);
  assert.match(lessonMessage({ language: 'en', name: 'Dana', testName: 'Safety', topics: ['Height'], daysUntilRetest: 0, hoursUntilRetest: 1.5, link: 'https://x' }).text, /sent to you in 90 minutes\./);
});

test('the personal area stays open while a process is open and for 30 days after the last one closed', () => {
  const now = new Date('2026-12-31T10:00:00Z');
  assert.equal(personalAreaOpen([{ status: 'retest_sent' }], OPEN_STATUSES, now), true);
  assert.equal(personalAreaOpen([{ status: 'passed', closedAt: new Date('2026-12-10T10:00:00Z') }], OPEN_STATUSES, now), true);
  assert.equal(personalAreaOpen([{ status: 'passed', closedAt: new Date('2026-11-20T10:00:00Z') }], OPEN_STATUSES, now), false);
  assert.equal(personalAreaOpen([], OPEN_STATUSES, now), false);
});

test('settings are clamped to safe ranges and an activity needs one player, email or phone and an organization', () => {
  const settings = sanitizeLearningSettings({ enabled: true, passMark: 150, retestQuestions: 1, channel: 'fax', contactEmail: 'not an email', documentIds: ['x', '6b0d759c040d4fbea792a247'] });
  assert.equal(settings.passMark, 100);
  assert.equal(settings.retestQuestions, 3);
  assert.equal(settings.channel, 'email');
  assert.equal(settings.contactEmail, '');
  assert.deepEqual(settings.documentIds, ['6b0d759c040d4fbea792a247']);
  assert.deepEqual(learningBlockers({ connectionType: 'group', loginFields: ['name'] }), ['group_activity', 'no_contact_field', 'no_organization']);
  assert.deepEqual(learningBlockers({ connectionType: 'single', loginFields: ['name', 'phoneNumber'], organizationId: 'o' }), []);
  assert.deepEqual(learningBlockers({ connectionType: 'single', loginFields: ['name'], organizationId: 'o' }), []);
  assert.deepEqual(learningBlockers({ connectionType: 'single', loginFields: ['name'] }), ['no_contact_field', 'no_organization']);
});

test('the channel falls back to what the employee has', () => {
  assert.deepEqual(channelsFor('both', { email: 'a@b.co', phone: '050' }), ['email', 'sms']);
  assert.deepEqual(channelsFor('sms', { email: 'a@b.co' }), ['email']);
  assert.deepEqual(channelsFor('email', {}), []);
});

test('an SMS goes only when a test opens, the lesson and the reminders wait in the area', () => {
  assert.deepEqual(learningChannelsOf('sms', { phone: '0541234567' }, true), ['sms']);
  assert.deepEqual(learningChannelsOf('sms', { phone: '0541234567' }, false), []);
  assert.deepEqual(learningChannelsOf('both', { email: 'a@b.co', phone: '0541234567' }, false), ['email']);
  assert.deepEqual(learningChannelsOf('both', { email: 'a@b.co', phone: '0541234567' }, true), ['email', 'sms']);
  assert.deepEqual(learningChannelsOf('email', { phone: '0541234567' }, false), []);
  assert.deepEqual(learningChannelsOf('whatsapp', { phone: '0541234567' }, false), ['whatsapp']);
});

test('messages carry the topics, the link and the deadline, in the language the employee played in', () => {
  const lesson = lessonMessage({ language: 'he', name: 'דנה', testName: 'בטיחות', topics: ['עבודה בגובה', 'מצבי חירום'], daysUntilRetest: 2, link: 'https://x/learn/t/lesson/p' });
  assert.match(lesson.text, /עבודה בגובה, מצבי חירום/);
  assert.match(lesson.text, /בעוד יומיים/);
  const retestAtOnce = lessonMessage({ language: 'he', name: 'דנה', testName: 'בטיחות', topics: ['עבודה בגובה'], daysUntilRetest: 0, link: 'https://x' });
  assert.match(retestAtOnce.text, /מיד אחרי הקריאה יישלח אליך מבחן קצר\./);
  assert.match(lessonMessage({ language: 'en', name: 'Dana', testName: 'Safety', topics: ['Height'], daysUntilRetest: 0, link: 'https://x' }).text, /sent to you right after you read it\./);
  assert.match(lesson.html, /dir="rtl"/);
  assert.match(lesson.sms, /https:\/\/x\/learn\/t\/lesson\/p/);
  const english = retestMessage({ language: 'en', name: 'Dana', topics: ['Working at height'], dueAt: new Date('2026-12-06T07:00:00Z'), link: 'https://x/learn/t', reminder: true });
  assert.match(english.subject, /Reminder/);
  assert.match(english.html, /dir="ltr"/);
  const contact = contactMessage({ employeeName: 'דנה', employeeContact: 'd@x.co', testName: 'בטיחות', firstScore: 50, retestScore: 55, passMark: 60, lessonOpened: true, retestDone: true, weakTopics: ['עבודה בגובה'], reportLink: 'https://x' });
  assert.match(contact.text, /מבחן ראשון 50%, מבחן חוזר 55%, סף מעבר 60%/);
  assert.match(contact.text, /\(נפתח\)/);
  assert.match(contactMessage({ employeeName: 'מאיה', employeeContact: 'm@x.co', testName: 'בטיחות', firstScore: 33.3, passMark: 60, lessonOpened: false, retestDone: false, weakTopics: [], reportLink: 'https://x' }).text, /מבחן ראשון 33%, המבחן החוזר לא בוצע/);
  assert.doesNotMatch(contact.text, /העובד|השלים/);
  assert.doesNotMatch(lessonMessage({ language: 'he', name: '<b>', testName: 't', topics: [], daysUntilRetest: 3, link: 'l' }).html, /<b>/);
});

test('a lesson over the word limit, without sources or with unknown sources is sent back', () => {
  const ids = new Set(['D1', 'T1']);
  const text = `${Array.from({ length: 120 }, () => 'מילה').join(' ')}.`;
  assert.deepEqual(lessonProblems({ title: 'כותרת', text, sourceIds: ['D1'] }, 150, ids), []);
  assert.equal(lessonProblems({ title: 'כותרת', text, sourceIds: ['D1'] }, 80, ids).length, 1);
  assert.equal(lessonProblems({ title: '', text, sourceIds: [] }, 150, ids).length, 2);
  assert.equal(lessonProblems({ title: 't', text, sourceIds: ['X9'] }, 150, ids).length, 1);
  assert.deepEqual(sourcesFor(['D1', 'T1', 'P2'], [
    { id: 'D1', title: 'נוהל', documentId: 'd', text: '' },
    { id: 'P2', title: 'נוהל', documentId: 'd', text: '' },
    { id: 'T1', title: 'המבחן', text: '' },
  ]), [{ documentId: 'd', title: 'נוהל' }, { title: 'המבחן' }]);
});

test('the retest and the check read only the documents the lesson was written from', () => {
  const passages = [
    { id: 'D1', title: 'עבודה בגובה', documentId: 'a', text: '' },
    { id: 'D2', title: 'הגנת פרטיות', documentId: 'b', text: '' },
    { id: 'P3', title: 'עבודה בגובה', documentId: 'a', text: '' },
    { id: 'W4', title: 'gov.il', text: '' },
    { id: 'T1', title: 'המבחן', text: '' },
  ];
  const lessonFrom = (...sources: { documentId?: string; title: string }[]) => ({ title: '', text: '', keyPoints: [], sources });
  assert.deepEqual(taughtMaterial(passages, lessonFrom({ documentId: 'a', title: 'עבודה בגובה' })).map((p) => p.id), ['D1', 'P3', 'W4', 'T1']);
  assert.deepEqual(taughtMaterial(passages, lessonFrom({ title: 'המבחן' })), passages);
  assert.deepEqual(taughtMaterial(passages, null), passages);
});

test('a text the model stopped in the middle is sent back with the place it stopped at', () => {
  const whole = ['נועלים את המכונה.', 'מה עושים?', 'אסור לגעת!', 'קראו "סכנה!"', 'פונים למד״א (101).', 'בהצלחה! 👍', 'اتصل بالمشرف؟', 'Ask the manager."', 'השלימו את המשפט:', ''];
  for (const text of whole) assert.equal(cutTextProblem(text), null, text);
  for (const text of ['נועלים את המכונה. יש להזעיק מיד מד', 'כפפות בעובי של 0.3 מ', 'לקוח מפקיד 30,000 ש']) assert.match(cutTextProblem(text) ?? '', new RegExp(`${text.slice(-10)}": finish the sentence`));
  const text = `${Array.from({ length: 60 }, () => 'מילה').join(' ')}. חייגו למד`;
  assert.deepEqual(lessonProblems({ title: 't', text, sourceIds: ['D1'] }, 150, new Set(['D1'])).length, 1);
  assert.deepEqual(lessonProblems({ title: 't', text: `${text}״א.`, sourceIds: ['D1'] }, 150, new Set(['D1'])), []);
});

test('a retest must have the exact count, real topics, and no question copied from the original', () => {
  const question = (text: string, topic = 'עבודה בגובה') => ({ text, answers: ['רתמה', 'קסדה', 'כפפות', 'משקפיים'], correctIndex: 1, explanation: 'הסבר.', topic, sourceIds: ['D1'] });
  const ids = new Set(['D1']);
  const good = [question('מה הגובה שדורש רתמה?'), question('מי מאשר עבודה בגובה?'), question('מתי בודקים את הציוד?')];
  const problems = (questions: unknown[], original: string[] = []) => retestStationProblems('trivia', { questions }, 3, ['עבודה בגובה'], ids, original);
  assert.deepEqual(problems(good, ['שאלה אחרת']), []);
  assert.ok(problems(good.slice(0, 2)).some((p) => p.includes('exactly 3')));
  assert.ok(problems(good, ['מה הגובה שדורש רתמה']).some((p) => p.includes('word for word')));
  assert.ok(problems([...good.slice(0, 2), question('שאלה על נושא אחר?', 'אחר')]).some((p) => p.includes('unknown topic')));
  assert.deepEqual(problems([...good.slice(0, 2), question('לקוח מפקיד 30,000 ש')]).map((p) => p.slice(0, 27)), ['item 3: the text stops with']);
});

test('the original questions become material with their correct answers', () => {
  const games = new Map<string, GameForGrading>([
    ['t', { type: 'trivia', settings: { questions: [{ text: 'מה חובה?', answers: [{ text: 'קסדה', isCorrect: true, explanation: 'מגינה על הראש' }, { text: 'כובע', isCorrect: false }] }] } }],
    ['f', { type: 'trueFalse', settings: { statements: [{ text: 'רתמה רק מעל 10 מטר', isTrue: false, explanation: 'רתמה חובה כבר מעל 2 מטר' }, { text: 'קסדה חובה', isTrue: true }] } }],
  ]);
  assert.deepEqual(originalQuestionsOf(games, 'he'), [
    { text: 'מה חובה?', correctAnswer: 'קסדה', explanation: 'מגינה על הראש' },
    { text: 'רתמה רק מעל 10 מטר', correctAnswer: 'לא נכון', explanation: 'רתמה חובה כבר מעל 2 מטר' },
    { text: 'קסדה חובה', correctAnswer: 'נכון' },
  ]);
});

test('the personal link email carries the link in the employee language and the address is checked first', () => {
  const hebrew = personalLinkMessage({ language: 'he', name: 'דנה', link: 'https://x/learn/abc' });
  assert.match(hebrew.subject, /הקישור לאזור האישי/);
  assert.match(hebrew.html, /dir="rtl"/);
  assert.match(hebrew.html, /https:\/\/x\/learn\/abc/);
  assert.match(personalLinkMessage({ language: 'en', name: 'Dana', link: 'l' }).subject, /personal area/);
  assert.equal(normalizedEmail('  Dana@Example.com '), 'dana@example.com');
  assert.equal(normalizedEmail('not an email'), null);
  assert.equal(normalizedEmail({ $ne: null }), null);
  assert.equal(normalizedEmail(`${'a'.repeat(200)}@x.co`), null);
});

test('the retest opens with its own instructions instead of the route guidelines', () => {
  const hebrew = retestInstructions({ language: 'he', questionCount: 5, topics: ['עבודה בגובה'], secondsPerQuestion: 30, passMark: 60 });
  assert.equal(hebrew.title, 'מבחן חוזר');
  assert.deepEqual(hebrew.missionItems, ['5 שאלות על עבודה בגובה', 'אפשר לבצע את המבחן פעם אחת בלבד']);
  assert.deepEqual(hebrew.guidelineItems, ['לכל שאלה יש 30 שניות', 'כדי לעבור צריך לפחות 60%']);
  assert.deepEqual(retestInstructions({ language: 'en', questionCount: 3, topics: [], passMark: 70 }).guidelineItems, ['You need at least 70% to pass']);
});

test('a retest counts only when the report belongs to the employee', () => {
  assert.equal(belongsToEmployee({ email: 'Dana@Example.com' }, { email: 'dana@example.com' }), true);
  assert.equal(belongsToEmployee({ phoneNumber: '0501234567' }, { phone: '0501234567' }), true);
  assert.equal(belongsToEmployee({ email: 'other@example.com' }, { email: 'dana@example.com' }), false);
  assert.equal(belongsToEmployee({}, { email: 'dana@example.com' }), false);
  assert.equal(belongsToEmployee({ email: 'dana@example.com' }, null), false);
});

test('the report counts failures, passes after learning and what needs attention', () => {
  const counters = countersFor([
    { status: 'passed_first', firstScore: 80 }, { status: 'pending' }, { status: 'lesson_sent', firstScore: 40 }, { status: 'passed', firstScore: 50 },
    { status: 'failed_again', firstScore: 30 }, { status: 'no_response', firstScore: 20 }, { status: 'awaiting_approval', firstScore: 50 },
    { status: 'cancelled' }, { status: 'cancelled', firstScore: 10 },
  ], 12);
  assert.deepEqual(counters, { tested: 12, failedFirst: 6, passedAfter: 1, needsAttention: 3, inProgress: 2, refreshes: 0, refreshPassed: 0 });
});

const homeSettings = { passMark: 60, retestQuestions: 5, channel: 'email' as const, daysToComplete: 3, sendHour: 9 };

function homeProcess(id: string, status: HomeProcess['status'], extra: Partial<HomeProcess> = {}): HomeProcess {
  return { _id: id, activityId: `a-${id}`, status, createdAt: new Date('2026-11-30T10:00:00Z'), settings: homeSettings, ...extra };
}

test('worker home: the worker never sees an internal status', () => {
  const now = new Date('2026-12-02T10:00:00Z');
  for (const status of ['pending', 'analyzing', 'awaiting_approval', 'scheduled'] as const) assert.equal(stageOf({ status }, now), 'preparing');
  assert.equal(stageOf({ status: 'lesson_sent' }, now), 'lesson');
  assert.equal(stageOf({ status: 'retest_sent', retest: { dueAt: new Date('2026-12-05T07:00:00Z') } }, now), 'retest');
  assert.equal(stageOf({ status: 'retest_sent', retest: { dueAt: new Date('2026-12-05T07:00:00Z'), reportId: 'r1' } }, now), 'checking');
  assert.equal(stageOf({ status: 'retest_sent', retest: { dueAt: new Date('2026-12-01T07:00:00Z') } }, now), 'not_passed');
  assert.equal(stageOf({ status: 'passed_first' }, now), 'passed');
  assert.equal(stageOf({ status: 'no_response' }, now), 'not_passed');
  assert.equal(stageOf({ status: 'error' }, now), null);
  assert.equal(stageOf({ status: 'cancelled' }, now), null);
});

test('worker home: the top card is the open process, else a recent result, else nothing', () => {
  const now = new Date('2026-12-20T10:00:00Z');
  const open = homeProcess('open', 'lesson_sent', { createdAt: new Date('2026-12-01T10:00:00Z') });
  const recent = homeProcess('recent', 'passed', { createdAt: new Date('2026-12-10T10:00:00Z'), closedAt: new Date('2026-12-15T10:00:00Z') });
  const old = homeProcess('old', 'failed_again', { closedAt: new Date('2026-12-01T10:00:00Z') });
  assert.equal(pickCurrent([recent, open, old], now)?._id, 'open');
  assert.equal(pickCurrent([recent, old], now)?._id, 'recent');
  assert.equal(pickCurrent([old], now), null);
  assert.equal(pickCurrent([homeProcess('e', 'error'), homeProcess('c', 'cancelled')], now), null);
});

test('worker home: an open retest comes before a newer lesson, the one due first on top', () => {
  const now = new Date('2026-12-20T10:00:00Z');
  const newLesson = homeProcess('lesson', 'lesson_sent', { createdAt: new Date('2026-12-19T10:00:00Z') });
  const lateRetest = homeProcess('late', 'retest_sent', { createdAt: new Date('2026-12-18T10:00:00Z'), retest: { dueAt: new Date('2026-12-23T07:00:00Z') } });
  const soonRetest = homeProcess('soon', 'retest_sent', { createdAt: new Date('2026-12-10T10:00:00Z'), retest: { dueAt: new Date('2026-12-21T07:00:00Z') } });
  assert.equal(pickCurrent([newLesson, soonRetest], now)?._id, 'soon');
  assert.equal(pickCurrent([newLesson, lateRetest, soonRetest], now)?._id, 'soon');
  const taken = homeProcess('taken', 'retest_sent', { retest: { dueAt: new Date('2026-12-21T07:00:00Z'), reportId: 'r1' } });
  assert.equal(pickCurrent([newLesson, taken], now)?._id, 'lesson');
});

test('worker home: topics weakest first, reading time, scores and the retest window', () => {
  assert.deepEqual(topicsWeakFirst([
    { topic: 'ok', correct: 2, total: 2, percent: 100, weak: false },
    { topic: 'some', correct: 1, total: 3, percent: 33, weak: true },
    { topic: 'none', correct: 0, total: 4, percent: 0, weak: true },
  ]).map((t) => t.topic), ['none', 'some', 'ok']);
  assert.equal(readingMinutes(''), 1);
  assert.equal(readingMinutes(Array(400).fill('מילה').join(' ')), 3);
  const now = new Date('2026-11-30T12:00:00Z');
  const view = processView(homeProcess('p', 'lesson_sent', {
    firstScore: 33.3,
    lesson: { text: 'קצר' },
    lessonSentAt: now,
    retest: { questions: [], scheduledAt: new Date('2026-12-02T07:00:00Z') },
  }), 'מבחן', null, 'boss@example.com', now);
  assert.equal(view?.stage, 'lesson');
  assert.equal(view?.firstScore, 33);
  assert.deepEqual(view?.lesson, { minutes: 1, opened: false, read: false });
  assert.equal(view?.retest.questionCount, 5);
  assert.equal(view?.retest.dueAt?.toISOString(), '2026-12-05T07:00:00.000Z');
  assert.equal(view?.contactEmail, undefined);
  const failed = processView(homeProcess('f', 'failed_again', { retest: { score: 20, topics: [{ topic: 'x', correct: 0, total: 2, percent: 0, weak: true }] } }), 'מבחן', null, 'boss@example.com', now);
  assert.equal(failed?.contactEmail, 'boss@example.com');
  assert.deepEqual(failed?.topics.map((t) => t.topic), ['x']);
  assert.equal(processView(homeProcess('p2', 'passed', { retest: { score: 80.4 } }), 'מבחן', null, '', now)?.score, 80);
});

test('worker home: history lists passed tests other than the top card', () => {
  const names = new Map([['a-1', 'הדרכת קליטה'], ['a-2', 'מבחן בטיחות']]);
  const items = historyOf([
    homeProcess('2', 'passed', { retest: { score: 100 }, closedAt: new Date('2026-12-05T07:00:00Z') }),
    homeProcess('1', 'passed_first', { firstScore: 91.7 }),
    homeProcess('3', 'failed_again'),
  ], '2', names);
  assert.deepEqual(items.map((i) => [i.id, i.testName, i.score]), [['1', 'הדרכת קליטה', 91]]);
});

test('worker lesson: weak topics only, sources marked by origin, and the retest window', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  const view = lessonView({
    ...homeProcess('p', 'lesson_sent', {
      topics: [
        { topic: 'עבודה בגובה', correct: 2, total: 3, percent: 67, weak: false },
        { topic: 'ציוד מגן אישי', correct: 0, total: 2, percent: 0, weak: true },
        { topic: 'דיווח', correct: 0, total: 1, percent: 0, weak: true },
      ],
      lessonSentAt: now,
      retest: { questions: [], scheduledAt: new Date('2026-12-02T07:00:00Z') },
    }),
    language: 'he',
    lesson: { title: 'כותרת', text: 'קצר', keyPoints: ['א', 'ב'], sources: [{ documentId: 'd1', title: 'נוהל' }, { title: 'המבחן' }] },
  }, { name: 'ron.alon', language: 'en', testName: 'מבחן', organization: 'ארגון', theme: null, now });
  assert.equal(view.language, 'en');
  assert.equal(view.stage, 'lesson');
  assert.deepEqual(view.weakTopics.map((t) => t.topic), ['ציוד מגן אישי', 'דיווח']);
  assert.deepEqual(view.sources, [{ title: 'נוהל', fromDocument: true }, { title: 'המבחן', fromDocument: false }]);
  assert.deepEqual(view.keyPoints, ['א', 'ב']);
  assert.equal(view.retest.opensAt?.toISOString(), '2026-12-02T07:00:00.000Z');
  assert.equal(view.retest.dueAt?.toISOString(), '2026-12-05T07:00:00.000Z');
});

test('worker result: a passed retest shows before and after per topic, a first pass its own score', () => {
  const ctx = { name: 'ron', language: 'he' as const, testName: 'מבחן', theme: null };
  const retest = resultView({
    ...homeProcess('r', 'passed', {
      firstScore: 33.3,
      topics: [
        { topic: 'גובה', correct: 0, total: 4, percent: 0, weak: true },
        { topic: 'מפגע', correct: 1, total: 3, percent: 33, weak: true },
        { topic: 'ציוד', correct: 2, total: 2, percent: 100, weak: false },
      ],
      retest: { questions: [1, 2, 3, 4, 5], score: 80, topics: [
        { topic: 'מפגע', correct: 2, total: 2, percent: 100, weak: false },
        { topic: 'גובה', correct: 2, total: 3, percent: 67, weak: false },
      ] },
    }),
    language: 'he',
  }, ctx);
  assert.equal(retest?.kind, 'retest');
  assert.equal(retest?.score, 80);
  assert.deepEqual([retest?.correct, retest?.total], [4, 5]);
  assert.deepEqual(retest?.topics.map((t) => [t.topic, t.before?.correct, t.before?.total, t.after.correct, t.after.total]), [['גובה', 0, 4, 2, 3], ['מפגע', 1, 3, 2, 2]]);
  const first = resultView({ ...homeProcess('f', 'passed_first', { firstScore: 83.3 }), language: 'he', answeredCount: 6 }, ctx);
  assert.deepEqual([first?.kind, first?.score, first?.correct, first?.total, first?.topics.length], ['first', 83, 5, 6, 0]);
  assert.equal(resultView({ ...homeProcess('x', 'failed_again'), language: 'he' }, ctx), null);
});

test('the retest waits for the lesson: the email says so, and the home view knows whether it was read', () => {
  const dueAt = new Date('2026-12-05T07:00:00Z');
  const unread = retestMessage({ language: 'he', name: 'רון', topics: ['גובה'], dueAt, link: 'https://x', reminder: false, lessonRead: false });
  assert.match(unread.text, /אחרי שקוראים את השיעור/);
  const read = retestMessage({ language: 'he', name: 'רון', topics: ['גובה'], dueAt, link: 'https://x', reminder: true, lessonRead: true });
  assert.doesNotMatch(read.text, /אחרי שקוראים את השיעור/);
  assert.match(retestMessage({ language: 'en', name: 'Ron', topics: ['x'], dueAt, link: 'https://x', reminder: false, lessonRead: false }).text, /once you have read the short lesson/);
  const now = new Date('2026-12-02T08:00:00Z');
  const base = { lesson: { text: 'a' }, lessonSentAt: now, lessonOpenedAt: now, retest: { questions: [], dueAt } };
  assert.deepEqual(processView(homeProcess('a', 'retest_sent', base), 'מבחן', null, '', now)?.lesson, { minutes: 1, opened: true, read: false });
  assert.equal(processView(homeProcess('b', 'retest_sent', { ...base, lessonReadAt: now }), 'מבחן', null, '', now)?.lesson?.read, true);
});

test('learning sends: a failed send waits longer each time, up to two hours, and gives up after about ten', () => {
  const minutes = [1, 2, 3, 4, 5, 6, 10].map((n) => sendRetryDelayMs(n) / 60_000);
  assert.deepEqual(minutes, [5, 10, 20, 40, 80, 120, 120]);
  const hoursBeforeGivingUp = Array.from({ length: 9 }, (_, i) => sendRetryDelayMs(i + 1)).reduce((a, b) => a + b, 0) / 3_600_000;
  assert.ok(hoursBeforeGivingUp > 8, `only ${hoursBeforeGivingUp} hours of retries`);
});

test('learning retry: a process in error picks up at the step that failed', () => {
  const at = new Date('2026-12-17T09:00:00Z');
  assert.equal(resumeStatusOf({ retest: { questions: [] } }), 'pending');
  assert.equal(resumeStatusOf({ retest: { questions: [], scheduledAt: at } }), 'scheduled');
  assert.equal(resumeStatusOf({ lessonSentAt: at, retest: { questions: [], scheduledAt: at } }), 'lesson_sent');
  assert.equal(resumeStatusOf({ lessonSentAt: at, retest: { questions: [], scheduledAt: at, sentAt: at } }), null);
});

test('learning analyses: no more than the limit run at once, and every one still runs', async () => {
  const limit = parallelLimit(2);
  let running = 0;
  let peak = 0;
  const done = await Promise.all(Array.from({ length: 7 }, (_, i) => limit(async () => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    running -= 1;
    if (i === 3) throw new Error('boom');
    return i;
  }).catch(() => -1)));
  assert.equal(peak, 2);
  assert.deepEqual(done, [0, 1, 2, -1, 4, 5, 6]);
});

test('every retest item needs proof from the lesson, a close rewording passes and an invented one does not', () => {
  const passages = [{ id: 'D1', title: 'Hours', text: 'A driver must rest at least 9 hours between two working days, of which at least 7 hours are continuous sleep. Engines are switched off in every break.' }];
  const lesson = { title: 'Rest', text: 'A driver must rest at least 9 hours between two working days, of which at least 7 hours are continuous sleep.', keyPoints: ['Rest 9 hours'], sources: [] };
  const items = (proofs: string[]) => ({ questions: proofs.map((proof) => ({ proof, text: 'q', answers: ['a', 'b', 'c', 'd'], correctIndex: 0, topic: 't' })) });
  const fromLesson = proofSourceOf(passages, lesson);
  assert.deepEqual(proofProblems('trivia', items(['A driver must rest at least 9 hours between two working days.']), fromLesson), []);
  assert.deepEqual(proofProblems('trivia', items(['Drivers rest at least 9 hours between working days, 7 of them sleeping.']), fromLesson), []);
  assert.deepEqual(proofProblems('trivia', items(['Engines are switched off in every break.']), fromLesson), ['item 1: its proof is not a sentence from the lesson']);
  assert.deepEqual(proofProblems('trivia', items(['Engines are switched off in every break.']), proofSourceOf(passages, null)), []);
  assert.deepEqual(proofProblems('trivia', items(['Every driver reports to human resources after an accident.']), proofSourceOf(passages, null)), ['item 1: its proof is not a sentence from the passages']);
});

test('the lesson is cut into numbered sentences a retest item can point to', () => {
  const lesson = { text: 'A driver rests 9 hours a day. Engines are off in every break.\nAsk the manager first! Ok.', keyPoints: ['Rest 9 hours a day', 'Rest 9 hours a day'] };
  assert.deepEqual(lessonSentences(lesson), ['A driver rests 9 hours a day.', 'Engines are off in every break.', 'Ask the manager first!', 'Rest 9 hours a day']);
});

test('a retest item that points to a lesson sentence gets that sentence as its proof', () => {
  const sentences = ['A driver rests 9 hours a day.', 'Engines are off in every break.'];
  const content = { questions: [{ proof: 2, text: 'q1' }, { proof: '1', text: 'q2' }, { proof: 7, text: 'q3' }] };
  const out = withProofSentences('trivia', content, sentences) as { questions: { proof: string }[] };
  assert.deepEqual(out.questions.map((q) => q.proof), ['Engines are off in every break.', 'A driver rests 9 hours a day.', '']);
  assert.deepEqual(proofProblems('trivia', out, { where: 'the lesson', texts: sentences }), ['item 3: its proof is not a sentence from the lesson']);
  assert.equal(withProofSentences('trivia', content, []), content);
});
