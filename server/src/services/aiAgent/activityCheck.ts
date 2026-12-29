import { languageOf } from '../../utils/languages';
import { falseOrderLine, knownMistakeLines } from '../knownMistakes';
import { addsNoProblem, applyFixes, INDEX, isItem, TEXT, TEXTS, type Item } from '../learning/packageReview';
import { evidenceFull } from './agentPrompts';
import { EDITOR_CALL, generate, IncompleteAnswer, parseJson } from './gemini';
import { similarItems } from './similarItems';
import { cleanContent, describeProblems, needsSources, validateStation, type Problem } from './stationFormats';
import type { DraftActivity, DraftStation, Evidence, Language, StationKind } from './types';

type FieldNames = Record<string, string>;

interface KindFields {
  list?: string;
  item: FieldNames;
  station: FieldNames;
}

const sameNames = (...names: string[]): FieldNames => Object.fromEntries(names.map((name) => [name, name]));

const KIND_FIELDS: Record<StationKind, KindFields> = {
  trivia: { list: 'questions', item: sameNames('text', 'answers', 'correctIndex', 'explanation'), station: {} },
  trueFalse: { list: 'statements', item: sameNames('text', 'isTrue'), station: {} },
  order: { list: 'rounds', item: sameNames('title', 'cards'), station: {} },
  ballGame: { list: 'questions', item: sameNames('text', 'correct', 'wrong'), station: {} },
  enteringText: { list: 'fields', item: sameNames('statement', 'rightAnswer', 'keywords'), station: { formTitle: 'title' } },
  feedback: { list: 'items', item: sameNames('text'), station: { formTitle: 'title', introText: 'introText' } },
  photoTask: { list: 'missions', item: sameNames('title', 'description'), station: { formTitle: 'header', introText: 'description' } },
  text: { item: {}, station: sameNames('content') },
  riddle: { item: {}, station: sameNames('clue', 'answer', 'successMessage') },
};
const STATION_NAMES = sameNames('title', 'description');
const ACTIVITY_NAMES = sameNames('title', 'intro', 'outro');

const FIX_SCHEMA = {
  type: 'object',
  properties: {
    station: INDEX,
    item: INDEX,
    problem: TEXT,
    title: TEXT,
    description: TEXT,
    text: TEXT,
    answers: TEXTS,
    correctIndex: INDEX,
    explanation: TEXT,
    isTrue: { type: 'boolean' },
    cards: TEXTS,
    correct: TEXT,
    wrong: TEXTS,
    statement: TEXT,
    rightAnswer: TEXT,
    keywords: TEXTS,
    content: TEXT,
    clue: TEXT,
    answer: TEXT,
    successMessage: TEXT,
    formTitle: TEXT,
    introText: TEXT,
  },
  required: ['station', 'item', 'problem'],
};

export interface CheckInput {
  prompt: string;
  topics: string[];
  language: Language;
  evidence: Evidence[];
  draft: DraftActivity;
  planApproved?: boolean;
  kindsChosen?: boolean;
  rewritten?: number[];
}

export interface StationRewrite {
  position: number;
  reason: string;
  instruction: string;
}

export interface CheckedActivity {
  draft: DraftActivity;
  fixed: string[];
  rewrites: StationRewrite[];
}

function checksTopic({ planApproved, rewritten }: CheckInput): boolean {
  return !planApproved && !rewritten;
}

function checkedPositions({ draft, rewritten }: CheckInput): number[] {
  return rewritten ?? draft.stations.map((_, position) => position);
}

function checkedKinds(input: CheckInput): StationKind[] {
  return [...new Set(checkedPositions(input).map((position) => input.draft.stations[position].kind))];
}

function similarItemsLine(input: CheckInput): string[] {
  const pairs = similarItems(input.draft.stations, checkedPositions(input));
  return pairs.length > 0 ? [`These pairs of items (station.item) share many words, so check first whether they ask about the same fact: ${pairs.map((pair) => pair.join(' and ')).join('; ')}.`] : [];
}

