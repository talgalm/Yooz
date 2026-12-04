import { Types } from 'mongoose';
import { KnowledgeDocument } from '../../models';
import { generate, parseJson } from '../aiAgent/gemini';
import { WHOLE_BANK_WORD_LIMIT } from '../aiAgent/knowledgeBank';
import { cleanContent, cleanText, normalizeForCompare, STATION_FORMATS } from '../aiAgent/stationFormats';
import { searchChunks } from '../aiAgent/vectorSearch';
import type { Lesson, LearningLanguage, LessonSource, RetestQuestion, RetestStatement } from './types';

const LANGUAGE_NAME: Record<LearningLanguage, string> = { he: 'Hebrew', en: 'English' };
const MAX_ATTEMPTS = 3;
const SEARCH_PER_TOPIC = 5;
const MAX_MATERIAL_CHARS = 90_000;

export class LearningError extends Error {
  constructor(readonly code: 'ai_failed' | 'no_material') {
    super(code);
  }
}

export interface Passage {
  id: string;
  title: string;
  documentId?: string;
  text: string;
}

export interface OriginalQuestion {
  text: string;
  correctAnswer: string;
  explanation?: string;
}

export interface CostMeter {
  add: (usd: number) => void;
}

export async function classifyTopics(questions: { key: string; text: string }[], language: LearningLanguage, knownTopics: string[], meter: CostMeter): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (questions.length === 0) return result;
  const response = await generate({
    contents: [{
      role: 'user',
      parts: [{
        text: [
          `These are questions from a workplace test. Group them into 2-6 topics, each 2-5 words, in ${LANGUAGE_NAME[language]}.`,
          'Give every question exactly one topic. Questions about the same subject share the same topic name.',
          knownTopics.length > 0 ? `Prefer these existing topic names when they fit: ${knownTopics.join('; ')}` : '',
          '',
          ...questions.map((q) => `[${q.key}] ${q.text}`),
        ].filter(Boolean).join('\n'),
      }],
    }],
    jsonSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: { type: 'object', properties: { key: { type: 'string' }, topic: { type: 'string' } }, required: ['key', 'topic'] },
        },
      },
      required: ['items'],
    },
    temperature: 0.1,
  });
  meter.add(response.costUsd);
  const parsed = parseJson<{ items?: { key?: unknown; topic?: unknown }[] }>(response.text);
  for (const item of parsed?.items ?? []) {
    const key = String(item.key ?? '');
    const topic = cleanText(String(item.topic ?? ''));
    if (key && topic) result.set(key, topic);
  }
  return result;
}

export async function gatherMaterial(input: {
  bankKey: string;
  documentIds: string[];
  topics: string[];
  originalQuestions: OriginalQuestion[];
  testName: string;
  webSearch: boolean;
  language: LearningLanguage;
  meter: CostMeter;
}): Promise<Passage[]> {
  const filter: Record<string, unknown> = { bankKey: input.bankKey, status: 'ready' };
  if (input.documentIds.length > 0) filter._id = { $in: input.documentIds.map((id) => new Types.ObjectId(id)) };
  const docs = await KnowledgeDocument.find(filter, { title: 1, text: 1, wordCount: 1 }).lean();
  const passages: Passage[] = [];
  const totalWords = docs.reduce((sum, d) => sum + (d.wordCount ?? 0), 0);

  if (docs.length > 0 && totalWords <= WHOLE_BANK_WORD_LIMIT) {
    let budget = MAX_MATERIAL_CHARS;
    for (const doc of docs) {
      const text = (doc.text ?? '').slice(0, budget);
      if (!text.trim()) continue;
      budget -= text.length;
      passages.push({ id: `D${passages.length + 1}`, title: doc.title, documentId: String(doc._id), text });
    }
  } else if (docs.length > 0) {
    const titles = new Map(docs.map((d) => [String(d._id), d.title]));
    const seen = new Set<string>();
    for (const topic of input.topics) {
      const { chunks, costUsd } = await searchChunks({ bankKey: input.bankKey, documentIds: [...titles.keys()], query: topic, limit: SEARCH_PER_TOPIC });
      input.meter.add(costUsd);
      for (const chunk of chunks) {
        if (seen.has(chunk.id)) continue;
        seen.add(chunk.id);
        passages.push({ id: `P${passages.length + 1}`, title: titles.get(chunk.documentId) ?? '', documentId: chunk.documentId, text: chunk.text });
      }
    }
  }

  if (input.webSearch) {
    for (const topic of input.topics.slice(0, 4)) {
      const response = await generate({
        contents: [{ role: 'user', parts: [{ text: `Search the web and give the key facts a worker needs about "${topic}", in the context of "${input.testName}". Answer in ${LANGUAGE_NAME[input.language]}, factual, up to 200 words.` }] }],
        googleSearch: true,
        temperature: 0.2,
      });
      input.meter.add(response.costUsd);
      if (response.text.trim() && response.sources.length > 0) {
        passages.push({ id: `W${passages.length + 1}`, title: response.sources.map((s) => s.title).slice(0, 2).join(', '), text: response.text.trim() });
      }
    }
  }

  const questionLines = input.originalQuestions
    .filter((q) => q.text && q.correctAnswer)
    .map((q) => `${q.text} - ${q.correctAnswer}${q.explanation ? ` (${q.explanation})` : ''}`);
  if (questionLines.length > 0) {
    passages.push({ id: 'T1', title: input.testName, text: questionLines.join('\n') });
  }
  if (passages.length === 0) throw new LearningError('no_material');
  return passages;
}

