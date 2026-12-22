import crypto from 'node:crypto';
import { Types } from 'mongoose';
import { LearningPackage, LearningTopicMap, type ILearningPackage, type ITopicMapEntry } from '../../models';
import { classifyTopics, topicKey, type CostMeter } from './content';
import { answerKey, withTopics } from './gaps';
import { ITEM_LIST } from './retestStations';
import type { GradedAnswer, LearningLanguage, LearningSettings, Lesson, ProcessKind, RetestStation } from './types';

export const PACKAGE_MAX_AGE_DAYS = 30;
export const MAX_EXTRA_TOPICS = 1;
export const MIN_TOPICS_FOR_EXTRA = 2;
const DAY_MS = 24 * 60 * 60_000;
const CANDIDATE_LIMIT = 50;

export interface PackageKey {
  activityId: Types.ObjectId;
  language: LearningLanguage;
  kind: ProcessKind;
  round: number;
  afterPackageId: Types.ObjectId | null;
  settingsKey: string;
  topicKeys: string[];
}

export interface PackageContent {
  topics: string[];
  lesson: Lesson | null;
  stations: RetestStation[];
  documentIds: string[];
  costUsd: number;
}

export function topicKeysOf(topics: string[]): string[] {
  return [...new Set(topics.map(topicKey).filter(Boolean))].sort();
}

export function contentSettingsKey(settings: LearningSettings, input: { perStation: number; withLesson: boolean }): string {
  const shaping = {
    documentIds: [...settings.documentIds].sort(),
    webSearch: settings.webSearch,
    lessonMaxWords: settings.lessonMaxWords,
    retestFormat: settings.retestFormat,
    perStation: input.perStation,
    withLesson: input.withLesson,
    lessonMedia: settings.lessonMedia,
    topicMedia: settings.lessonMedia ? settings.topicMedia : [],
  };
  return crypto.createHash('sha1').update(JSON.stringify(shaping)).digest('hex');
}

export function pickPackage<T extends { topicKeys: string[]; createdAt: Date }>(candidates: T[], wanted: string[]): T | null {
  if (wanted.length === 0) return null;
  let best: { candidate: T; extra: number } | null = null;
  for (const candidate of candidates) {
    const covered = new Set(candidate.topicKeys);
    if (!wanted.every((key) => covered.has(key))) continue;
    const extra = covered.size - wanted.length;
    if (extra > 0 && (extra > MAX_EXTRA_TOPICS || wanted.length < MIN_TOPICS_FOR_EXTRA)) continue;
    const better = !best || extra < best.extra || (extra === best.extra && candidate.createdAt.getTime() > best.candidate.createdAt.getTime());
    if (better) best = { candidate, extra };
  }
  return best?.candidate ?? null;
}

