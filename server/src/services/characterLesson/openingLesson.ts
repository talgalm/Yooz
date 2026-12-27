import type { Types } from 'mongoose';
import { Activity, GenerationRequest, Station, type IGenerationRequest, type IModuleConfig, type IStation } from '../../models';
import { safeName } from '../aiAgent/draftBuilder';
import type { Language } from '../aiAgent/types';
import { drawPortrait } from './portrait';
import { withoutItem, withStationFirst } from './placement';
import type { LessonInput } from './prompts';
import { testedPassages, testPointsOf } from './testPoints';
import { CHARACTER_LESSON, lessonSettings, type CharacterLessonSettings, type LessonStyle, type WrittenLesson } from './types';
import { checkLesson, pickVariety, writeLesson } from './writer';

const AI_TAG = 'ai';
const STATION_NAME: Record<Language, string> = { he: 'שיעור קצר', en: 'Short lesson' };

type BuiltRequest = Pick<IGenerationRequest, '_id' | 'requestedByEmail' | 'prompt' | 'settings' | 'topics' | 'drafts' | 'evidence'>;
type LessonDoc = Pick<IStation, '_id' | 'name' | 'type' | 'description' | 'tags' | 'settings' | 'createdByEmail'>;

interface OpenActivity {
  module: IModuleConfig;
  lessons: LessonDoc[];
}

async function record(requestId: Types.ObjectId, step: string, message: string, costUsd = 0): Promise<void> {
  await GenerationRequest.updateOne({ _id: requestId }, { $push: { log: { at: new Date(), step, message, costUsd } }, $inc: { costUsd } });
}

export function lessonInputOf(request: Pick<BuiltRequest, 'topics' | 'settings' | 'drafts' | 'evidence'>, person: string): LessonInput | null {
  const [draft] = request.drafts;
  const passages = testedPassages(request.drafts, request.evidence);
  if (!draft || passages.length === 0) return null;
  return { activityTitle: draft.title, topics: request.topics, language: request.settings.language, passages, test: testPointsOf(request.drafts), person };
}

async function writtenLesson(request: BuiltRequest): Promise<WrittenLesson | null> {
  const { person, correctAt } = pickVariety();
  const input = lessonInputOf(request, person);
  if (!input) {
    await record(request._id, 'opening_lesson_failed', 'לא נכתב שיעור פתיחה: אין לפעילות קטעי מקור');
    return null;
  }
  const written = await writeLesson(input, correctAt);
  if (!written.lesson) {
    await record(request._id, 'opening_lesson_failed', `לא נכתב שיעור פתיחה תקין, והפעילות יוצאת בלעדיו: ${written.problems.join('; ')}`, written.costUsd);
    return null;
  }
  await record(request._id, 'opening_lesson', `נכתב שיעור פתיחה: ${written.lesson.title}`, written.costUsd);
  const checked = await checkLesson(input, written.lesson);
  const outcome = checked.completed ? checked.fixed.join('; ') || 'לא נמצאו בעיות' : 'הבדיקה לא הושלמה, והשיעור נשאר כפי שנכתב';
  await record(request._id, 'opening_lesson_check', `בדיקת שיעור הפתיחה עם AI: ${outcome}`, checked.costUsd);
  return checked.lesson;
}

async function lessonForRequest(request: BuiltRequest, style: LessonStyle): Promise<CharacterLessonSettings | null> {
  const lesson = await writtenLesson(request);
  if (!lesson) return null;
  const portrait = await drawPortrait(lesson.character);
  const message = portrait.url ? `תמונת הדמות: ${lesson.character.name}, ${lesson.character.role}` : 'לא נוצרה תמונה לדמות, והשיעור יוצא בלעדיה';
  await record(request._id, portrait.url ? 'opening_lesson_image' : 'opening_lesson_image_failed', message, portrait.costUsd);
  return lessonSettings(lesson, style, portrait.url);
}

const stillInPreview = (activityId: Types.ObjectId, module: IModuleConfig) => ({ _id: activityId, status: 'preview', 'module.items': { $size: module.items.length } });