function itemsOf(station: DraftStation): Item[] {
  const { list } = KIND_FIELDS[station.kind];
  const items = list ? station.content[list] : [];
  return Array.isArray(items) ? items.filter(isItem) : [];
}

function stationLines(station: DraftStation, position: number): string[] {
  const { list, station: names } = KIND_FIELDS[station.kind];
  const own = Object.fromEntries(Object.entries(names).map(([name, key]) => [name, station.content[key]]));
  const head = { title: station.title, description: station.description, ...own, sources: list ? undefined : station.content.sourceIds };
  return [
    `STATION ${position + 1} (${station.kind})`,
    `  item 0: ${JSON.stringify(head)}`,
    ...itemsOf(station).map(({ sourceIds, ...item }, i) => `  item ${i + 1}: ${JSON.stringify({ ...item, sources: sourceIds })}`),
    '',
  ];
}

const NO_ORDER_PROBLEM = 'order: the material gives no real order for these cards';

const TOPIC_RULE = 'Also check that every station is about the requested topic. The topic is what the request asks the activity to be about; when the request lists the other subjects of its source file (after "שעוסק גם ב:" or "which also covers:"), those subjects are context, not the topic. Judge a station by what its items test, not by its title. A station that mainly tests one of those other subjects, or anything outside the topic, goes in offTopic with its number, the reason, and a one sentence instruction in English for rewriting it about the requested topic (which part of the topic it should test). Do not fix the items of an off-topic station. A request without such a list asks for everything it names.';

export function checkPrompt(input: CheckInput): string {
  const { draft, evidence } = input;
  const language = languageOf(input.language).name;
  const positions = checkedPositions(input);
  const kinds = checkedKinds(input);
  const cited = new Set(positions.flatMap((position) => draft.stations[position].evidenceIds));
  return [
    `You are the senior editor of game based workplace training in ${language}. The activity below was built from the company documents: stations of multiple choice questions (trivia), true/false statements (trueFalse), ordering cards (order), a ball game with short answers (ballGame), typed short answers (enteringText), a riddle, short text screens and a feedback form. Check it against the source material and fix only what is wrong.`,
    `A problem is: a fact, number or rule that the material contradicts or does not support; a wrong answer marked correct, or a TRUE/FALSE mark that is wrong (check each statement: does it describe what the material says is right? then it is TRUE); a question with two correct answers or none; an answer that does not answer its question; ordering cards of a real sequence that are listed in the wrong order; a riddle or typed answer that is wrong, or that the clue does not lead to; a spelling, grammar or gender agreement mistake, a garbled word, or a word in another alphabet where ${language} is needed.`,
    'For each item with a problem, return its station number and item number (item counted from 1) and the corrected fields of that item, with the same field names as shown, plus problem: one short sentence on what was wrong. Change as little as needed and keep the item testing the same point. A trivia question keeps exactly 4 answers and correctIndex counts from 0. A ballGame question keeps one correct answer and exactly 3 wrong ones, 1-3 words each. Order cards are listed in the correct order. Item 0 is the station itself: its title, its description and, for text, riddle and form stations, their own fields. Leave correct items out of the list.',
    ...knownMistakeLines({ place: 'activity', kinds, language: input.language }),
    ...similarItemsLine(input),
    ...falseOrderLine(kinds, 'Put the station and the item of such a round in noOrder, and do not fix it.'),
    ...(checksTopic(input) ? [TOPIC_RULE] : []),
    'For the activity title, intro and outro, set changed to true only if they have a factual or language mistake, and then return all three with the smallest change. Otherwise set changed to false and return them as is.',
    `Write in natural ${language}, plain hyphens only. Do not mention the material, documents or ids in the text.`,
    '',
    `REQUEST: ${input.prompt}`,
    `TOPICS: ${input.topics.join(' | ')}`,
    '',
    'SOURCE MATERIAL:',
    evidence.filter((e) => cited.has(e.id)).map(evidenceFull).join('\n\n'),
    '',
    '=== ACTIVITY ===',
    `ACTIVITY TITLE: ${draft.title}`,
    `INTRO: ${draft.intro}`,
    `OUTRO: ${draft.outro}`,
    '',
    ...positions.flatMap((position) => stationLines(draft.stations[position], position)),
  ].join('\n');
}

