import { languageOf } from '../../utils/languages';
import { generate, IncompleteAnswer, parseJson, REVIEW_CALL } from '../aiAgent/gemini';
import { cleanContent, LIMITS } from '../aiAgent/stationFormats';
import { falseOrderLine, knownMistakeLines } from '../knownMistakes';
import { checkAnswers } from './answerCheck';
import { GERSHAYIM_RULE, lessonTextProblems, passageBlock, proofSourceOf, retestStationProblems, type CostMeter, type Passage } from './content';
import { ITEM_LIST, retestItemsOf, stationItemTexts } from './retestStations';
import { RETEST_KINDS, type LearningLanguage, type Lesson, type RetestKind, type RetestStation } from './types';

export type Item = Record<string, unknown>;

interface KindReview {
  label: string;
  plural: string;
  fields: Record<string, unknown>;
  problems: string[];
  rule: string;
  head: (item: Item) => string;
  details: (item: Item) => string[];
}

export const TEXT = { type: 'string' };
export const TEXTS = { type: 'array', items: TEXT };
export const INDEX = { type: 'integer' };

const QUESTION_PROBLEMS = ['a wrong answer marked correct', 'a question with two correct answers or none', 'an answer that does not answer its question'];

function textsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

const KIND_REVIEWS: Record<RetestKind, KindReview> = {
  trivia: {
    label: 'MCQ',
    plural: 'multiple choice questions',
    fields: { text: TEXT, answers: TEXTS, correctIndex: INDEX, explanation: TEXT },
    problems: QUESTION_PROBLEMS,
    rule: `A multiple choice question (MCQ) keeps the same number of answers, and correctIndex counts from 0. The question has at most ${LIMITS.question} characters and every answer at most ${LIMITS.answer}. The explanation fits the correct answer.`,
    head: (item) => `: ${item.text ?? ''}`,
    details: (item) => [
      ...textsOf(item.answers).map((answer, i) => `   ${i}) ${answer}${i === item.correctIndex ? '   <- marked correct' : ''}`),
      `   explanation: ${item.explanation ?? ''}`,
    ],
  },
  trueFalse: {
    label: 'TRUE/FALSE',
    plural: 'true/false statements',
    fields: { text: TEXT, isTrue: { type: 'boolean' } },
    problems: ['a TRUE/FALSE mark that is wrong (check each statement: does it describe what the material says is right? then it is TRUE)'],
    rule: `A true/false statement has at most ${LIMITS.statement} characters. Keep at least one TRUE and one FALSE statement: if a corrected mark would leave only one of them, correct the text to fit the mark instead.`,
    head: (item) => ` marked ${item.isTrue === true ? 'TRUE' : 'FALSE'}: ${item.text ?? ''}`,
    details: () => [],
  },
  ballGame: {
    label: 'BALL GAME',
    plural: 'ball game questions',
    fields: { text: TEXT, correct: TEXT, wrong: TEXTS },
    problems: QUESTION_PROBLEMS,
    rule: `A ball game question keeps one correct answer and the same number of wrong ones, each of at most ${LIMITS.ballAnswer} characters. The question has at most ${LIMITS.question} characters.`,
    head: (item) => `: ${item.text ?? ''}`,
    details: (item) => [`   correct: ${item.correct ?? ''}`, ...textsOf(item.wrong).map((answer) => `   wrong: ${answer}`)],
  },
  order: {
    label: 'ORDER',
    plural: 'ordering rounds',
    fields: { title: TEXT, cards: TEXTS },
    problems: ['cards of a real sequence that are listed in the wrong order'],
    rule: `An ordering round lists its cards in the correct order and keeps the same number of cards, each of at most ${LIMITS.card} characters. Its order may come from the lesson or from the test questions in the material.`,
    head: (item) => `: ${item.title ?? ''}`,
    details: (item) => textsOf(item.cards).map((card, i) => `   ${i + 1}. ${card}`),
  },
  riddle: {
    label: 'RIDDLE',
    plural: 'a riddle',
    fields: { clue: TEXT, answer: TEXT, successMessage: TEXT },
    problems: ['a riddle whose answer does not fit its clue'],
    rule: `The answer of a riddle has 1-3 words and at most ${LIMITS.riddleAnswer} characters, letters and numbers only, and the clue never says it. The clue has at most ${LIMITS.clue} characters.`,
    head: (item) => `: ${item.clue ?? ''}`,
    details: (item) => [`   answer: ${item.answer ?? ''}`, `   message after solving: ${item.successMessage ?? ''}`],
  },
};

const LESSON_FIELDS = { title: TEXT, text: TEXT, keyPoints: TEXTS };

