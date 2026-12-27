import { EDITOR_CALL, generate, IncompleteAnswer, parseJson, type GenerateOptions } from '../aiAgent/gemini';
import { cleanContent } from '../aiAgent/stationFormats';
import { writerOf } from '../learning/content';
import { addsNoProblem, applyFixes, isItem, type Item } from '../learning/packageReview';
import { ANSWER_COUNT, isPublishable, lessonProblems, type LessonProblem, type LessonSource } from './lessonProblems';
import { CHECK_SCHEMA, checkPrompt, LESSON_SCHEMA, TEXT_PARTS, writePrompt, type LessonInput } from './prompts';
import type { WrittenLesson } from './types';

const WRITE_ATTEMPTS = 3;
const ENOUGH_ATTEMPTS = 2;
const WRITE_CALL = { timeoutMs: 60_000, attempts: 2 };
const WRITING_TIME_MS = 150_000;

const PEOPLE = [
  'A woman of about 30',
  'A man of about 45',
  'A woman of about 50',
  'A man of about 30',
  'A woman of about 40',
  'A man of about 60',
];

export interface LessonVariety {
  person: string;
  correctAt: number;
}

export function pickVariety(random: () => number = Math.random): LessonVariety {
  return { person: PEOPLE[Math.floor(random() * PEOPLE.length)], correctAt: Math.floor(random() * ANSWER_COUNT) };
}

export interface LessonResult {
  lesson: WrittenLesson | null;
  costUsd: number;
  problems: string[];
}

const itemOf = (value: unknown): Item => (isItem(value) ? value : {});
const itemsOf = (value: unknown): Item[] => (Array.isArray(value) ? value.filter(isItem) : []);
const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const textsOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(textOf) : []);

export function lessonFrom(answer: string, correctAt: number): WrittenLesson {
  const parsed = cleanContent(itemOf(parseJson<unknown>(answer)));
  const character = itemOf(parsed.character);
  const question = itemOf(parsed.question);
  const points = itemsOf(parsed.points);
  const answers = textsOf(question.wrong);
  answers.splice(correctAt, 0, textOf(question.correct));
  return {
    character: { name: textOf(character.name), role: textOf(character.role), look: textOf(character.look) },
    title: textOf(parsed.title),
    intro: textOf(parsed.intro),
    points: points.map(({ title, text }) => ({ title: textOf(title), text: textOf(text) })),
    proofs: points.map(({ proof }) => textOf(proof)),
    question: { text: textOf(question.text), answers, correct: Math.min(correctAt, answers.length - 1), explanation: textOf(question.explanation) },
    takeaway: textOf(parsed.takeaway),
  };
}

export function lessonSource(input: LessonInput): LessonSource {
  return { passages: input.passages.map((passage) => passage.text), test: input.test };
}

async function askFor(prompt: string, options: Omit<GenerateOptions, 'contents'>) {
  return generate({ contents: [{ role: 'user', parts: [{ text: prompt }] }], ...options });
}

function lostCost(err: unknown): number {
  return err instanceof IncompleteAnswer ? err.costUsd : 0;
}

export async function writeLesson(input: LessonInput, correctAt: number, now: () => number = Date.now): Promise<LessonResult> {
  const source = lessonSource(input);
  const stopAt = now() + WRITING_TIME_MS;
  let best: { lesson: WrittenLesson; problems: LessonProblem[] } | null = null;
  let problems: string[] = [];
  let costUsd = 0;
  for (let attempt = 1; attempt <= WRITE_ATTEMPTS && now() < stopAt; attempt += 1) {
    if (best && attempt > ENOUGH_ATTEMPTS) break;
    try {
      const response = await askFor(writePrompt(input, problems), { jsonSchema: LESSON_SCHEMA, temperature: 0.4, ...writerOf(attempt), ...WRITE_CALL });
      costUsd += response.costUsd;
      const lesson = lessonFrom(response.text, correctAt);
      const found = lessonProblems(lesson, source);
      problems = found.map((problem) => problem.text);
      if (isPublishable(found) && (!best || found.length < best.problems.length)) best = { lesson, problems: found };
      if (found.length === 0) break;
    } catch (err) {
      costUsd += lostCost(err);
      problems = best ? problems : [err instanceof Error ? err.message : String(err)];
      if (!(err instanceof IncompleteAnswer)) break;
    }
  }
  return { lesson: best?.lesson ?? null, costUsd, problems: best ? best.problems.map((problem) => problem.text) : problems };
}

function withFix(lesson: WrittenLesson, fix: Item): WrittenLesson | null {
  const text = textOf(fix.text);
  if (!text) return null;
  const part = TEXT_PARTS.find((name) => name === fix.part);
  if (part === 'role') return { ...lesson, character: { ...lesson.character, role: text } };
  if (part) return { ...lesson, [part]: text };
  if (fix.part === 'point') {
    const at = Number(fix.index) - 1;
    if (!lesson.points[at]) return null;
    return { ...lesson, points: lesson.points.map((point, i) => (i === at ? { title: textOf(fix.title) || point.title, text } : point)) };
  }
  if (fix.part !== 'question') return null;
  const { question } = lesson;
  const answers = textsOf(fix.answers);
  return {
    ...lesson,
    question: {
      text,
      answers: answers.length > 0 ? answers : question.answers,
      correct: answers.length > 0 && Number.isInteger(fix.correctIndex) ? Number(fix.correctIndex) : question.correct,
      explanation: textOf(fix.explanation) || question.explanation,
    },
  };
}

export function applyLessonFixes(lesson: WrittenLesson, fixes: unknown[], source: LessonSource): { lesson: WrittenLesson; fixed: string[] } {
  const keysOf = (each: WrittenLesson) => lessonProblems(each, source).map((problem) => problem.key);
  const fixed: string[] = [];
  let current = lesson;
  applyFixes(cleanContent(fixes.filter(isItem)), (fix) => {
    const next = withFix(current, fix);
    if (!next || JSON.stringify(next) === JSON.stringify(current) || !addsNoProblem(keysOf(current), keysOf(next))) return false;
    current = next;
    fixed.push(`${fix.part}${fix.part === 'point' ? ` ${fix.index}` : ''}: ${textOf(fix.problem)}`);
    return true;
  });
  return { lesson: current, fixed };
}

export interface LessonCheck {
  lesson: WrittenLesson;
  fixed: string[];
  completed: boolean;
  costUsd: number;
}

export async function checkLesson(input: LessonInput, lesson: WrittenLesson): Promise<LessonCheck> {
  const asWritten = (costUsd: number): LessonCheck => ({ lesson, fixed: [], completed: false, costUsd });
  try {
    const { text, costUsd } = await askFor(checkPrompt(input, lesson), { ...EDITOR_CALL, jsonSchema: CHECK_SCHEMA, temperature: 0 });
    const answer = parseJson<unknown>(text);
    if (isItem(answer) && Array.isArray(answer.fixes)) return { ...applyLessonFixes(lesson, answer.fixes, lessonSource(input)), completed: true, costUsd };
    console.warn('[characterLesson] the lesson check returned an unreadable answer');
    return asWritten(costUsd);
  } catch (err) {
    console.warn('[characterLesson] the lesson check failed', err);
    return asWritten(lostCost(err));
  }
}