export function checkSchema(withTopic: boolean, withOrder = false): Record<string, unknown> {
  const objectOf = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties) });
  return objectOf({
    ...(withTopic && { offTopic: { type: 'array', items: objectOf({ station: INDEX, reason: TEXT, instruction: TEXT }) } }),
    ...(withOrder && { noOrder: { type: 'array', items: objectOf({ station: INDEX, item: INDEX }) } }),
    activity: objectOf({ changed: { type: 'boolean' }, problem: TEXT, title: TEXT, intro: TEXT, outro: TEXT }),
    fixes: { type: 'array', items: FIX_SCHEMA },
  });
}

function replaces(before: unknown, after: unknown): boolean {
  if (Array.isArray(before)) return Array.isArray(after) && after.length > 0;
  if (typeof before === 'string') return typeof after === 'string' && Boolean(after.trim());
  return typeof before === typeof after;
}

function withFields<T extends object>(target: T, fix: Item, names: FieldNames): T {
  const before = target as Item;
  const changes = Object.entries(names).filter(([name, key]) => replaces(before[key], fix[name])).map(([name, key]) => [key, cleanContent(fix[name])]);
  return { ...target, ...Object.fromEntries(changes) };
}

function withFix(station: DraftStation, fix: Item): DraftStation {
  const { list, item, station: names } = KIND_FIELDS[station.kind];
  if (fix.item === 0) return { ...withFields(station, fix, STATION_NAMES), content: withFields(station.content, fix, names) };
  if (!list) return station;
  const items = itemsOf(station).map((each, i) => (i + 1 === fix.item ? withFields(each, fix, item) : each));
  return { ...station, content: { ...station.content, [list]: items } };
}

function problemsOf(station: DraftStation): Problem[] {
  return validateStation(station.kind, station.content, new Set(station.evidenceIds));
}

function problemKeys(problems: Problem[]): string[] {
  return problems.map(({ code, item }) => `${code} ${item ?? ''}`);
}

function offTopicIn(answer: Item, input: CheckInput): StationRewrite[] {
  const found = new Map<number, StationRewrite>();
  for (const each of Array.isArray(answer.offTopic) ? answer.offTopic.filter(isItem) : []) {
    const position = Number(each.station) - 1;
    const station = input.draft.stations[position];
    if (station && needsSources(station.kind)) found.set(position, { position, reason: String(each.reason ?? ''), instruction: String(each.instruction ?? '') });
  }
  return [...found.values()];
}

function falseOrdersIn(answer: Item, input: CheckInput): Map<number, Set<number>> {
  const found = new Map<number, Set<number>>();
  const checked = checkedPositions(input);
  for (const each of Array.isArray(answer.noOrder) ? answer.noOrder.filter(isItem) : []) {
    const position = Number(each.station) - 1;
    const round = Number(each.item) - 1;
    const station = checked.includes(position) ? input.draft.stations[position] : undefined;
    if (station?.kind === 'order' && itemsOf(station)[round]) found.set(position, (found.get(position) ?? new Set()).add(round));
  }
  return found;
}

function withoutRounds(station: DraftStation, dropped: Set<number>): DraftStation {
  const content = { ...station.content, rounds: itemsOf(station).filter((_, round) => !dropped.has(round)) };
  return { ...station, content, problems: problemsOf({ ...station, content }).map((p) => describeProblems([p])) };
}

function unorderedRewrite(station: DraftStation, position: number): StationRewrite {
  const cards = itemsOf(station).flatMap((round) => (Array.isArray(round.cards) ? round.cards : []));
  return { position, reason: 'אין סדר אמיתי בין הכרטיסים', instruction: `Ask about these rules, which have no fixed order: ${cards.join('; ')}` };
}

