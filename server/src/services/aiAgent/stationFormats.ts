import { correctHebrewSpelling } from '../../utils/hebrewSpelling';
import { plainDashes } from '../../utils/plainDashes';
import { SOURCELESS_KINDS, type StationKind } from './types';

export type ProblemCode =
  | 'count'
  | 'answers_count'
  | 'one_correct'
  | 'duplicate'
  | 'too_long'
  | 'too_short'
  | 'missing_source'
  | 'unknown_source'
  | 'both_values'
  | 'answer_format'
  | 'empty';

export interface Problem {
  code: ProblemCode;
  item?: number;
  detail?: string;
}

interface Range {
  min: number;
  max: number;
}

export interface StationFormat {
  kind: StationKind;
  docType: 'game' | 'station';
  modelType: string;
  items: Range;
  guidance: string;
  schema: Record<string, unknown>;
  validate: (content: Record<string, unknown>, allowedSources: Set<string>) => Problem[];
  toSettings: (content: Record<string, unknown>) => Record<string, unknown>;
}

export const LIMITS = {
  question: 160,
  answer: 70,
  ballAnswer: 24,
  statement: 160,
  card: 60,
  explanation: 220,
  clue: 300,
  textMin: 150,
  textMax: 1500,
  riddleAnswer: 20,
};

const SOURCE_IDS = { type: 'array', items: { type: 'string' }, description: 'Ids of the passages this item is based on, e.g. ["P3"].' };

export function cleanText(value: string): string {
  return correctHebrewSpelling(plainDashes(value
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, '\n\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()));
}

export function cleanContent<T>(value: T): T {
  if (typeof value === 'string') return cleanText(value) as T;
  if (Array.isArray(value)) return value.map((item) => cleanContent(item)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, cleanContent(item)])) as T;
  }
  return value;
}

function str(value: unknown): string {
  return typeof value === 'string' ? cleanText(value) : '';
}

function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object') : [];
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.map(str).filter(Boolean) : [];
}

export function normalizeForCompare(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

const STEP_NUMBER = /^\s*(?:(?:שלב|צעד|step|stage)\s*)?(\d+)\s*(?:[.):](?!\d)|-(?=\s))\s*/i;

export function withoutStepNumbers(cards: string[]): string[] {
  const bare = cards.map((card) => card.replace(STEP_NUMBER, ''));
  const numbered = cards.every((card, i) => Number(STEP_NUMBER.exec(card)?.[1]) === i + 1 && bare[i].trim());
  return numbered ? bare : cards;
}

export function tidyStation(kind: StationKind, content: Record<string, unknown>): Record<string, unknown> {
  if (kind !== 'order') return content;
  return { ...content, rounds: list(content.rounds).map((round) => ({ ...round, cards: withoutStepNumbers(strings(round.cards)) })) };
}

function checkCount(items: unknown[], range: Range, problems: Problem[]): void {
  if (items.length < range.min || items.length > range.max) problems.push({ code: 'count', detail: `${items.length} items, expected ${range.min}-${range.max}` });
}

function checkLength(text: string, max: number, item: number, problems: Problem[], min = 1): void {
  if (text.length < min) problems.push({ code: text.length === 0 ? 'empty' : 'too_short', item });
  else if (text.length > max) problems.push({ code: 'too_long', item, detail: `${text.length} > ${max}` });
}

function checkSources(item: Record<string, unknown>, index: number, allowed: Set<string>, problems: Problem[]): void {
  const ids = strings(item.sourceIds);
  if (ids.length === 0) problems.push({ code: 'missing_source', item: index });
  const unknown = ids.filter((id) => !allowed.has(id));
  if (unknown.length > 0) problems.push({ code: 'unknown_source', item: index, detail: unknown.join(',') });
}

function checkDuplicates(texts: string[], problems: Problem[]): void {
  const seen = new Set<string>();
  texts.forEach((text, index) => {
    const key = normalizeForCompare(text);
    if (key && seen.has(key)) problems.push({ code: 'duplicate', item: index });
    seen.add(key);
  });
}