export interface WrittenPackage {
  topics: string[];
  passages: Passage[];
  lesson: Lesson | null;
  stations: RetestStation[];
  seenTexts: string[];
  maxWords: number;
  language: LearningLanguage;
}

export interface ReviewedContent {
  lesson: Lesson | null;
  stations: RetestStation[];
  completed: boolean;
  lessonFixed: boolean;
  itemsFixed: number;
  roundsRemoved: number;
  unordered: number[];
}

interface ItemFix {
  station: number;
  item: number;
  changes: Item;
}

export function isItem(value: unknown): value is Item {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function kindsIn(stations: RetestStation[]): RetestKind[] {
  return RETEST_KINDS.filter((kind) => stations.some((station) => station.kind === kind));
}

function placesOf(stations: RetestStation[], kind: RetestKind): { station: number; item: number; content: Item }[] {
  return stations.flatMap((each, station) => (each.kind === kind ? retestItemsOf(each).map((content, item) => ({ station, item, content })) : []));
}

function itemLines(stations: RetestStation[], kind: RetestKind): string[] {
  const { label, head, details } = KIND_REVIEWS[kind];
  return placesOf(stations, kind).flatMap(({ content }, i) => [`${label} ${i + 1}${head(content)}`, ...details(content)]);
}

function packageBlock({ lesson, stations }: WrittenPackage): string {
  return [
    ...(lesson ? [`LESSON TITLE: ${lesson.title}`, `LESSON TEXT: ${lesson.text}`, `KEY POINTS: ${lesson.keyPoints.join(' / ')}`] : []),
    ...kindsIn(stations).flatMap((kind) => itemLines(stations, kind)),
  ].join('\n');
}

export function reviewPrompt(content: WrittenPackage): string {
  const language = languageOf(content.language).name;
  const kinds = kindsIn(content.stations);
  const problems = [
    'a fact, number or rule that the material contradicts or does not support',
    ...new Set(kinds.flatMap((kind) => KIND_REVIEWS[kind].problems)),
    ...(content.lesson ? ['an item about something the lesson does not teach'] : []),
    'a spelling, grammar or gender agreement mistake, or a garbled word',
  ];
  return [
    `You are the senior editor of remedial training for a worker who failed a workplace test. A cheaper model wrote the package below: ${content.lesson ? 'a short lesson, then a retest' : 'a short retest'} (${kinds.map((kind) => KIND_REVIEWS[kind].plural).join(', ')}), in ${language}. Check it against the source material and fix only what is wrong.`,
    `A problem is: ${problems.join('; ')}.`,
    'For each item with a problem, return the full corrected item with its number (index, counted from 1). Change as little as needed and keep the item testing the same point. Leave correct items out of the lists.',
    ...knownMistakeLines({ place: 'package', kinds, language: content.language, withLesson: Boolean(content.lesson) }),
    ...falseOrderLine(kinds, 'Put the number of such a round in noOrder, and do not fix it.'),
    `Rules for an item you correct, never a reason to change a correct one: ${kinds.map((kind) => KIND_REVIEWS[kind].rule).join(' ')} ${GERSHAYIM_RULE}`,
    ...(content.lesson ? ['For the lesson, set changed to true only if it has a factual or language mistake, and then return the whole corrected lesson with the smallest change, the same paragraphs, about the same length and the same number of key points. Otherwise set changed to false and return it as is.'] : []),
    `Write in natural ${language}, plain hyphens only.`,
    '',
    `WEAK TOPICS: ${content.topics.join(' | ')}`,
    '',
    'SOURCE MATERIAL:',
    passageBlock(content.passages),
    '',
    '=== PACKAGE ===',
    packageBlock(content),
  ].join('\n');
}

export function reviewSchema(content: Pick<WrittenPackage, 'lesson' | 'stations'>): Record<string, unknown> {
  const objectOf = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties) });
  const lists = kindsIn(content.stations).map((kind) => [kind, { type: 'array', items: objectOf({ index: INDEX, problem: TEXT, ...KIND_REVIEWS[kind].fields }) }]);
  return objectOf({
    ...(content.lesson && { lesson: objectOf({ changed: { type: 'boolean' }, problem: TEXT, ...LESSON_FIELDS }) }),
    ...Object.fromEntries(lists),
    ...(content.stations.some(({ kind }) => kind === 'order') && { noOrder: { type: 'array', items: INDEX } }),
  });
}

function sameShape(before: unknown, after: unknown): boolean {
  if (Array.isArray(before)) return Array.isArray(after) && after.length === before.length && before.every((value, i) => sameShape(value, after[i]));
  if (typeof before === 'string') return typeof after === 'string' && (Boolean(after.trim()) || !before.trim());
  return typeof before === typeof after;
}