async function openActivity(activityId: Types.ObjectId): Promise<OpenActivity | null> {
  const activity = await Activity.findOne({ _id: activityId, status: 'preview' }, { module: 1 }).lean();
  if (!activity?.module) return null;
  const refs = activity.module.items.filter((item) => item.type === 'station').map((item) => item.ref);
  const lessons = await Station.find({ _id: { $in: refs }, type: CHARACTER_LESSON }).lean();
  return { module: activity.module, lessons };
}

async function placeFirst(activityId: Types.ObjectId, stationId: Types.ObjectId): Promise<boolean> {
  const activity = await openActivity(activityId);
  if (!activity || activity.lessons.length > 0) return false;
  const placed = await Activity.updateOne(stillInPreview(activityId, activity.module), { $set: withStationFirst(activity.module, stationId) });
  return placed.modifiedCount > 0;
}

async function addLesson(activityId: Types.ObjectId, requestId: Types.ObjectId, style: LessonStyle): Promise<boolean> {
  const request = await GenerationRequest.findById(requestId, { requestedByEmail: 1, prompt: 1, settings: 1, topics: 1, drafts: 1, evidence: 1 }).lean();
  if (!request) return false;
  const settings = await lessonForRequest(request, style);
  if (!settings) return false;
  const kind = STATION_NAME[request.settings.language];
  const station = await Station.create({ name: safeName(`${kind}: ${settings.title}`, kind), type: CHARACTER_LESSON, settings: { ...settings }, createdByEmail: request.requestedByEmail, tags: [AI_TAG] });
  if (await placeFirst(activityId, station._id)) return true;
  await Station.deleteOne({ _id: station._id });
  return false;
}

function usedElsewhere(activityId: Types.ObjectId, stationId: Types.ObjectId): Promise<unknown> {
  return Activity.exists({ _id: { $ne: activityId }, 'module.items.ref': stationId });
}

async function restyle(activityId: Types.ObjectId, lesson: LessonDoc, style: LessonStyle): Promise<void> {
  if (lesson.settings.style === style) return;
  if (!(await usedElsewhere(activityId, lesson._id))) {
    await Station.updateOne({ _id: lesson._id }, { $set: { 'settings.style': style } });
    return;
  }
  const { name, type, description, tags, createdByEmail } = lesson;
  const own = await Station.create({ name, type, description, tags, createdByEmail, settings: { ...lesson.settings, style } });
  await Activity.updateOne({ _id: activityId, status: 'preview' }, { $set: { 'module.items.$[item].ref': own._id } }, { arrayFilters: [{ 'item.ref': lesson._id }] });
}

async function removeLesson(activityId: Types.ObjectId, module: IModuleConfig, lesson: LessonDoc): Promise<void> {
  const position = module.items.findIndex((item) => String(item.ref) === String(lesson._id));
  const removed = await Activity.updateOne(stillInPreview(activityId, module), { $set: withoutItem(module, position) });
  if (removed.modifiedCount > 0 && !(await usedElsewhere(activityId, lesson._id))) await Station.deleteOne({ _id: lesson._id });
}

export interface LessonTarget {
  activityId: Types.ObjectId;
  requestId?: Types.ObjectId | null;
}

export async function addMissingLesson({ activityId, requestId }: LessonTarget, style: LessonStyle | null | undefined): Promise<boolean> {
  if (!style || !requestId) return false;
  try {
    const activity = await openActivity(activityId);
    if (!activity || activity.lessons.length > 0) return false;
    return await addLesson(activityId, requestId, style);
  } catch (err) {
    console.error('[characterLesson] adding the opening lesson failed', String(activityId), err);
    return false;
  }
}

export async function matchLesson(target: LessonTarget, style: LessonStyle | null): Promise<boolean> {
  const activity = await openActivity(target.activityId);
  if (!activity) return false;
  if (activity.lessons.length === 0) return addMissingLesson(target, style);
  const own = activity.lessons.find((lesson) => lesson.tags?.includes(AI_TAG));
  if (own && style) await restyle(target.activityId, own, style);
  if (own && !style) await removeLesson(target.activityId, activity.module, own);
  return false;
}