const trivia: StationFormat = {
  kind: 'trivia',
  docType: 'game',
  modelType: 'trivia',
  items: { min: 3, max: 8 },
  guidance: 'Multiple choice questions. Each has exactly 4 answers and one correct answer (correctIndex 0-3). Wrong answers must be plausible and clearly wrong according to the passages. All 4 answers are similar in length and style, so the correct one does not stand out. Add a one sentence explanation of the correct answer.',
  schema: {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            answers: { type: 'array', items: { type: 'string' }, minItems: 4, maxItems: 4 },
            correctIndex: { type: 'integer', minimum: 0, maximum: 3 },
            explanation: { type: 'string' },
            sourceIds: SOURCE_IDS,
          },
          required: ['text', 'answers', 'correctIndex', 'explanation', 'sourceIds'],
        },
      },
    },
    required: ['questions'],
  },
  validate(content, allowed) {
    const problems: Problem[] = [];
    const questions = list(content.questions);
    checkCount(questions, this.items, problems);
    questions.forEach((q, i) => {
      checkLength(str(q.text), LIMITS.question, i, problems, 8);
      const answers = strings(q.answers);
      if (answers.length !== 4) problems.push({ code: 'answers_count', item: i });
      answers.forEach((a) => checkLength(a, LIMITS.answer, i, problems));
      if (new Set(answers.map(normalizeForCompare)).size !== answers.length) problems.push({ code: 'duplicate', item: i, detail: 'answers' });
      const correct = Number(q.correctIndex);
      if (!Number.isInteger(correct) || correct < 0 || correct >= answers.length) problems.push({ code: 'one_correct', item: i });
      checkLength(str(q.explanation), LIMITS.explanation, i, problems, 0);
      checkSources(q, i, allowed, problems);
    });
    checkDuplicates(questions.map((q) => str(q.text)), problems);
    return problems;
  },
  toSettings(content) {
    return {
      questions: list(content.questions).map((q) => {
        const correct = Number(q.correctIndex);
        const explanation = str(q.explanation);
        return {
          text: str(q.text),
          answers: strings(q.answers).map((text, i) => ({
            text,
            isCorrect: i === correct,
            ...(i === correct && explanation && { explanation }),
          })),
        };
      }),
      scoring: { correctAnswerPoints: 10, wrongAnswerPenalty: 0, timeLimitSeconds: 30 },
      shuffleAnswers: true,
    };
  },
};

const trueFalse: StationFormat = {
  kind: 'trueFalse',
  docType: 'game',
  modelType: 'trueFalse',
  items: { min: 4, max: 10 },
  guidance: 'True or false statements. Mix true and false statements. A false statement changes one clear fact from the passages, so it is unambiguous.',
  schema: {
    type: 'object',
    properties: {
      statements: {
        type: 'array',
        items: {
          type: 'object',
          properties: { text: { type: 'string' }, isTrue: { type: 'boolean' }, sourceIds: SOURCE_IDS },
          required: ['text', 'isTrue', 'sourceIds'],
        },
      },
    },
    required: ['statements'],
  },
  validate(content, allowed) {
    const problems: Problem[] = [];
    const statements = list(content.statements);
    checkCount(statements, this.items, problems);
    statements.forEach((s, i) => {
      checkLength(str(s.text), LIMITS.statement, i, problems, 8);
      checkSources(s, i, allowed, problems);
    });
    const values = new Set(statements.map((s) => s.isTrue === true));
    if (statements.length > 1 && values.size < 2) problems.push({ code: 'both_values' });
    checkDuplicates(statements.map((s) => str(s.text)), problems);
    return problems;
  },
  toSettings(content) {
    return {
      statements: list(content.statements).map((s) => ({ text: str(s.text), isTrue: s.isTrue === true })),
      scoring: { correctPoints: 10, wrongPenalty: 0, timeLimitSeconds: 15 },
    };
  },
};