function changesOf(before: Item, fix: Item, fields: Record<string, unknown>): Item | null {
  const clean = cleanContent(fix);
  const keys = Object.keys(fields).filter((key) => before[key] !== undefined);
  if (!keys.every((key) => sameShape(before[key], clean[key]))) return null;
  const changed = keys.filter((key) => JSON.stringify(before[key]) !== JSON.stringify(clean[key]));
  return changed.length > 0 ? Object.fromEntries(changed.map((key) => [key, clean[key]])) : null;
}

export function addsNoProblem(before: string[], after: string[]): boolean {
  return after.every((problem) => before.includes(problem));
}

function fixesIn(stations: RetestStation[], answer: Item): ItemFix[] {
  return kindsIn(stations).flatMap((kind) => {
    const places = placesOf(stations, kind);
    const fixes = new Map<number, ItemFix>();
    for (const fix of Array.isArray(answer[kind]) ? answer[kind] : []) {
      const place = isItem(fix) ? places[Number(fix.index) - 1] : undefined;
      const changes = place && changesOf(place.content, fix, KIND_REVIEWS[kind].fields);
      if (changes) fixes.set(Number(fix.index), { station: place.station, item: place.item, changes });
    }
    return [...fixes.values()];
  });
}

function withItems(station: RetestStation, items: Item[]): RetestStation {
  const listKey = ITEM_LIST[station.kind];
  return { ...station, content: listKey ? { ...station.content, [listKey]: items } : items[0] };
}

function withFix(station: RetestStation, fix: ItemFix): RetestStation {
  return withItems(station, retestItemsOf(station).map((item, i) => (i === fix.item ? { ...item, ...fix.changes } : item)));
}

function stationProblems(content: WrittenPackage, stations: RetestStation[], position: number, station = stations[position]): string[] {
  const seen = [...content.seenTexts, ...stations.filter((_, i) => i !== position).flatMap(stationItemTexts)];
  return retestStationProblems(station.kind, station.content, retestItemsOf(station).length, content.topics, new Set(content.passages.map((p) => p.id)), seen);
}

export function applyFixes<T>(fixes: T[], accept: (fix: T) => boolean): void {
  let waiting = fixes;
  let tried = Infinity;
  while (waiting.length > 0 && waiting.length < tried) {
    tried = waiting.length;
    waiting = waiting.filter((fix) => !accept(fix));
  }
}

function fixedStations(content: WrittenPackage, answer: Item): RetestStation[] {
  const stations = [...content.stations];
  const accept = (fix: ItemFix): boolean => {
    const next = withFix(stations[fix.station], fix);
    if (!addsNoProblem(stationProblems(content, stations, fix.station), stationProblems(content, stations, fix.station, next))) return false;
    stations[fix.station] = next;
    return true;
  };
  applyFixes(fixesIn(content.stations, answer), accept);
  return stations;
}

function changedItems(before: RetestStation, after: RetestStation): number[] {
  const written = retestItemsOf(before);
  return retestItemsOf(after).flatMap((item, i) => (JSON.stringify(item) === JSON.stringify(written[i]) ? [] : [i]));
}

function changedCount(before: RetestStation[], after: RetestStation[]): number {
  return before.reduce((sum, station, i) => sum + changedItems(station, after[i]).length, 0);
}

function fixedLesson(lesson: Lesson, fix: unknown, maxWords: number): Lesson | null {
  if (!isItem(fix) || fix.changed !== true) return null;
  const { title, text, keyPoints } = lesson;
  const changes = changesOf({ title, text, keyPoints }, fix, LESSON_FIELDS);
  if (!changes) return null;
  const fixed: Lesson = { ...lesson, ...changes };
  return addsNoProblem(lessonTextProblems(lesson, maxWords), lessonTextProblems(fixed, maxWords)) ? fixed : null;
}

export function applyReview(content: WrittenPackage, answer: Item): ReviewedContent {
  const lesson = content.lesson && fixedLesson(content.lesson, answer.lesson, content.maxWords);
  const stations = fixedStations(content, answer);
  return { lesson: lesson ?? content.lesson, stations, completed: true, lessonFixed: Boolean(lesson), itemsFixed: changedCount(content.stations, stations), roundsRemoved: 0, unordered: [] };
}