function passageBlock(passages: Passage[]): string {
  return passages.map((p) => `[${p.id}] ${p.title}\n${p.text}`).join('\n\n');
}

function wordsIn(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export function lessonProblems(lesson: { title: string; text: string; sourceIds: string[] }, maxWords: number, passageIds: Set<string>): string[] {
  const problems: string[] = [];
  const words = wordsIn(lesson.text);
  if (!lesson.title.trim()) problems.push('missing title');
  if (words < Math.min(40, Math.round(maxWords / 3))) problems.push(`the text is too short (${words} words)`);
  if (words > Math.round(maxWords * 1.2)) problems.push(`the text is ${words} words, the limit is ${maxWords}`);
  if (lesson.sourceIds.length === 0) problems.push('no sourceIds');
  if (lesson.sourceIds.some((id) => !passageIds.has(id))) problems.push('unknown sourceIds');
  return problems;
}

export async function writeLesson(input: { topics: string[]; passages: Passage[]; language: LearningLanguage; maxWords: number; testName: string; meter: CostMeter; previousLesson?: { title: string; text: string } }): Promise<Lesson> {
  const ids = new Set(input.passages.map((p) => p.id));
  let previous = '';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const response = await generate({
      contents: [{
        role: 'user',
        parts: [{
          text: [
            `Write a short lesson in ${LANGUAGE_NAME[input.language]} for a worker who did not pass the test "${input.testName}".`,
            `It teaches only these topics: ${input.topics.join('; ')}.`,
            `Up to ${input.maxWords} words, simple and clear, for a phone screen. Short paragraphs separated by a blank line. Plain text, no markdown, plain hyphens only.`,
            'Use only facts from the passages below and no terms that do not appear in them. Do not mention the test, the score or the passages.',
            'Add 2-4 key points (one short sentence each) and the ids of the passages the lesson is based on.',
            input.previousLesson ? `The worker already read the lesson below and still got these topics wrong. Explain them differently: another angle, a concrete example from the passages, and do not reuse its sentences.\nPrevious lesson:\n${input.previousLesson.title}\n${input.previousLesson.text}` : '',
            previous ? `Your previous attempt failed these checks, fix them: ${previous}` : '',
            '',
            passageBlock(input.passages),
          ].filter(Boolean).join('\n'),
        }],
      }],
      jsonSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          text: { type: 'string' },
          keyPoints: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 },
          sourceIds: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'text', 'keyPoints', 'sourceIds'],
      },
      temperature: 0.4,
    });
    input.meter.add(response.costUsd);
    const parsed = cleanContent(parseJson<{ title?: unknown; text?: unknown; keyPoints?: unknown; sourceIds?: unknown }>(response.text) ?? {});
    const draft = {
      title: String(parsed.title ?? '').trim(),
      text: String(parsed.text ?? '').trim(),
      keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.map((p) => String(p).trim()).filter(Boolean).slice(0, 4) : [],
      sourceIds: Array.isArray(parsed.sourceIds) ? parsed.sourceIds.map(String) : [],
    };
    const problems = lessonProblems(draft, input.maxWords, ids);
    if (problems.length === 0) {
      return { title: draft.title, text: draft.text, keyPoints: draft.keyPoints, sources: sourcesFor(draft.sourceIds, input.passages) };
    }
    previous = problems.join('; ');
  }
  throw new LearningError('ai_failed');
}