const order: StationFormat = {
  kind: 'order',
  docType: 'game',
  modelType: 'order',
  items: { min: 1, max: 3 },
  guidance: 'Ordering rounds. Each round has a short instruction as its title (for example "Put the steps in order") and 3-6 short cards listed in the CORRECT order. The order must follow the passages exactly (steps of a procedure, a timeline).',
  schema: {
    type: 'object',
    properties: {
      rounds: {
        type: 'array',
        items: {
          type: 'object',
          properties: { title: { type: 'string' }, cards: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 6 }, sourceIds: SOURCE_IDS },
          required: ['title', 'cards', 'sourceIds'],
        },
      },
    },
    required: ['rounds'],
  },
  validate(content, allowed) {
    const problems: Problem[] = [];
    const rounds = list(content.rounds);
    checkCount(rounds, this.items, problems);
    rounds.forEach((r, i) => {
      checkLength(str(r.title), LIMITS.question, i, problems, 4);
      const cards = strings(r.cards);
      if (cards.length < 3 || cards.length > 6) problems.push({ code: 'count', item: i, detail: 'cards' });
      cards.forEach((c) => checkLength(c, LIMITS.card, i, problems));
      if (new Set(cards.map(normalizeForCompare)).size !== cards.length) problems.push({ code: 'duplicate', item: i, detail: 'cards' });
      checkSources(r, i, allowed, problems);
    });
    return problems;
  },
  toSettings(content) {
    return {
      mode: 'quiz',
      rounds: list(content.rounds).map((r) => ({ title: str(r.title), cards: strings(r.cards) })),
      scoring: { firstAttemptPoints: 100, retryPoints: 50, speedBonus: false },
      golfChallenge: false,
    };
  },
};

const ballGame: StationFormat = {
  kind: 'ballGame',
  docType: 'game',
  modelType: 'ballGame',
  items: { min: 3, max: 8 },
  guidance: 'Questions for a ball throwing game. The answers appear on small balls, so every answer is 1-3 words. One correct answer and exactly 3 wrong ones.',
  schema: {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            correct: { type: 'string' },
            wrong: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 },
            sourceIds: SOURCE_IDS,
          },
          required: ['text', 'correct', 'wrong', 'sourceIds'],
        },
      },
    },
    required: ['questions'],
  },
  validate(content, allowed) {
    const problems: Problem[] = [];
    const questions = list(content.questions);
    checkCount(questions, this.items, problems);
    questions.forEach((q, i) => {
      checkLength(str(q.text), LIMITS.question, i, problems, 8);
      const answers = [str(q.correct), ...strings(q.wrong)];
      if (strings(q.wrong).length !== 3) problems.push({ code: 'answers_count', item: i });
      answers.forEach((a) => checkLength(a, LIMITS.ballAnswer, i, problems));
      if (new Set(answers.map(normalizeForCompare)).size !== answers.length) problems.push({ code: 'duplicate', item: i, detail: 'answers' });
      checkSources(q, i, allowed, problems);
    });
    checkDuplicates(questions.map((q) => str(q.text)), problems);
    return problems;
  },
  toSettings(content) {
    return {
      questions: list(content.questions).map((q) => ({
        text: str(q.text),
        answers: [{ text: str(q.correct), isCorrect: true }, ...strings(q.wrong).map((text) => ({ text, isCorrect: false }))],
      })),
      scoring: { timeLimitSeconds: 30 },
    };
  },
};

