import { Types } from 'mongoose';
import { KnowledgeDocument } from '../../models';
import { EDITOR_CALL, generate, LEARNING_MODEL, LESSON_CALL, parseJson, SEARCH_MODEL, type GenerateOptions, type GenerateResult } from '../aiAgent/gemini';
import { WHOLE_BANK_WORD_LIMIT } from '../aiAgent/knowledgeBank';
import { cleanContent, cleanText, LIMITS as TEXT_LIMITS, normalizeForCompare, STATION_FORMATS, tidyStation } from '../aiAgent/stationFormats';
import { searchChunks } from '../aiAgent/vectorSearch';
import { checkAnswers } from './answerCheck';
import { ITEM_LIST, retestItemsOf, stationItemTexts } from './retestStations';
import type { Lesson, LearningLanguage, LessonSource, RetestKind, RetestStation } from './types';
import { correctHebrewSpelling } from '../../utils/hebrewSpelling';
import { languageOf } from '../../utils/languages';

const MAX_ATTEMPTS = 3;
const SEARCH_PER_TOPIC = 5;
const WEB_SEARCH_ATTEMPTS = 2;
const MAX_MATERIAL_CHARS = 90_000;

export class LearningError extends Error {
  constructor(readonly code: 'ai_failed' | 'no_material' | 'cost_cap', readonly detail = '') {
    super(detail ? `${code}: ${detail}` : code);
  }
}

export function writerOf(attempt: number): Pick<GenerateOptions, 'model' | 'thinkingLevel' | 'timeoutMs' | 'attempts' | 'backup'> {
  return attempt < MAX_ATTEMPTS ? LESSON_CALL : EDITOR_CALL;
}