export function sourcesFor(ids: string[], passages: Passage[]): LessonSource[] {
  const sources: LessonSource[] = [];
  for (const passage of passages.filter((p) => ids.includes(p.id))) {
    const key = passage.documentId ?? passage.title;
    if (sources.some((s) => (s.documentId ?? s.title) === key)) continue;
    sources.push({ ...(passage.documentId && { documentId: passage.documentId }), title: passage.title });
  }
  return sources;
}

export function retestProblems(questions: Record<string, unknown>[], count: number, topics: string[], passageIds: Set<string>, original: string[]): string[] {
  const problems = STATION_FORMATS.trivia.validate({ questions }, passageIds).map((p) => `${p.code}${p.item !== undefined ? ` (question ${p.item + 1})` : ''}${p.detail ? `: ${p.detail}` : ''}`);
  if (questions.length !== count) problems.push(`${questions.length} questions, exactly ${count} are needed`);
  const originalKeys = new Set(original.map(normalizeForCompare));
  questions.forEach((q, i) => {
    if (originalKeys.has(normalizeForCompare(String(q.text ?? '')))) problems.push(`question ${i + 1} repeats an original question word for word`);
    if (!topics.includes(String(q.topic ?? ''))) problems.push(`question ${i + 1} has an unknown topic`);
  });
  return problems;
}

function lessonBlock(lesson: Lesson | null | undefined): string {
  return lesson ? `Lesson the worker received:\n${lesson.title}\n${lesson.text}` : '';
}

function avoidBlock(originals: OriginalQuestion[], avoid: string[]): string {
  const lines = [...originals.map((q) => q.text), ...avoid].filter(Boolean);
  return lines.length ? `Questions the worker already saw (do not repeat them):\n${lines.map((text) => `- ${text}`).join('\n')}` : '';
}

export async function writeRetest(input: {
  topics: string[];
  passages: Passage[];
  lesson?: Lesson | null;
  originalQuestions: OriginalQuestion[];
  avoid?: string[];
  count: number;
  language: LearningLanguage;
  meter: CostMeter;
}): Promise<RetestQuestion[]> {
  const ids = new Set(input.passages.map((p) => p.id));
  const format = STATION_FORMATS.trivia;
  const questionSchema = ((format.schema.properties as Record<string, { items: { properties: Record<string, unknown>; required: string[] } }>).questions).items;
  let previous = '';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const response = await generate({
      contents: [{
        role: 'user',
        parts: [{
          text: [
            `Write a short retest of exactly ${input.count} multiple choice questions in ${LANGUAGE_NAME[input.language]}, only on these topics: ${input.topics.join('; ')}.`,
            'Spread the questions across the topics. Keep the difficulty of the original test, and check the same knowledge in new wording: never copy an original question.',
            format.guidance,
            'Use only facts from the passages and the lesson below. Plain text, plain hyphens only. Every question lists its topic and the ids of the passages it is based on.',
            previous ? `Your previous attempt failed these checks, fix them: ${previous}` : '',
            '',
            lessonBlock(input.lesson),
            '',
            avoidBlock(input.originalQuestions, input.avoid ?? []),
            '',
            passageBlock(input.passages),
          ].filter(Boolean).join('\n'),
        }],
      }],
      jsonSchema: {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            minItems: input.count,
            maxItems: input.count,
            items: {
              type: 'object',
              properties: { ...questionSchema.properties, topic: { type: 'string', enum: input.topics } },
              required: [...questionSchema.required, 'topic'],
            },
          },
        },
        required: ['questions'],
      },
      temperature: 0.5,
    });
    input.meter.add(response.costUsd);
    const parsed = cleanContent(parseJson<{ questions?: unknown }>(response.text) ?? {});
    const questions = Array.isArray(parsed.questions) ? parsed.questions as Record<string, unknown>[] : [];
    const problems = retestProblems(questions, input.count, input.topics, ids, [...input.originalQuestions.map((q) => q.text), ...(input.avoid ?? [])]);
    if (problems.length === 0) {
      return questions.map((q) => ({
        text: String(q.text).trim(),
        answers: (q.answers as unknown[]).map((a) => String(a).trim()),
        correctIndex: Number(q.correctIndex),
        explanation: String(q.explanation ?? '').trim(),
        topic: String(q.topic),
      }));
    }
    previous = problems.join('; ');
  }
  throw new LearningError('ai_failed');
}