const text: StationFormat = {
  kind: 'text',
  docType: 'station',
  modelType: 'text',
  items: { min: 1, max: 1 },
  guidance: 'A short explanation screen that teaches the topic before the games. 2-4 short paragraphs, plain language, mobile friendly. Separate paragraphs with a blank line.',
  schema: {
    type: 'object',
    properties: { content: { type: 'string' }, sourceIds: SOURCE_IDS },
    required: ['content', 'sourceIds'],
  },
  validate(content, allowed) {
    const problems: Problem[] = [];
    checkLength(str(content.content), LIMITS.textMax, 0, problems, LIMITS.textMin);
    checkSources(content, 0, allowed, problems);
    return problems;
  },
  toSettings(content) {
    return { content: str(content.content) };
  },
};

const RIDDLE_ANSWER = /^[\p{L}\p{N} ]+$/u;

const riddle: StationFormat = {
  kind: 'riddle',
  docType: 'station',
  modelType: 'riddle',
  items: { min: 1, max: 1 },
  guidance: 'A riddle whose answer is one key term from the passages. The answer is 1-3 words, letters and numbers only, at most 20 characters. The clue hints at it without saying it.',
  schema: {
    type: 'object',
    properties: { clue: { type: 'string' }, answer: { type: 'string' }, successMessage: { type: 'string' }, sourceIds: SOURCE_IDS },
    required: ['clue', 'answer', 'successMessage', 'sourceIds'],
  },
  validate(content, allowed) {
    const problems: Problem[] = [];
    checkLength(str(content.clue), LIMITS.clue, 0, problems, 10);
    const answer = str(content.answer);
    if (!RIDDLE_ANSWER.test(answer) || answer.length > LIMITS.riddleAnswer || answer.split(/\s+/).length > 3) problems.push({ code: 'answer_format' });
    if (answer && normalizeForCompare(str(content.clue)).includes(normalizeForCompare(answer))) problems.push({ code: 'answer_format', detail: 'clue reveals the answer' });
    checkSources(content, 0, allowed, problems);
    return problems;
  },
  toSettings(content) {
    return { clue: str(content.clue), answer: str(content.answer), maxScore: 100, successMessage: str(content.successMessage) };
  },
};

const enteringText: StationFormat = {
  kind: 'enteringText',
  docType: 'station',
  modelType: 'enteringText',
  items: { min: 1, max: 3 },
  guidance: 'Open questions the participant types an answer to. Each has a short right answer (a few words) and a list of accepted keywords or synonyms.',
  schema: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      fields: {
        type: 'array',
        items: {
          type: 'object',
          properties: { statement: { type: 'string' }, rightAnswer: { type: 'string' }, keywords: { type: 'array', items: { type: 'string' } }, sourceIds: SOURCE_IDS },
          required: ['statement', 'rightAnswer', 'keywords', 'sourceIds'],
        },
      },
    },
    required: ['title', 'fields'],
  },
  validate(content, allowed) {
    const problems: Problem[] = [];
    const fields = list(content.fields);
    checkCount(fields, this.items, problems);
    fields.forEach((f, i) => {
      checkLength(str(f.statement), LIMITS.question, i, problems, 8);
      checkLength(str(f.rightAnswer), LIMITS.answer, i, problems);
      checkSources(f, i, allowed, problems);
    });
    return problems;
  },
  toSettings(content) {
    return {
      title: str(content.title),
      fields: list(content.fields).map((f) => ({
        statement: str(f.statement),
        placeholder: '',
        rightAnswer: str(f.rightAnswer),
        keywordsBank: strings(f.keywords).join(', '),
      })),
      maxAttempts: 3,
    };
  },
};

const feedback: StationFormat = {
  kind: 'feedback',
  docType: 'station',
  modelType: 'feedback',
  items: { min: 2, max: 5 },
  guidance: 'A short feedback form at the end. Mostly slider items (how much did you enjoy / learn), and at most one open text item.',
  schema: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      introText: { type: 'string' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: { type: { type: 'string', enum: ['slider', 'text'] }, text: { type: 'string' } },
          required: ['type', 'text'],
        },
      },
    },
    required: ['title', 'introText', 'items'],
  },
  validate(content) {
    const problems: Problem[] = [];
    const items = list(content.items);
    checkCount(items, this.items, problems);
    items.forEach((item, i) => checkLength(str(item.text), LIMITS.question, i, problems, 4));
    return problems;
  },
  toSettings(content) {
    return {
      title: str(content.title),
      introText: str(content.introText),
      items: list(content.items).map((item) => (item.type === 'text'
        ? { type: 'text', text: str(item.text), placeholder: '' }
        : { type: 'slider', text: str(item.text) })),
    };
  },
};