function shuffled<T>(list: T[], random: () => number): T[] {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

export function shuffledStations(stations: RetestStation[], random: () => number = Math.random): RetestStation[] {
  return stations.map((station) => {
    const listKey = ITEM_LIST[station.kind];
    const items = listKey ? station.content[listKey] : undefined;
    if (!listKey || !Array.isArray(items)) return station;
    return { ...station, content: { ...station.content, [listKey]: shuffled(items, random) } };
  });
}

export function oneAtATime(): <T>(key: string, run: () => Promise<T>) => Promise<T> {
  const tails = new Map<string, Promise<unknown>>();
  return async <T>(key: string, run: () => Promise<T>): Promise<T> => {
    const before = tails.get(key) ?? Promise.resolve();
    const mine = before.then(run);
    const tail = mine.catch(() => undefined);
    tails.set(key, tail);
    try {
      return await mine;
    } finally {
      if (tails.get(key) === tail) tails.delete(key);
    }
  };
}

export function packageQueueKey(key: PackageKey): string {
  return [key.activityId, key.language, key.kind, key.round, key.afterPackageId ?? '-', key.settingsKey, key.topicKeys.join('|')].join('/');
}

export async function findPackage(key: PackageKey, now: Date): Promise<ILearningPackage | null> {
  if (key.topicKeys.length === 0) return null;
  const candidates = await LearningPackage.find(
    {
      activityId: key.activityId,
      language: key.language,
      kind: key.kind,
      round: key.round,
      afterPackageId: key.afterPackageId,
      settingsKey: key.settingsKey,
      topicKeys: { $all: key.topicKeys },
      createdAt: { $gte: new Date(now.getTime() - PACKAGE_MAX_AGE_DAYS * DAY_MS) },
    },
    { topicKeys: 1, createdAt: 1 },
  ).sort({ createdAt: -1 }).limit(CANDIDATE_LIMIT).lean();
  const picked = pickPackage(candidates, key.topicKeys);
  if (!picked) return null;
  return LearningPackage.findOneAndUpdate({ _id: picked._id }, { $inc: { uses: 1 } }, { returnDocument: 'after' }).lean();
}

export async function savePackage(key: PackageKey, content: PackageContent): Promise<Types.ObjectId> {
  const created = await LearningPackage.create({
    activityId: key.activityId,
    language: key.language,
    kind: key.kind,
    round: key.round,
    afterPackageId: key.afterPackageId,
    settingsKey: key.settingsKey,
    topics: content.topics,
    topicKeys: topicKeysOf(content.topics),
    lesson: content.lesson,
    stations: content.stations,
    documentIds: content.documentIds,
    costUsd: content.costUsd,
  });
  return created._id;
}

function entryId(key: string, text: string): string {
  return `${key}\n${text.trim()}`;
}

export function storedTopicsFor(entries: ITopicMapEntry[], answers: Pick<GradedAnswer, 'gameId' | 'questionIndex' | 'text'>[]): Map<string, string> {
  const first = new Map<string, string>();
  for (const entry of entries) {
    const id = entryId(entry.key, entry.text);
    if (!first.has(id)) first.set(id, entry.topic);
  }
  const result = new Map<string, string>();
  for (const answer of answers) {
    const key = answerKey(answer);
    const topic = first.get(entryId(key, answer.text));
    if (topic) result.set(key, topic);
  }
  return result;
}

function isDuplicateKey(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: number }).code === 11000);
}

async function addTopicEntries(activityId: Types.ObjectId, language: LearningLanguage, entries: ITopicMapEntry[]): Promise<ITopicMapEntry[]> {
  const push = () => LearningTopicMap.findOneAndUpdate(
    { activityId, language },
    { $push: { entries: { $each: entries } } },
    { upsert: true, returnDocument: 'after', projection: { entries: 1 } },
  ).lean();
  const saved = await push().catch((err: unknown) => (isDuplicateKey(err) ? push() : Promise.reject(err)));
  return saved?.entries ?? entries;
}

interface NamingInput {
  activityId: Types.ObjectId;
  language: LearningLanguage;
  answers: GradedAnswer[];
  knownTopics: string[];
  meter: CostMeter;
  beforeAi?: () => Promise<void>;
}

const namingQueue = oneAtATime();

export async function nameTopicsOnce(input: NamingInput): Promise<GradedAnswer[]> {
  if (input.answers.every((a) => a.topic)) return input.answers;
  return namingQueue(`${input.activityId}/${input.language}`, () => nameWithStoredTopics(input));
}

async function nameWithStoredTopics(input: NamingInput): Promise<GradedAnswer[]> {
  const stored = (await LearningTopicMap.findOne({ activityId: input.activityId, language: input.language }, { entries: 1 }).lean())?.entries ?? [];
  const named = withTopics(input.answers, storedTopicsFor(stored, input.answers.filter((a) => !a.topic)));
  const missing = named.filter((a) => !a.topic);
  if (missing.length === 0) return named;
  await input.beforeAi?.();
  const known = [...new Set([...input.knownTopics, ...stored.map((e) => e.topic)])];
  const classified = await classifyTopics(missing.map((a) => ({ key: answerKey(a), text: a.text })), input.language, known, input.meter);
  const entries = missing.flatMap((a) => {
    const topic = classified.get(answerKey(a));
    return topic ? [{ key: answerKey(a), text: a.text.trim(), topic }] : [];
  });
  if (entries.length === 0) return named;
  const saved = await addTopicEntries(input.activityId, input.language, entries);
  return withTopics(named, storedTopicsFor(saved, missing));
}

export async function removeSharedContent(activityId: Types.ObjectId): Promise<void> {
  await Promise.all([LearningPackage.deleteMany({ activityId }), LearningTopicMap.deleteMany({ activityId })]);
}
