import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectAnswers, passes, scoreOf, topicScores, withTopics, answerKey, type GameForGrading } from './gaps';
import { israelDayAt, personalAreaOpen, reminderAt, retestDueAt, retestSendAt } from './schedule';
import { channelsFor, learningBlockers, sanitizeLearningSettings, DEFAULT_LEARNING_SETTINGS } from './settings';
import { contactMessage, lessonMessage, retestMessage } from './messages';
import { lessonProblems, retestProblems, sourcesFor } from './content';
import { countersFor } from './report';
import { belongsToEmployee, originalQuestionsOf } from './processRunner';
import { OPEN_STATUSES } from './types';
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
});

test('the channel falls back to what the employee has', () => {
  assert.deepEqual(channelsFor('both', { email: 'a@b.co', phone: '050' }), ['email', 'sms']);
  assert.deepEqual(channelsFor('sms', { email: 'a@b.co' }), ['email']);
  assert.deepEqual(channelsFor('email', {}), []);
});

test('messages carry the topics, the link and the deadline, in the language the employee played in', () => {
  const lesson = lessonMessage({ language: 'he', name: 'דנה', testName: 'בטיחות', topics: ['עבודה בגובה', 'מצבי חירום'], daysUntilRetest: 2, link: 'https://x/learn/t/lesson/p' });
  assert.match(lesson.text, /עבודה בגובה, מצבי חירום/);
  assert.match(lesson.text, /בעוד יומיים/);
  assert.match(lesson.html, /dir="rtl"/);
  assert.match(lesson.sms, /https:\/\/x\/learn\/t\/lesson\/p/);
  const english = retestMessage({ language: 'en', name: 'Dana', topics: ['Working at height'], dueAt: new Date('2026-12-06T07:00:00Z'), link: 'https://x/learn/t', reminder: true });
  assert.match(english.subject, /Reminder/);
  assert.match(english.html, /dir="ltr"/);
  const contact = contactMessage({ employeeName: 'דנה', employeeContact: 'd@x.co', testName: 'בטיחות', firstScore: 50, retestScore: 55, passMark: 60, lessonOpened: true, retestDone: true, weakTopics: ['עבודה בגובה'], reportLink: 'https://x' });
  assert.match(contact.text, /מבחן ראשון 50%, מבחן חוזר 55%, סף מעבר 60%/);
  assert.match(contact.text, /\(נפתח\)/);
  assert.doesNotMatch(lessonMessage({ language: 'he', name: '<b>', testName: 't', topics: [], daysUntilRetest: 3, link: 'l' }).html, /<b>/);
});

test('a lesson over the word limit, without sources or with unknown sources is sent back', () => {
  const ids = new Set(['D1', 'T1']);
  const text = Array.from({ length: 120 }, () => 'מילה').join(' ');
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

test('a retest must have the exact count, real topics, and no question copied from the original', () => {
  const question = (text: string, topic = 'עבודה בגובה') => ({ text, answers: ['א', 'ב', 'ג', 'ד'], correctIndex: 1, explanation: 'הסבר', topic, sourceIds: ['D1'] });
  const ids = new Set(['D1']);
  const good = [question('מה הגובה שדורש רתמה?'), question('מי מאשר עבודה בגובה?'), question('מתי בודקים את הציוד?')];
  assert.deepEqual(retestProblems(good, 3, ['עבודה בגובה'], ids, ['שאלה אחרת']), []);
  assert.ok(retestProblems(good.slice(0, 2), 3, ['עבודה בגובה'], ids, []).some((p) => p.includes('exactly 3')));
  assert.ok(retestProblems(good, 3, ['עבודה בגובה'], ids, ['מה הגובה שדורש רתמה']).some((p) => p.includes('word for word')));
  assert.ok(retestProblems([...good.slice(0, 2), question('שאלה על נושא אחר?', 'אחר')], 3, ['עבודה בגובה'], ids, []).some((p) => p.includes('unknown topic')));
});

test('the original questions become material with their correct answers', () => {
  const games = new Map<string, GameForGrading>([
    ['t', { type: 'trivia', settings: { questions: [{ text: 'מה חובה?', answers: [{ text: 'קסדה', isCorrect: true, explanation: 'מגינה על הראש' }, { text: 'כובע', isCorrect: false }] }] } }],
    ['f', { type: 'trueFalse', settings: { statements: [{ text: 'רתמה רק מעל 10 מטר', isTrue: false }] } }],
  ]);
  assert.deepEqual(originalQuestionsOf(games, 'he'), [
    { text: 'מה חובה?', correctAnswer: 'קסדה', explanation: 'מגינה על הראש' },
    { text: 'רתמה רק מעל 10 מטר', correctAnswer: 'לא נכון' },
  ]);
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
  assert.deepEqual(counters, { tested: 12, failedFirst: 6, passedAfter: 1, needsAttention: 3, inProgress: 2 });
});