const photoTask: StationFormat = {
  kind: 'photoTask',
  docType: 'station',
  modelType: 'collage',
  items: { min: 1, max: 4 },
  guidance: 'Photo missions: the participant takes photos that become a personal keepsake video. Each mission is a short, safe, fun photo task linked to the activity topic.',
  schema: {
    type: 'object',
    properties: {
      header: { type: 'string' },
      description: { type: 'string' },
      missions: {
        type: 'array',
        items: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' } }, required: ['title', 'description'] },
      },
    },
    required: ['header', 'description', 'missions'],
  },
  validate(content) {
    const problems: Problem[] = [];
    const missions = list(content.missions);
    checkCount(missions, this.items, problems);
    missions.forEach((m, i) => checkLength(str(m.title), LIMITS.card, i, problems, 2));
    return problems;
  },
  toSettings(content) {
    return {
      header: str(content.header),
      description: str(content.description),
      missions: list(content.missions).map((m) => ({ title: str(m.title), description: str(m.description) })),
      multiSelect: false,
      multiSelectCount: 1,
      template: 'default',
    };
  },
};

export const STATION_FORMATS: Record<StationKind, StationFormat> = {
  trivia,
  trueFalse,
  order,
  ballGame,
  text,
  riddle,
  enteringText,
  feedback,
  photoTask,
};

export function needsSources(kind: StationKind): boolean {
  return !SOURCELESS_KINDS.includes(kind);
}

const ITEM_LISTS: Partial<Record<StationKind, string>> = { trivia: 'questions', trueFalse: 'statements', order: 'rounds', ballGame: 'questions', enteringText: 'fields' };

function isSourced(item: Record<string, unknown>, allowedSources: Set<string>): boolean {
  const ids = strings(item.sourceIds);
  return ids.length > 0 && ids.every((id) => allowedSources.has(id));
}

export function sourcedContent(kind: StationKind, content: Record<string, unknown>, allowedSources: Set<string>): Record<string, unknown> | null {
  if (!needsSources(kind)) return content;
  const listKey = ITEM_LISTS[kind];
  if (!listKey) return isSourced(content, allowedSources) ? content : null;
  return { ...content, [listKey]: list(content[listKey]).filter((item) => isSourced(item, allowedSources)) };
}

export function validateStation(kind: StationKind, content: Record<string, unknown>, allowedSources: Set<string>): Problem[] {
  return STATION_FORMATS[kind].validate(content, allowedSources);
}

export function describeProblems(problems: Problem[]): string {
  return problems
    .map((p) => `${p.code}${p.item !== undefined ? ` (item ${p.item + 1})` : ''}${p.detail ? `: ${p.detail}` : ''}`)
    .join('; ');
}

export function crossStationDuplicates(contents: { kind: StationKind; content: Record<string, unknown> }[]): number[] {
  const seen = new Set<string>();
  const duplicates: number[] = [];
  contents.forEach(({ kind, content }, stationIndex) => {
    const texts = kind === 'trivia' || kind === 'ballGame'
      ? list(content.questions).map((q) => str(q.text))
      : kind === 'trueFalse' ? list(content.statements).map((s) => str(s.text)) : [];
    for (const textItem of texts) {
      const key = normalizeForCompare(textItem);
      if (!key) continue;
      if (seen.has(key) && !duplicates.includes(stationIndex)) duplicates.push(stationIndex);
      seen.add(key);
    }
  });
  return duplicates;
}