export async function withoutFailedFixes(content: WrittenPackage, reviewed: ReviewedContent, meter: CostMeter): Promise<ReviewedContent> {
  const sourceTexts = proofSourceOf(content.passages, reviewed.lesson).texts;
  const stations = [...reviewed.stations];
  for (const [position, written] of content.stations.entries()) {
    const fixed = stations[position];
    const changed = changedItems(written, fixed);
    if (changed.length === 0) continue;
    const mismatches = await checkAnswers(fixed.kind, fixed.content, sourceTexts, meter);
    const failed = changed.filter((i) => mismatches.some((mismatch) => mismatch.item === i));
    if (failed.length === 0) continue;
    const writtenItems = retestItemsOf(written);
    const restored = withItems(fixed, retestItemsOf(fixed).map((item, i) => (failed.includes(i) ? writtenItems[i] : item)));
    const stillValid = addsNoProblem(stationProblems(content, stations, position, written), stationProblems(content, stations, position, restored));
    stations[position] = stillValid ? restored : written;
  }
  return { ...reviewed, stations, itemsFixed: changedCount(content.stations, stations) };
}

export function withoutFalseOrder(reviewed: ReviewedContent, noOrder: unknown): ReviewedContent {
  const flagged = new Set(Array.isArray(noOrder) ? noOrder.map(Number) : []);
  const places = placesOf(reviewed.stations, 'order').filter((_, i) => flagged.has(i + 1));
  const unordered: number[] = [];
  let roundsRemoved = 0;
  const stations = reviewed.stations.map((station, position) => {
    const dropped = new Set(places.filter((place) => place.station === position).map(({ item }) => item));
    const kept = retestItemsOf(station).filter((_, i) => !dropped.has(i));
    if (dropped.size === 0) return station;
    if (kept.length === 0) {
      unordered.push(position);
      return station;
    }
    roundsRemoved += dropped.size;
    return withItems(station, kept);
  });
  return { ...reviewed, stations, roundsRemoved, unordered };
}

export async function replaceUnordered({ stations, unordered }: Pick<ReviewedContent, 'stations' | 'unordered'>, write: (others: RetestStation[]) => Promise<RetestStation>): Promise<RetestStation[]> {
  const current: (RetestStation | null)[] = [...stations];
  for (const position of unordered) {
    const others = current.filter((station, i): station is RetestStation => i !== position && station !== null);
    current[position] = await write(others).catch((err: unknown) => {
      console.warn('[learning] a station without a real order was not replaced', err);
      return others.length > 0 ? null : stations[position];
    });
  }
  return current.filter((station) => station !== null);
}

function isFullAnswer(answer: unknown, content: WrittenPackage): answer is Item {
  return isItem(answer) && kindsIn(content.stations).every((kind) => Array.isArray(answer[kind]));
}

export async function reviewPackage(content: WrittenPackage, meter: CostMeter): Promise<ReviewedContent> {
  const asWritten: ReviewedContent = { lesson: content.lesson, stations: content.stations, completed: false, lessonFixed: false, itemsFixed: 0, roundsRemoved: 0, unordered: [] };
  try {
    const response = await generate({
      ...REVIEW_CALL,
      contents: [{ role: 'user', parts: [{ text: reviewPrompt(content) }] }],
      jsonSchema: reviewSchema(content),
      temperature: 0,
    });
    meter.add(response.costUsd);
    const answer = parseJson<unknown>(response.text);
    if (isFullAnswer(answer, content)) return withoutFalseOrder(await withoutFailedFixes(content, applyReview(content, answer), meter), answer.noOrder);
    console.warn('[learning] the content check returned an unreadable answer');
  } catch (err) {
    if (err instanceof IncompleteAnswer) meter.add(err.costUsd);
    console.warn('[learning] content check failed', err);
  }
  return asWritten;
}

export function reviewNote(review: ReviewedContent): string {
  if (!review.completed) return `בדיקת התוכן עם AI לא הושלמה, ולכן ${review.lesson ? 'קטע הלימוד והתחנות נשארו' : 'התחנות נשארו'} כפי שנכתבו`;
  const items = review.itemsFixed === 1 ? 'פריט אחד' : `${review.itemsFixed} פריטים`;
  const parts = [review.lessonFixed ? 'את קטע הלימוד' : '', review.itemsFixed > 0 ? items : ''].filter(Boolean);
  const rounds = review.roundsRemoved === 1 ? 'סבב סידור אחד' : `${review.roundsRemoved} סבבי סידור`;
  const actions = [parts.length > 0 ? `תיקנה ${parts.join(' ועוד ')}` : '', review.roundsRemoved > 0 ? `הסירה ${rounds} בלי סדר אמיתי` : ''].filter(Boolean);
  return actions.length > 0 ? `בדיקת התוכן עם AI ${actions.join(', ו')}` : '';
}