const TOPIC_SEPARATORS = /[\s\p{Pd}"'`´״׳“”„‘’]+/gu;

export function topicKey(name: string): string {
  return name.normalize('NFKC').toLowerCase().replace(TOPIC_SEPARATORS, ' ').trim();
}

function comparedTopic(name: string): string {
  return correctHebrewSpelling(topicKey(name));
}

export function matchTopic(topics: string[], name: unknown): string | undefined {
  const key = comparedTopic(typeof name === 'string' ? name : '');
  return key ? topics.find((topic) => comparedTopic(topic) === key) : undefined;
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

interface KeyedQuestion {
  key: string;
  text: string;
}

export async function classifyTopics(questions: KeyedQuestion[], language: LearningLanguage, knownTopics: string[], meter: CostMeter): Promise<Map<string, string>> {
  if (questions.length === 0) return new Map();
  const found = await askTopics(questions, language, knownTopics, meter);
  const missed = questions.filter((question) => !found.has(question.key));
  if (missed.length === 0) return found;
  try {
    const names = [...new Set([...knownTopics, ...found.values()])];
    return new Map([...found, ...(await askTopics(missed, language, names, meter))]);
  } catch (err) {
    if (found.size === 0) throw err;
    console.error('[learning] sorting the questions left without a topic failed, keeping the rest', err);
    return found;
  }
}

async function askTopics(questions: KeyedQuestion[], language: LearningLanguage, knownTopics: string[], meter: CostMeter): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const response = await generate({
    model: LEARNING_MODEL,
    contents: [{
      role: 'user',
      parts: [{
        text: [
          `These are questions from a workplace test. Group them into 2-6 topics, each 2-5 words, in ${languageOf(language).name}.`,
          'Give every question exactly one topic. Questions about the same subject share the same topic name.',
          knownTopics.length > 0 ? `Prefer these existing topic names when they fit: ${knownTopics.join('; ')}` : '',
          '',
          ...questions.map((q, i) => `[${i + 1}] ${q.text}`),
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
    const question = questions[Number(String(item.key ?? '').replace(/[[\]]/g, '')) - 1];
    const topic = matchTopic(knownTopics, item.topic) ?? cleanText(String(item.topic ?? ''));
    if (question && topic) result.set(question.key, topic);
  }
  return result;
}

async function searchWeb(topic: string, testName: string, language: LearningLanguage, meter: CostMeter): Promise<GenerateResult | null> {
  for (let attempt = 1; attempt <= WEB_SEARCH_ATTEMPTS; attempt += 1) {
    const response = await generate({
      model: SEARCH_MODEL,
      contents: [{ role: 'user', parts: [{ text: `Search the web and give the key facts a worker needs about "${topic}", in the context of "${testName}". Answer in ${languageOf(language).name}, factual, up to 200 words.` }] }],
      googleSearch: true,
      temperature: 0.2,
    });
    meter.add(response.costUsd);
    if (response.text.trim() && response.sources.length > 0) return response;
  }
  return null;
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
      const found = await searchWeb(topic, input.testName, input.language, input.meter);
      if (found) passages.push({ id: `W${passages.length + 1}`, title: found.sources.map((s) => s.title).slice(0, 2).join(', '), text: found.text.trim() });
    }
  }

  const questionLines = input.originalQuestions
    .filter((q) => q.text && q.correctAnswer)
    .map(questionLine);
  if (questionLines.length > 0) {
    passages.push({ id: 'T1', title: input.testName, text: questionLines.join('\n') });
  }
  if (passages.length === 0) throw new LearningError('no_material');
  return passages;
}

export function passageBlock(passages: Passage[]): string {
  return passages.map((p) => `[${p.id}] ${p.title}\n${p.text}`).join('\n\n');
}

function wordsIn(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

const CLOSED_TEXT = /[\p{Sentence_Terminal}…:][\s\p{Pe}\p{Pi}\p{Pf}\p{Extended_Pictographic}\uFE0F"'״׳]*$/u;
const SHOWN_ENDING = 40;

export function cutTextProblem(text: string): string | null {
  const trimmed = text.trim();
  return !trimmed || CLOSED_TEXT.test(trimmed) ? null : `the text stops without a closing mark, at "${trimmed.slice(-SHOWN_ENDING)}": finish the sentence and end it with a period or a question mark`;
}

export function lessonTextProblems(lesson: { title: string; text: string }, maxWords: number): string[] {
  const problems: string[] = [];
  const words = wordsIn(lesson.text);
  if (!lesson.title.trim()) problems.push('missing title');
  if (words < Math.min(40, Math.round(maxWords / 3))) problems.push(`the text is too short (${words} words)`);
  if (words > Math.round(maxWords * 1.2)) problems.push(`the text is ${words} words, the limit is ${maxWords}`);
  const cut = cutTextProblem(lesson.text);
  if (cut) problems.push(cut);
  return problems;
}

export function lessonProblems(lesson: { title: string; text: string; sourceIds: string[] }, maxWords: number, passageIds: Set<string>): string[] {
  const problems = lessonTextProblems(lesson, maxWords);
  if (lesson.sourceIds.length === 0) problems.push('no sourceIds');
  if (lesson.sourceIds.some((id) => !passageIds.has(id))) problems.push('unknown sourceIds');
  return problems;
}

export const GERSHAYIM_RULE = 'Never put a straight double quote inside a text or an answer: write an abbreviation with the gershayim sign, as in \u05DE\u05E0\u05DB\u05F4\u05DC.';

const FAITHFUL_RULES = [
  'Write short everyday sentences in the words workers use at work, with correct spelling.',
  'Keep every condition and exception of a rule exactly as the passages state it: when it applies, to whom, and what is excluded. Never widen or narrow a rule.',
  'A number or a name the passages give only as an example is not a rule.',
  GERSHAYIM_RULE,
];

const LESSON_RULES = [
  'Leave out other rules from the passages, even related ones: the worker needs only these topics.',
  'Where it helps, show the rule on one concrete moment at work (what the worker sees or does).',
  ...FAITHFUL_RULES,
];

const UNDERSTANDING_RULES: Partial<Record<RetestKind, string>> = {
  trivia: 'Check understanding, not memory: at least half of the questions describe a short moment at work (one sentence: what a worker sees or does) and ask what is right to do, or whether it is allowed. Such a question makes the worker apply the rule to the moment: its answers are actions or decisions, never the rule or its number said back.',
  trueFalse: 'Check understanding, not memory: at least half of the statements describe a short moment at work as what a worker does (a worker who sees X does Y). The statement is true when the rule requires or allows that, and false when it does not. Never add a verdict to the statement itself, such as "and this is wrong" or "this follows the procedure". Every item is a statement, never a question.',
};

const LENGTH_RULES: Partial<Record<RetestKind, string>> = {
  trivia: `Every answer has at most ${TEXT_LIMITS.answer} characters.`,
};

const RETEST_RULES = [
  'The correct answer says exactly what the proof says: no added people, steps, places or actions, and nothing it requires left out.',
  'A moment at work has exactly one right answer under the rule. When it has numbers, work them out before you mark the answer.',
  'When the rule depends on a condition (a time, a distance, an amount, who may do it), the item and its correct answer state that condition.',
  'Never copy a sentence from the lesson or the passages. A worker who only memorized the lesson wording must not be able to answer.',
  'The correct answer is complete: if the rule needs two things, it has both. No wrong answer is also correct.',
  'Every answer answers the question asked, in the same kind and unit (a question about time gets times).',
  ...FAITHFUL_RULES,
];

function proofRule(fromLesson: boolean, numbered: boolean): string {
  if (numbered) return 'Every item starts with proof: the number of the one lesson sentence that makes the correct answer right, from the numbered lesson sentences below, since the worker is tested only on what the lesson taught. Then proofSentence: that sentence written out. Then write the item from that sentence only.';
  const where = fromLesson ? 'the lesson, since the worker is tested only on what the lesson taught' : 'the passages';
  return `Every item starts with proof: the one sentence from ${where} that makes the correct answer right, copied word for word. Then write the item from that sentence only.`;
}

const FALSE_STATEMENT_RULE = 'A false statement changes one detail that matters (a number, a condition or an exception), so only a worker who knows the rule spots it.';

export async function writeLesson(input: { topics: string[]; passages: Passage[]; language: LearningLanguage; maxWords: number; testName: string; meter: CostMeter; previousLesson?: { title: string; text: string } }): Promise<Lesson> {
  const ids = new Set(input.passages.map((p) => p.id));
  let previous = '';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const response = await generate({
      contents: [{
        role: 'user',
        parts: [{
          text: [
            `Write a short lesson in ${languageOf(input.language).name} for a worker who did not pass the test "${input.testName}".`,
            `It teaches only these topics: ${input.topics.join('; ')}.`,
            ...LESSON_RULES,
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
      ...writerOf(attempt),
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
  throw new LearningError('ai_failed', previous);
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

export function taughtMaterial(passages: Passage[], lesson: Lesson | null): Passage[] {
  const cited = new Set(lesson?.sources.map((source) => source.documentId));
  const isTaught = (passage: Passage) => Boolean(passage.documentId) && cited.has(passage.documentId);
  return passages.some(isTaught) ? passages.filter((passage) => !passage.documentId || isTaught(passage)) : passages;
}

function lessonBlock(lesson: Lesson | null | undefined, sentences: string[]): string {
  if (!lesson) return '';
  const lessonText = `Lesson the worker received:\n${lesson.title}\n${lesson.text}`;
  if (sentences.length === 0) return lessonText;
  return `${lessonText}\n\nThe lesson sentences, numbered for the proof:\n${sentences.map((sentence, i) => `${i + 1}. ${sentence}`).join('\n')}`;
}

function avoidBlock(originals: OriginalQuestion[], avoid: string[]): string {
  const lines = [...originals.map((q) => q.text), ...avoid].filter(Boolean);
  return lines.length ? `Questions the worker already saw (do not repeat them):\n${lines.map((text) => `- ${text}`).join('\n')}` : '';
}

const KIND_PROMPT: Record<RetestKind, string> = {
  trivia: 'a multiple choice station',
  trueFalse: 'a true or false station',
  ballGame: 'a ball throwing game station',
  order: 'an ordering station',
  riddle: 'a riddle station',
};

const SENTENCE_FIELDS: Record<RetestKind, string[]> = {
  trivia: ['text', 'explanation'],
  trueFalse: ['text'],
  ballGame: ['text'],
  order: [],
  riddle: [],
};

export function retestStationProblems(kind: RetestKind, content: Record<string, unknown>, count: number, topics: string[], passageIds: Set<string>, original: string[]): string[] {
  const problems = STATION_FORMATS[kind].validate(content, passageIds).map((p) => `${p.code}${p.item !== undefined ? ` (item ${p.item + 1})` : ''}${p.detail ? `: ${p.detail}` : ''}`);
  const items = retestItemsOf({ kind, content });
  if (ITEM_LIST[kind] && items.length !== count) problems.push(`${items.length} items, exactly ${count} are needed`);
  const originalKeys = new Set(original.map(normalizeForCompare));
  const texts = stationItemTexts({ kind, content });
  items.forEach((item, i) => {
    const key = normalizeForCompare(texts[i] ?? '');
    if (key && originalKeys.has(key)) problems.push(`item ${i + 1} repeats an original question word for word: "${texts[i]}"`);
    if (!matchTopic(topics, item.topic)) problems.push(`item ${i + 1} has an unknown topic`);
    for (const cut of SENTENCE_FIELDS[kind].map((field) => cutTextProblem(String(item[field] ?? '')))) if (cut) problems.push(`item ${i + 1}: ${cut}`);
  });
  return problems;
}

export function withTopicNames(kind: RetestKind, content: Record<string, unknown>, topics: string[]): Record<string, unknown> {
  const named = (item: Record<string, unknown>) => ({ ...item, topic: matchTopic(topics, item.topic) ?? item.topic });
  const listKey = ITEM_LIST[kind];
  if (!listKey) return named(content);
  const items = content[listKey];
  return Array.isArray(items) ? { ...content, [listKey]: items.map((item) => (item && typeof item === 'object' ? named(item as Record<string, unknown>) : item)) } : content;
}

const SEQUENCE_KINDS: RetestKind[] = ['order'];

export function isSequenceKind(kind: RetestKind): boolean {
  return SEQUENCE_KINDS.includes(kind);
}

function questionLine(q: OriginalQuestion): string {
  return `${q.text} - ${q.correctAnswer}${q.explanation ? ` (${q.explanation})` : ''}`;
}

export function weakTopicQuestions(originals: OriginalQuestion[], graded: { text: string; topic?: string }[], weakTopics: string[]): OriginalQuestion[] {
  const weakTexts = new Set(graded.filter((a) => matchTopic(weakTopics, a.topic)).map((a) => normalizeForCompare(a.text)).filter(Boolean));
  return originals.filter((q) => q.text && q.correctAnswer && weakTexts.has(normalizeForCompare(q.text)));
}

export function sequenceEvidence(lesson: Lesson | null | undefined, weakQuestions: OriginalQuestion[]): Passage[] {
  const evidence: Passage[] = [];
  if (lesson?.text.trim()) evidence.push({ id: 'L1', title: lesson.title, text: [lesson.text, ...(lesson.keyPoints ?? [])].join('\n') });
  const lines = weakQuestions.filter((q) => q.text && q.correctAnswer).map(questionLine);
  if (lines.length > 0) evidence.push({ id: 'Q1', title: 'Questions on these topics', text: lines.join('\n') });
  return evidence;
}

const PROOF_FIELD = 'proof';
const PROOF_SENTENCE_FIELD = 'proofSentence';
const PROOF_GRAM = 3;
const PROOF_MATCH = 0.3;

function listedItems(kind: RetestKind, content: Record<string, unknown>): Record<string, unknown>[] {
  const listKey = ITEM_LIST[kind];
  const items = listKey ? content[listKey] : null;
  return Array.isArray(items) ? items.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : [];
}

export function isQuotedFrom(proof: string, source: string): boolean {
  const words = proof.split(/\s+/).map(normalizeForCompare).filter(Boolean);
  if (words.length < PROOF_GRAM) return false;
  let found = 0;
  for (let i = 0; i + PROOF_GRAM <= words.length; i += 1) if (source.includes(words.slice(i, i + PROOF_GRAM).join(''))) found += 1;
  return found / (words.length - PROOF_GRAM + 1) >= PROOF_MATCH;
}

export function lessonSentences(lesson: Pick<Lesson, 'text' | 'keyPoints'>): string[] {
  const sentences = [...lesson.text.split(/\n+|(?<=[.!?])\s+/), ...lesson.keyPoints].map((s) => s.trim());
  return [...new Set(sentences.filter((s) => s.split(/\s+/).filter(Boolean).length >= PROOF_GRAM))];
}

export interface ProofSource {
  where: string;
  texts: string[];
}

export function proofSourceOf(passages: Passage[], lesson?: Lesson | null): ProofSource {
  return lesson ? { where: 'the lesson', texts: [lesson.text, ...lesson.keyPoints] } : { where: 'the passages', texts: passages.map((p) => p.text) };
}

export function proofProblems(kind: RetestKind, content: Record<string, unknown>, source: ProofSource): string[] {
  const text = normalizeForCompare(source.texts.join(' '));
  return listedItems(kind, content).flatMap((item, i) => (isQuotedFrom(String(item[PROOF_FIELD] ?? ''), text) ? [] : [`item ${i + 1}: its proof is not a sentence from ${source.where}`]));
}

export function withProofSentences(kind: RetestKind, content: Record<string, unknown>, sentences: string[]): Record<string, unknown> {
  const listKey = ITEM_LIST[kind];
  if (sentences.length === 0 || !listKey || !Array.isArray(content[listKey])) return content;
  return { ...content, [listKey]: listedItems(kind, content).map((item) => ({ ...item, [PROOF_FIELD]: sentences[Number(item[PROOF_FIELD]) - 1] ?? '' })) };
}

function withoutProof(kind: RetestKind, content: Record<string, unknown>): Record<string, unknown> {
  const listKey = ITEM_LIST[kind];
  if (!listKey || !Array.isArray(content[listKey])) return content;
  return { ...content, [listKey]: listedItems(kind, content).map((item) => Object.fromEntries(Object.entries(item).filter(([key]) => key !== PROOF_FIELD && key !== PROOF_SENTENCE_FIELD))) };
}

type ObjectSchema = { type?: string; properties: Record<string, unknown>; required: string[] };

function retestSchema(kind: RetestKind, count: number, topics: string[], proofChoices: string[]): Record<string, unknown> {
  const base = STATION_FORMATS[kind].schema as ObjectSchema;
  const topic = { type: 'string', enum: topics };
  const withTopic = (schema: ObjectSchema): ObjectSchema => ({ ...schema, type: 'object', properties: { ...schema.properties, topic }, required: [...schema.required, 'topic'] });
  const listKey = ITEM_LIST[kind];
  const sequence = isSequenceKind(kind);
  const proofProperties = proofChoices.length > 0 ? { [PROOF_FIELD]: { type: 'integer', minimum: 1, maximum: proofChoices.length }, [PROOF_SENTENCE_FIELD]: { type: 'string' } } : { [PROOF_FIELD]: { type: 'string' } };
  const withProof = (schema: ObjectSchema): ObjectSchema => (sequence ? schema : { ...schema, properties: { ...proofProperties, ...schema.properties }, required: [...Object.keys(proofProperties), ...schema.required] });
  const body = listKey
    ? { properties: { [listKey]: { type: 'array', minItems: sequence ? 0 : count, maxItems: count, items: withTopic(withProof((base.properties[listKey] as { items: ObjectSchema }).items)) } }, required: [listKey] }
    : withTopic(base);
  const noSequence = sequence ? { noSequence: { type: 'boolean' } } : {};
  return { type: 'object', properties: { title: { type: 'string' }, ...noSequence, ...body.properties }, required: ['title', ...(sequence ? ['noSequence'] : []), ...body.required] };
}

export async function writeRetestStation(input: {
  kind: RetestKind;
  count: number;
  topics: string[];
  passages: Passage[];
  lesson?: Lesson | null;
  originalQuestions: OriginalQuestion[];
  avoid?: string[];
  takenTitles?: string[];
  evidence?: Passage[];
  language: LearningLanguage;
  meter: CostMeter;
}): Promise<RetestStation | null> {
  const sequence = isSequenceKind(input.kind);
  const material = sequence ? input.evidence ?? [] : input.passages;
  if (sequence && material.length === 0) return null;
  const ids = new Set(material.map((p) => p.id));
  const listed = Boolean(ITEM_LIST[input.kind]);
  const proofChoices = !sequence && input.lesson ? lessonSentences(input.lesson) : [];
  let previous = '';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const response = await generate({
      contents: [{
        role: 'user',
        parts: [{
          text: [
            `Write ${KIND_PROMPT[input.kind]}${listed ? ` with exactly ${input.count} items` : ''} for a short retest in ${languageOf(input.language).name}, only on these topics: ${input.topics.join('; ')}.`,
            'Spread the items across the topics. Keep the difficulty of the original test, and check the same knowledge in new wording: never copy a question the worker already saw.',
            STATION_FORMATS[input.kind].guidance,
            UNDERSTANDING_RULES[input.kind] ?? '',
            LENGTH_RULES[input.kind] ?? '',
            ...(sequence ? [] : [proofRule(Boolean(input.lesson), proofChoices.length > 0), ...RETEST_RULES]),
            input.kind === 'trueFalse' ? FALSE_STATEMENT_RULE : '',
            sequence ? 'The material below is only about these topics. Use only an order that the material itself gives for one of these topics (the steps, stages or ranking of that topic). Never bring an order from another subject, even a related one, and never invent one.' : '',
            sequence ? 'If the material gives no real order for these topics, set noSequence to true and return an empty rounds list. Otherwise set noSequence to false.' : '',
            `Give the station a short title of 2-5 words${input.takenTitles?.length ? `, different from the other stations: ${input.takenTitles.join('; ')}` : ''}. Use only facts from the ${sequence ? 'material' : 'passages and the lesson'} below. Plain text, plain hyphens only. Every item lists its topic and the ids of the passages it is based on.`,
            previous ? `Your previous attempt failed these checks, fix them: ${previous}` : '',
            '',
            sequence ? '' : lessonBlock(input.lesson, proofChoices),
            '',
            avoidBlock(input.originalQuestions, input.avoid ?? []),
            '',
            passageBlock(material),
          ].filter(Boolean).join('\n'),
        }],
      }],
      jsonSchema: retestSchema(input.kind, input.count, input.topics, proofChoices),
      ...writerOf(attempt),
      temperature: 0.5,
    });
    input.meter.add(response.costUsd);
    const { title, noSequence, ...written } = cleanContent(parseJson<Record<string, unknown>>(response.text) ?? {});
    if (sequence && noSequence === true) return null;
    const content = withProofSentences(input.kind, tidyStation(input.kind, written), proofChoices);
    const problems = retestStationProblems(input.kind, content, input.count, input.topics, ids, [...input.originalQuestions.map((q) => q.text), ...(input.avoid ?? [])]);
    if (!String(title ?? '').trim()) problems.push('the station has no title');
    const source = proofSourceOf(material, input.lesson);
    if (!sequence) problems.push(...proofProblems(input.kind, content, source));
    if (!sequence && problems.length === 0) problems.push(...(await checkAnswers(input.kind, content, source.texts, input.meter)).map((mismatch) => mismatch.problem));
    if (problems.length === 0) return { kind: input.kind, title: String(title).trim(), content: withTopicNames(input.kind, withoutProof(input.kind, content), input.topics) };
    previous = problems.join('; ');
  }
  if (sequence) return null;
  throw new LearningError('ai_failed', previous);
}