export function applyCheck(input: CheckInput, answer: Item & { fixes: unknown[] }): CheckedActivity {
  const { draft } = input;
  const offTopic = checksTopic(input) ? offTopicIn(answer, input) : [];
  const falseOrders = falseOrdersIn(answer, input);
  const unordered = [...falseOrders].filter(([position, rounds]) => rounds.size === itemsOf(draft.stations[position]).length).map(([position]) => position);
  const replaced = checksTopic(input) && !input.kindsChosen ? unordered.filter((position) => !offTopic.some((each) => each.position === position)) : [];
  const rewrites = [...offTopic, ...replaced.map((position) => unorderedRewrite(draft.stations[position], position))];
  const open = new Set(checkedPositions(input).filter((position) => !rewrites.some((each) => each.position === position)));
  const stations = [...draft.stations];
  const fixed: string[] = [];
  const accept = (fix: Item): boolean => {
    const position = Number(fix.station) - 1;
    if (!open.has(position) || falseOrders.get(position)?.has(Number(fix.item) - 1)) return false;
    const before = stations[position];
    const after = withFix(before, fix);
    const problems = problemsOf(after);
    if (JSON.stringify(after) === JSON.stringify(before) || !addsNoProblem(problemKeys(problemsOf(before)), problemKeys(problems))) return false;
    stations[position] = { ...after, problems: problems.map((p) => describeProblems([p])) };
    fixed.push(`${fix.station}.${fix.item} ${fix.problem}`);
    return true;
  };
  applyFixes(answer.fixes.filter(isItem), accept);
  for (const [position, rounds] of falseOrders) {
    if (unordered.includes(position)) {
      stations[position] = { ...stations[position], problems: [...stations[position].problems, NO_ORDER_PROBLEM] };
    } else if (open.has(position)) {
      stations[position] = withoutRounds(stations[position], rounds);
      fixed.push(...[...rounds].map((round) => `${position + 1}.${round + 1} אין סדר אמיתי בין הכרטיסים, והסבב הוסר`));
    }
  }
  const { activity } = answer;
  if (!isItem(activity) || activity.changed !== true) return { draft: { ...draft, stations }, fixed, rewrites };
  return { draft: { ...withFields(draft, activity, ACTIVITY_NAMES), stations }, fixed: [...fixed, String(activity.problem)], rewrites };
}

function isCheckAnswer(answer: unknown): answer is Item & { fixes: unknown[] } {
  return isItem(answer) && Array.isArray(answer.fixes);
}

export async function checkActivity(input: CheckInput): Promise<{ checked: CheckedActivity | null; costUsd: number }> {
  try {
    const response = await generate({
      ...EDITOR_CALL,
      contents: [{ role: 'user', parts: [{ text: checkPrompt(input) }] }],
      jsonSchema: checkSchema(checksTopic(input), checkedKinds(input).includes('order')),
      temperature: 0,
    });
    const answer = parseJson<unknown>(response.text);
    if (isCheckAnswer(answer)) return { checked: applyCheck(input, answer), costUsd: response.costUsd };
    console.warn('[aiAgent] the activity check returned an unreadable answer');
    return { checked: null, costUsd: response.costUsd };
  } catch (err) {
    console.warn('[aiAgent] the activity check failed', err);
    return { checked: null, costUsd: err instanceof IncompleteAnswer ? err.costUsd : 0 };
  }
}

export function checkNote(checked: CheckedActivity | null): string {
  if (!checked) return 'בדיקת התוכן עם AI לא הושלמה, והפעילות נשארה כפי שנכתבה';
  const parts = [
    checked.fixed.length > 0 ? `תיקונים: ${checked.fixed.join('; ')}` : '',
    checked.rewrites.length > 0 ? `תחנות לכתיבה מחדש: ${checked.rewrites.map(({ position, reason }) => `${position + 1} (${reason})`).join('; ')}` : '',
  ].filter(Boolean);
  return `בדיקת התוכן עם AI: ${parts.join('. ') || 'לא נמצאו בעיות'}`;
}