export function statementProblems(statements: Record<string, unknown>[], count: number, topics: string[], passageIds: Set<string>, original: string[]): string[] {
  const problems: string[] = [];
  if (statements.length !== count) problems.push(`${statements.length} statements, exactly ${count} are needed`);
  const originalKeys = new Set(original.map(normalizeForCompare));
  const seen = new Set<string>();
  statements.forEach((s, i) => {
    const text = typeof s.text === 'string' ? s.text.trim() : '';
    if (text.length < 8 || text.length > 160) problems.push(`statement ${i + 1} must be 8-160 characters`);
    if (typeof s.isTrue !== 'boolean') problems.push(`statement ${i + 1} has no isTrue`);
    if (!topics.includes(String(s.topic ?? ''))) problems.push(`statement ${i + 1} has an unknown topic`);
    const ids = Array.isArray(s.sourceIds) ? s.sourceIds.map(String) : [];
    if (ids.length === 0) problems.push(`statement ${i + 1} has no sourceIds`);
    if (ids.some((id) => !passageIds.has(id))) problems.push(`statement ${i + 1} has unknown sourceIds`);
    const key = normalizeForCompare(text);
    if (key && seen.has(key)) problems.push(`statement ${i + 1} is a duplicate`);
    if (key && originalKeys.has(key)) problems.push(`statement ${i + 1} repeats an original question word for word`);
    seen.add(key);
  });
  const values = new Set(statements.map((s) => s.isTrue === true));
  if (statements.length > 1 && values.size < 2) problems.push('mix true and false statements');
  return problems;
}

export async function writeStatements(input: {
  topics: string[];
  passages: Passage[];
  lesson?: Lesson | null;
  originalQuestions: OriginalQuestion[];
  avoid?: string[];
  count: number;
  language: LearningLanguage;
  meter: CostMeter;
}): Promise<RetestStatement[]> {
  const ids = new Set(input.passages.map((p) => p.id));
  let previous = '';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const response = await generate({
      contents: [{
        role: 'user',
        parts: [{
          text: [
            `Write exactly ${input.count} true or false statements in ${LANGUAGE_NAME[input.language]} for a short quiz, only on these topics: ${input.topics.join('; ')}.`,
            STATION_FORMATS.trueFalse.guidance,
            'Spread them across the topics, check the same knowledge as the original test in new wording, and never copy a question the worker already saw.',
            'Use only facts from the passages and the lesson below. Plain text, plain hyphens only. Every statement lists its topic and the ids of the passages it is based on.',
            previous ? `Your previous attempt failed these checks, fix them: ${previous}` : '',
            '',
            lessonBlock(input.lesson),
            '',
            avoidBlock(input.originalQuestions, input.avoid ?? []),
            '',
            passageBlock(input.passages),
          ].filter(Boolean).join('\n'),
        }],
      }],
      jsonSchema: {
        type: 'object',
        properties: {
          statements: {
            type: 'array',
            minItems: input.count,
            maxItems: input.count,
            items: {
              type: 'object',
              properties: { text: { type: 'string' }, isTrue: { type: 'boolean' }, topic: { type: 'string', enum: input.topics }, sourceIds: { type: 'array', items: { type: 'string' } } },
              required: ['text', 'isTrue', 'topic', 'sourceIds'],
            },
          },
        },
        required: ['statements'],
      },
      temperature: 0.5,
    });
    input.meter.add(response.costUsd);
    const parsed = cleanContent(parseJson<{ statements?: unknown }>(response.text) ?? {});
    const statements = Array.isArray(parsed.statements) ? parsed.statements as Record<string, unknown>[] : [];
    const problems = statementProblems(statements, input.count, input.topics, ids, [...input.originalQuestions.map((q) => q.text), ...(input.avoid ?? [])]);
    if (problems.length === 0) {
      return statements.map((s) => ({ text: String(s.text).trim(), isTrue: s.isTrue === true, topic: String(s.topic) }));
    }
    previous = problems.join('; ');
  }
  throw new LearningError('ai_failed');
}
