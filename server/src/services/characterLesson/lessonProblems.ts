import { normalizeForCompare } from '../aiAgent/stationFormats';
import { cutTextProblem, isQuotedFrom, quotedShare } from '../learning/content';
import type { TestPoint } from './testPoints';
import type { WrittenLesson } from './types';

export const POINT_COUNT = { min: 2, max: 4, written: 3 };
export const ANSWER_COUNT = 3;
export const LESSON_LIMITS = { title: 40, intro: 90, pointTitle: 24, pointText: 170, question: 120, answer: 60, explanation: 140, takeaway: 90, name: 20, role: 30 };

const HARD_LIMIT = 1.2;
const COPIED_SHARE = 0.6;
const ANSWER_WORDS_WORTH_HIDING = 5;

export interface LessonProblem {
  key: string;
  text: string;
  blocking: boolean;
}

export interface LessonSource {
  passages: string[];
  test: TestPoint[];
}

interface Field {
  name: string;
  value: string;
  limit: number;
  sentence: boolean;
}

function fieldsOf({ title, intro, points, question, takeaway, character }: WrittenLesson): Field[] {
  const field = (name: string, value: string, limit: number, sentence = false): Field => ({ name, value, limit, sentence });
  return [
    field('character name', character.name, LESSON_LIMITS.name),
    field('character role', character.role, LESSON_LIMITS.role),
    field('title', title, LESSON_LIMITS.title),
    field('intro', intro, LESSON_LIMITS.intro, true),
    ...points.flatMap((point, i) => [field(`point ${i + 1} title`, point.title, LESSON_LIMITS.pointTitle), field(`point ${i + 1} text`, point.text, LESSON_LIMITS.pointText, true)]),
    field('question', question.text, LESSON_LIMITS.question, true),
    ...question.answers.map((answer, i) => field(`answer ${i + 1}`, answer, LESSON_LIMITS.answer)),
    field('explanation', question.explanation, LESSON_LIMITS.explanation, true),
    field('takeaway', takeaway, LESSON_LIMITS.takeaway, true),
  ];
}

function fieldProblems({ name, value, limit, sentence }: Field): LessonProblem[] {
  if (!value) return [{ key: `${name} empty`, text: `the ${name} is empty`, blocking: true }];
  const problems: LessonProblem[] = [];
  if (value.length > limit) {
    const blocking = value.length > limit * HARD_LIMIT;
    problems.push({ key: `${name} ${blocking ? 'far too long' : 'too long'}`, text: `the ${name} has ${value.length} characters, the limit is ${limit}`, blocking });
  }
  const cut = sentence ? cutTextProblem(value) : null;
  if (cut) problems.push({ key: `${name} cut`, text: `${name}: ${cut}`, blocking: true });
  return problems;
}

function shapeProblems({ points, question, character }: WrittenLesson): LessonProblem[] {
  const problems: LessonProblem[] = [];
  const add = (key: string, text: string) => problems.push({ key, text, blocking: true });
  if (points.length < POINT_COUNT.min || points.length > POINT_COUNT.max) add('points count', `${points.length} points, exactly ${POINT_COUNT.written} are needed`);
  if (question.answers.length !== ANSWER_COUNT) add('answers count', `${question.answers.length} answers, exactly ${ANSWER_COUNT} are needed`);
  if (new Set(question.answers.map(normalizeForCompare)).size !== question.answers.length) add('answers repeat', 'two answers of the question are the same');
  if (!Number.isInteger(question.correct) || question.correct < 0 || question.correct >= question.answers.length) add('correct answer', 'correctIndex does not point at an answer');
  if (!character.look) add('character look', 'the look of the character is empty');
  return problems;
}

function wordsIn(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function spokenTexts({ intro, points, question, takeaway }: WrittenLesson): string[] {
  return [intro, ...points.map((point) => point.text), question.text, ...question.answers, question.explanation, takeaway];
}

function taughtTexts({ intro, points, question, takeaway }: WrittenLesson): string[] {
  return [intro, ...points.flatMap((point) => [point.title, point.text]), question.answers[question.correct] ?? '', question.explanation, takeaway];
}

function givenAwayProblems(lesson: WrittenLesson, test: TestPoint[]): LessonProblem[] {
  const texts = spokenTexts(lesson).map(normalizeForCompare);
  const whole = texts.join(' ');
  return test.flatMap(({ text, answer }): LessonProblem[] => {
    const hidden = normalizeForCompare(answer);
    return [
      ...(quotedShare(text, whole) >= COPIED_SHARE ? [{ key: `quotes ${text}`, text: `the lesson repeats a test question almost word for word: "${text}". Say it in other words, on another situation`, blocking: true }] : []),
      ...(wordsIn(answer) >= ANSWER_WORDS_WORTH_HIDING && texts.some((each) => each.includes(hidden)) ? [{ key: `answers ${answer}`, text: `the lesson gives a test answer word for word: "${answer}". Teach the same rule in other words`, blocking: true }] : []),
    ];
  });
}

const NUMBER = /\d+(?:[.,]\d+)*/g;

function numbersIn(text: string): string[] {
  return text.match(NUMBER) ?? [];
}

function sourceProblems(lesson: WrittenLesson, passages: string[]): LessonProblem[] {
  const source = passages.join('\n');
  const known = new Set(numbersIn(source));
  const invented = [...new Set(taughtTexts(lesson).flatMap(numbersIn))].filter((number) => !known.has(number));
  const compared = normalizeForCompare(source);
  return [
    ...lesson.points.flatMap((_, i) => (isQuotedFrom(lesson.proofs[i] ?? '', compared) ? [] : [{ key: `proof ${i + 1}`, text: `point ${i + 1}: its proof is not a sentence from the passages`, blocking: true }])),
    ...invented.map((number) => ({ key: `number ${number}`, text: `the number ${number} is not in the passages`, blocking: false })),
  ];
}

export function lessonProblems(lesson: WrittenLesson, source: LessonSource): LessonProblem[] {
  return [...shapeProblems(lesson), ...fieldsOf(lesson).flatMap(fieldProblems), ...givenAwayProblems(lesson, source.test), ...sourceProblems(lesson, source.passages)];
}

export function isPublishable(problems: LessonProblem[]): boolean {
  return problems.every((problem) => !problem.blocking);
}
