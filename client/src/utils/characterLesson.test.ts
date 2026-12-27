import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_LESSON_STYLE, emptyLesson, emptyQuestion, isLessonStyle, LESSON_STYLES, lessonFrom, lessonLines, lessonProblem, lessonToSave,
  lessonWithSample, quickSteps, readingTime, typingTime, type CharacterLessonSettings,
} from './characterLesson';

const question = { text: 'What now?', answers: ['Go', 'Stop', 'Wait'], correct: 1, explanation: 'Stop first.' };

const lesson = (patch: Partial<CharacterLessonSettings> = {}): CharacterLessonSettings => ({
  ...emptyLesson(),
  characterName: 'Ronit',
  title: 'Heights',
  intro: 'Hi',
  points: [{ title: 'A', text: 'First' }, { title: 'B', text: 'Second' }],
  takeaway: 'Stay down',
  question,
  ...patch,
});

test('a lesson with a missing or unknown design opens in the default one', () => {
  assert.equal(lessonFrom(undefined).style, DEFAULT_LESSON_STYLE);
  assert.equal(lessonFrom({ style: 'opera' }).style, DEFAULT_LESSON_STYLE);
  for (const style of LESSON_STYLES) assert.equal(lessonFrom({ style }).style, style);
  assert.equal(isLessonStyle(null), false);
});

test('broken settings load as an empty lesson instead of crashing', () => {
  const loaded = lessonFrom({ title: 7, points: 'x', question: [], characterImage: null });
  assert.equal(loaded.title, '');
  assert.deepEqual(loaded.points, []);
  assert.equal(loaded.question, null);
  assert.equal(loaded.characterImage, '');
  assert.deepEqual(lessonFrom({ points: [null, { text: 'x' }] }).points, [{ title: '', text: '' }, { title: '', text: 'x' }]);
});

test('a correct answer outside the list falls back to the first one', () => {
  assert.equal(lessonFrom({ question: { ...question, correct: 9 } }).question?.correct, 0);
  assert.equal(lessonFrom({ question: { ...question, correct: 2 } }).question?.correct, 2);
});

test('saving trims the text, drops empty points and survives a round trip', () => {
  const saved = lessonToSave(lesson({ title: ' Heights ', points: [{ title: ' A ', text: ' First ' }, { title: 'only a title', text: ' ' }, { title: '', text: 'Second' }] }));
  assert.equal(saved.title, 'Heights');
  assert.deepEqual(saved.points, [{ title: 'A', text: 'First' }, { title: '', text: 'Second' }]);
  assert.deepEqual(lessonFrom({ ...saved }), saved);
});

test('a lesson needs a subject, two points and a whole question', () => {
  assert.equal(lessonProblem(lesson()), null);
  assert.equal(lessonProblem(lesson({ question: null })), null);
  assert.equal(lessonProblem(lesson({ title: ' ' })), 'title');
  assert.equal(lessonProblem(lesson({ points: [{ title: 'A', text: 'First' }, { title: 'B', text: '' }] })), 'points');
  assert.equal(lessonProblem(lesson({ question: emptyQuestion() })), 'question');
  assert.equal(lessonProblem(lesson({ question: { ...question, answers: ['Go', 'Go', 'Wait'] } })), 'question');
});

test('the lines are the opening, the points and the takeaway, without blanks', () => {
  assert.deepEqual(lessonLines(lesson()), ['Hi', 'First', 'Second', 'Stay down']);
  assert.deepEqual(lessonLines(lesson({ intro: '', takeaway: ' ' })), ['First', 'Second']);
});

test('the quick design skips the steps that have no content', () => {
  assert.deepEqual(quickSteps(lesson()), ['see', 'learn', 'check', 'remember']);
  assert.deepEqual(quickSteps(lesson({ question: null, takeaway: '' })), ['see', 'learn']);
});

test('the preview borrows the sample only until there is real content', () => {
  const sample = lesson({ title: 'Sample', characterName: 'Dana', characterRole: 'Guide' });
  assert.equal(lessonWithSample(emptyLesson(), sample).title, 'Sample');
  assert.equal(lessonWithSample(emptyLesson(), sample).question, question);
  const mine = lessonWithSample({ ...emptyLesson(), title: 'Mine', style: 'cards' }, sample);
  assert.equal(mine.title, 'Mine');
  assert.equal(mine.style, 'cards');
  assert.deepEqual(mine.points, []);
  assert.equal(mine.characterName, 'Dana');
});

test('a longer message takes longer to type and to read', () => {
  assert.ok(typingTime('x'.repeat(80)) > typingTime('x'));
  assert.equal(typingTime('x'.repeat(5000)), typingTime('x'.repeat(9000)));
  assert.ok(readingTime('x'.repeat(80)) > readingTime('x'));
});
