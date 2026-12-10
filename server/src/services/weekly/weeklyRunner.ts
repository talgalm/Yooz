import { Types } from 'mongoose';
import { ADMIN_EMAIL } from '../../config';
import {
  Activity,
  Employee,
  GenerationRequest,
  KnowledgeDocument,
  LearningProcess,
  Organization,
  Report,
  WeeklyActivity,
  defaultWebSearchFor,
  type IEmployee,
  type IOrganization,
  type IWeeklyActivity,
  type IWeeklyPlan,
} from '../../models';
import { createParticipantSession } from '../../utils/participantAuth';
import { runRequest, saveRequest, withoutBlockingStations } from '../aiAgent/agentRunner';
import { appBaseUrl, sendEmail } from '../email';
import { sanitizeLearningSettings } from '../learning/settings';
import type { LearningSettings } from '../learning/types';
import { chooseMaterial, topicsToPlan, type Material, type MaterialDoc, type PastWeek, type WeakTopic } from './material';
import { newWeeklyMessage } from './messages';
import { dueSlot, isDue, LATE_LIMIT_MS, publishTimeFor, shiftSlot, upcomingSlots } from './slots';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEAK_TOPIC_DAYS = 60;
const MIN_STATIONS = 2;
const STALE_BUILD_MS = 45 * 60 * 1000;
const PAST_WEEKS_SHOWN = 20;
const WORKER_WEEKS_SHOWN = 4;
export const TOPIC_MAX = 200;

export const DEFAULT_PLAN: IWeeklyPlan = { enabled: false, dayOfWeek: 0, hour: 8, stationCount: 5, language: 'he', notifyWorkers: true, learning: { enabled: true, passMark: 60 } };

export class WeeklyError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export function planOf(organization: Pick<IOrganization, 'weeklyPlan'>): IWeeklyPlan {
  const stored = organization.weeklyPlan;
  return { ...DEFAULT_PLAN, ...(stored ?? {}), learning: { ...DEFAULT_PLAN.learning, ...(stored?.learning ?? {}) } };
}

export function weeklyLearning(plan: IWeeklyPlan, contactEmail?: string): LearningSettings | null {
  return plan.learning.enabled ? sanitizeLearningSettings({ enabled: true, passMark: plan.learning.passMark, contactEmail }) : null;
}

const toMaterialDoc = (d: { _id: unknown; title: string; topics?: string[]; createdAt: Date }): MaterialDoc => ({ _id: String(d._id), title: d.title, topics: d.topics ?? [], createdAt: new Date(d.createdAt) });

const registered = (organizationId: Types.ObjectId) => ({ organizationId, username: { $type: 'string' as const } });

async function materialInput(organization: Pick<IOrganization, '_id'>, now: Date) {
  const bankKey = String(organization._id);
  const [docs, weak, past, lastPublished] = await Promise.all([
    KnowledgeDocument.find({ bankKey, status: 'ready' }, { title: 1, topics: 1, createdAt: 1 }).lean(),
    LearningProcess.aggregate<{ _id: string; count: number }>([
      { $match: { organizationId: organization._id, createdAt: { $gte: new Date(now.getTime() - WEAK_TOPIC_DAYS * DAY_MS) } } },
      { $unwind: '$topics' },
      { $match: { 'topics.weak': true } },
      { $group: { _id: '$topics.topic', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    WeeklyActivity.find({ organizationId: organization._id, status: 'published' }, { slot: 1, topics: 1 }).sort({ slot: -1 }).limit(12).lean(),
    WeeklyActivity.findOne({ organizationId: organization._id, status: 'published', materialUpTo: { $exists: true } }, { materialUpTo: 1 }).sort({ materialUpTo: -1 }).lean(),
  ]);
  return {
    docs: docs.map(toMaterialDoc),
    weak: weak.filter((w) => w._id).map((w): WeakTopic => ({ topic: String(w._id), count: w.count })),
    past: past.map((w): PastWeek => ({ slot: new Date(w.slot), topics: w.topics ?? [] })),
    since: lastPublished?.materialUpTo ? new Date(lastPublished.materialUpTo) : null,
  };
}

export async function previewMaterial(organization: IOrganization, topic: string | undefined, now = new Date()): Promise<(Material & { documents: string[] }) | null> {
  const input = await materialInput(organization, now);
  const material = chooseMaterial({ ...input, topic, language: planOf(organization).language });
  if (!material) return null;
  const titles = new Map(input.docs.map((d) => [d._id, d.title]));
  return { ...material, documents: material.documentIds.map((id) => titles.get(id) ?? '').filter(Boolean) };
}

async function notifyWorkers(organization: IOrganization, activityName: string): Promise<number> {
  const workers = await Employee.find(registered(organization._id), { username: 1, name: 1, language: 1 }).lean();
  let sent = 0;
  for (const worker of workers) {
    const message = newWeeklyMessage({ language: worker.language, workerName: worker.name, organization: organization.name, activityName, url: `${appBaseUrl()}/my` });
    const result = await sendEmail({ to: [worker.username as string], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
    if (result.success) sent += 1;
    else console.error('[weekly] email failed', String(worker._id), result.error);
  }
  return sent;
}

export async function buildWeekly(weeklyId: string, now = new Date()): Promise<void> {
  const weekly = await WeeklyActivity.findOneAndUpdate(
    { _id: weeklyId, status: { $in: ['planned', 'failed'] } },
    { $set: { status: 'building', startedAt: now }, $unset: { error: 1 } },
    { new: true },
  );
  if (!weekly) return;
  try {
    const organization = await Organization.findById(weekly.organizationId).lean();
    if (!organization) throw new WeeklyError('not_found');
    const plan = planOf(organization);
    const learning = weeklyLearning(plan, organization.contactEmail);
    if (weekly.source === 'series' && weekly.activityId) {
      const ready = await Activity.findOneAndUpdate({ _id: weekly.activityId, organizationId: organization._id }, { $set: { status: 'live' } }, { new: true, projection: { name: 1, learning: 1 } }).lean();
      if (!ready) throw new WeeklyError('not_found');
      if (learning && !ready.learning?.enabled) await Activity.updateOne({ _id: ready._id }, { $set: { learning } });
      weekly.status = 'published';
      weekly.publishedAt = new Date();
      await weekly.save();
      if (plan.notifyWorkers) {
        weekly.notified = await notifyWorkers(organization, ready.name);
        await weekly.save();
      }
      return;
    }
    const input = await materialInput(organization, now);
    const material = chooseMaterial({ ...input, topic: weekly.topic, language: plan.language });
    const webSearch = defaultWebSearchFor(organization);
    if (!material || (input.docs.length === 0 && webSearch === 'off')) throw new WeeklyError('no_material');
    const request = await GenerationRequest.create({
      requestedByEmail: plan.ownerEmail || organization.createdByEmail || ADMIN_EMAIL,
      bankKey: String(organization._id),
      organizationId: organization._id,
      mode: material.mode,
      prompt: material.prompt,
      settings: { stationCount: plan.stationCount, activityCount: 1, language: plan.language, documentIds: material.documentIds, webSearch, approvePlan: false, manualKinds: [] },
    });
    weekly.requestId = request._id;
    weekly.source = material.source;
    weekly.topics = material.topics;
    weekly.documentIds = material.documentIds.map((id) => new Types.ObjectId(id));
    await weekly.save();

    await runRequest(String(request._id));
    const finished = await GenerationRequest.findById(request._id).lean();
    if (!finished || !['ready', 'stopped'].includes(finished.status)) throw new WeeklyError(finished?.error || 'ai_failed');
    const drafts = withoutBlockingStations(finished.drafts, new Set(finished.evidence.map((e) => e.id))).filter((d) => d.stations.length >= MIN_STATIONS);
    if (drafts.length === 0) throw new WeeklyError('no_valid_stations');
    const [activityId] = await saveRequest(String(request._id), drafts.slice(0, 1));
    const activity = await Activity.findByIdAndUpdate(activityId, { $set: { status: 'live', ...(learning && { learning }) } }, { new: true, projection: { name: 1 } }).lean();

    weekly.status = 'published';
    weekly.activityId = activityId;
    weekly.publishedAt = new Date();
    if (material.materialUpTo) weekly.materialUpTo = material.materialUpTo;
    await weekly.save();
    if (plan.notifyWorkers && activity) {
      weekly.notified = await notifyWorkers(organization, activity.name);
      await weekly.save();
    }
  } catch (err) {
    if (!(err instanceof WeeklyError)) console.error('[weekly] build failed', weeklyId, err);
    await WeeklyActivity.updateOne({ _id: weekly._id }, { $set: { status: 'failed', error: err instanceof WeeklyError ? err.code : 'ai_failed' } });
  }
}

let queue: Promise<void> = Promise.resolve();

export function queueBuild(weeklyId: string): void {
  queue = queue.then(() => buildWeekly(weeklyId)).catch((err) => console.error('[weekly] queue step failed', weeklyId, err));
}

async function slotRow(organizationId: Types.ObjectId, slot: Date) {
  try {
    return await WeeklyActivity.findOneAndUpdate({ organizationId, slot }, { $setOnInsert: { status: 'planned', extra: false } }, { upsert: true, new: true });
  } catch {
    return WeeklyActivity.findOne({ organizationId, slot });
  }
}

export async function runWeeklySweep(now = new Date()): Promise<number> {
  await recoverInterruptedWeeklies(now);
  const organizations = await Organization.find({ 'weeklyPlan.enabled': true }, { weeklyPlan: 1 }).lean();
  let queued = 0;
  for (const organization of organizations) {
    const due = new Set<string>();
    const slot = dueSlot(planOf(organization), now);
    if (slot) {
      const row = await slotRow(organization._id, slot);
      if (row?.status === 'planned' && (!row.publishAt || isDue(row.publishAt, now))) due.add(String(row._id));
    }
    const moved = await WeeklyActivity.find(
      { organizationId: organization._id, status: 'planned', publishAt: { $lte: now, $gt: new Date(now.getTime() - LATE_LIMIT_MS) } },
      { _id: 1 },
    ).lean();
    for (const row of moved) due.add(String(row._id));
    for (const id of due) queueBuild(id);
    queued += due.size;
  }
  return queued;
}

export async function movePublication(organization: IOrganization, slot: Date, time: { day: unknown; hour: unknown } | null, now = new Date()): Promise<void> {
  const plan = planOf(organization);
  if (!plan.enabled) throw new WeeklyError('plan_off');
  const row = await WeeklyActivity.findOne({ organizationId: organization._id, slot });
  if (row && !['planned', 'skipped'].includes(row.status)) throw new WeeklyError('not_upcoming');
  const upcoming = upcomingSlots(plan, now, SERIES_LOOKAHEAD).some((s) => s.getTime() === slot.getTime());
  const movedAhead = Boolean(row?.publishAt && row.publishAt > now);
  if (!upcoming && !movedAhead) throw new WeeklyError('not_upcoming');
  if (!time) {
    if (row) await WeeklyActivity.updateOne({ _id: row._id }, { $unset: { publishAt: 1 } });
    return;
  }
  const at = publishTimeFor(slot, time.day, time.hour, now);
  if (!at) throw new WeeklyError('invalid_time');
  await WeeklyActivity.updateOne(
    { organizationId: organization._id, slot },
    { $set: { publishAt: at }, $setOnInsert: { status: 'planned', extra: false } },
    { upsert: true },
  );
}

export async function recoverInterruptedWeeklies(now = new Date()): Promise<number> {
  const result = await WeeklyActivity.updateMany(
    { status: 'building', startedAt: { $lt: new Date(now.getTime() - STALE_BUILD_MS) } },
    { $set: { status: 'failed', error: 'interrupted' } },
  );
  return result.modifiedCount;
}

export interface PlanInput {
  enabled: boolean;
  dayOfWeek: number;
  hour: number;
  stationCount: number;
  language: 'he' | 'en';
  notifyWorkers: boolean;
  learning: IWeeklyPlan['learning'];
}

export async function savePlan(organization: IOrganization, input: PlanInput, ownerEmail: string, now = new Date()): Promise<IWeeklyPlan> {
  const previous = planOf(organization);
  const turnedOn = input.enabled && !(organization.weeklyPlan?.enabled ?? false);
  const plan: IWeeklyPlan = {
    ...input,
    ownerEmail: turnedOn || !previous.ownerEmail ? ownerEmail : previous.ownerEmail,
    ...(turnedOn ? { enabledAt: now } : previous.enabledAt ? { enabledAt: previous.enabledAt } : {}),
  };
  await Organization.updateOne({ _id: organization._id }, { $set: { weeklyPlan: plan } });
  if (previous.dayOfWeek !== plan.dayOfWeek || previous.hour !== plan.hour) {
    const future = await WeeklyActivity.find({ organizationId: organization._id, extra: false, status: { $in: ['planned', 'skipped'] }, slot: { $gt: now } });
    for (const row of future) {
      const moved = shiftSlot(row.slot, plan);
      if (moved <= now || (await WeeklyActivity.exists({ organizationId: organization._id, slot: moved, _id: { $ne: row._id } }))) await row.deleteOne();
      else await WeeklyActivity.updateOne({ _id: row._id }, { $set: { slot: moved }, $unset: { publishAt: 1 } });
    }
  }
  if (turnedOn) await fillTopics(organization, plan, now);
  return plan;
}

export const SERIES_LOOKAHEAD = 26;

export async function planWeek(organization: IOrganization, slot: Date, change: { topic: string; skipped: boolean }, now = new Date()): Promise<void> {
  const plan = planOf(organization);
  const slots = plan.enabled ? upcomingSlots(plan, now, SERIES_LOOKAHEAD) : [];
  if (!slots.some((s) => s.getTime() === slot.getTime())) throw new WeeklyError('not_upcoming');
  const topic = change.topic.trim().slice(0, TOPIC_MAX);
  const editable = { organizationId: organization._id, slot, status: { $in: ['planned', 'skipped'] } };
  const current = await WeeklyActivity.findOne(editable, { activityId: 1, source: 1 }).lean();
  const seriesWeek = current?.source === 'series' && Boolean(current.activityId);
  if (seriesWeek && !topic && !change.skipped) return;
  const moving = seriesWeek
    ? await WeeklyActivity.find({ organizationId: organization._id, source: 'series', status: 'planned', activityId: { $exists: true }, slot: { $gte: slot } }, { activityId: 1 }).sort({ slot: 1 }).lean()
    : [];
  if (moving.length > 0) await WeeklyActivity.deleteMany({ _id: { $in: moving.map((row) => row._id) } });
  if (!topic && !change.skipped) {
    await WeeklyActivity.deleteOne(editable);
  } else {
    await WeeklyActivity.updateOne(
      editable,
      { $set: { status: change.skipped ? 'skipped' : 'planned', topic, extra: false }, $unset: { activityId: 1, source: 1 } },
      { upsert: true },
    );
  }
  const parts = moving.map((row) => row.activityId).filter((id): id is Types.ObjectId => Boolean(id));
  if (parts.length > 0) await placeSeries(organization, parts, slots.filter((s) => s > slot));
}

export function freeSlotsFor(slots: Date[], taken: { slot: Date; status: string; topic?: string; activityId?: unknown }[], count: number): Date[] {
  const busy = new Set(taken.filter((row) => row.status !== 'planned' || row.topic || row.activityId).map((row) => new Date(row.slot).getTime()));
  return slots.filter((slot) => !busy.has(slot.getTime())).slice(0, count);
}

async function fillTopics(organization: Pick<IOrganization, '_id'>, plan: IWeeklyPlan, now: Date): Promise<number> {
  const slots = upcomingSlots(plan, now, SERIES_LOOKAHEAD);
  const [docs, rows] = await Promise.all([
    KnowledgeDocument.find({ bankKey: String(organization._id), status: 'ready' }, { title: 1, topics: 1, createdAt: 1 }).lean(),
    WeeklyActivity.find({ organizationId: organization._id, $or: [{ status: 'published' }, { slot: { $in: slots } }] }, { slot: 1, status: 1, topic: 1, topics: 1, activityId: 1 }).lean(),
  ]);
  const covered = rows.flatMap((row) => [row.topic ?? '', ...(row.topics ?? [])]).filter(Boolean);
  const free = freeSlotsFor(slots, rows, slots.length);
  const topics = topicsToPlan(docs.map(toMaterialDoc), covered, free.length);
  for (const [index, topic] of topics.entries()) {
    await WeeklyActivity.updateOne(
      { organizationId: organization._id, slot: free[index] },
      { $set: { status: 'planned', topic, extra: false }, $unset: { activityId: 1, source: 1 } },
      { upsert: true },
    );
  }
  return topics.length;
}

export async function planTopics(organization: IOrganization, now = new Date()): Promise<number> {
  const plan = planOf(organization);
  if (!plan.enabled) throw new WeeklyError('plan_off');
  const planned = await fillTopics(organization, plan, now);
  if (planned === 0) throw new WeeklyError('no_topics');
  return planned;
}

async function placeSeries(organization: IOrganization, parts: Types.ObjectId[], slots: Date[]): Promise<Date[]> {
  const taken = await WeeklyActivity.find({ organizationId: organization._id, slot: { $in: slots } }, { slot: 1, status: 1, topic: 1, activityId: 1 }).lean();
  const free = freeSlotsFor(slots, taken, parts.length);
  for (const [index, slot] of free.entries()) {
    await WeeklyActivity.updateOne(
      { organizationId: organization._id, slot },
      { $set: { status: 'planned', source: 'series', activityId: parts[index], topic: '', extra: false } },
      { upsert: true },
    );
  }
  return free;
}

export async function scheduleSeries(organization: IOrganization, activityIds: string[], now = new Date()): Promise<Date[]> {
  const plan = planOf(organization);
  if (!plan.enabled) throw new WeeklyError('plan_off');
  const ids = activityIds.filter((id) => Types.ObjectId.isValid(id));
  const activities = await Activity.find({ _id: { $in: ids }, organizationId: organization._id, learningRetestOf: { $exists: false } }, { _id: 1 }).lean();
  const ordered = ids.filter((id) => activities.some((a) => String(a._id) === id));
  if (ordered.length === 0) throw new WeeklyError('not_found');
  const already = await WeeklyActivity.find({ organizationId: organization._id, activityId: { $in: ordered.map((id) => new Types.ObjectId(id)) } }, { activityId: 1 }).lean();
  const pending = ordered.filter((id) => !already.some((row) => String(row.activityId) === id));
  return placeSeries(organization, pending.map((id) => new Types.ObjectId(id)), upcomingSlots(plan, now, SERIES_LOOKAHEAD));
}

export async function buildNow(organization: IOrganization, topic: string, now = new Date()): Promise<string> {
  if (await WeeklyActivity.exists({ organizationId: organization._id, status: 'building' })) throw new WeeklyError('busy');
  const row = await WeeklyActivity.create({ organizationId: organization._id, slot: now, extra: true, status: 'planned', ...(topic.trim() && { topic: topic.trim().slice(0, TOPIC_MAX) }) });
  queueBuild(String(row._id));
  return String(row._id);
}

export async function retryWeek(organization: IOrganization, weeklyId: string): Promise<void> {
  if (!Types.ObjectId.isValid(weeklyId)) throw new WeeklyError('not_found');
  const reset = await WeeklyActivity.updateOne({ _id: weeklyId, organizationId: organization._id, status: 'failed' }, { $set: { status: 'planned' }, $unset: { error: 1 } });
  if (reset.modifiedCount === 0) throw new WeeklyError('not_found');
  queueBuild(weeklyId);
}

type PastRow = Pick<IWeeklyActivity, '_id' | 'slot' | 'extra' | 'status' | 'source' | 'topic' | 'topics' | 'documentIds' | 'error' | 'activityId' | 'publishedAt' | 'notified' | 'requestId'>;

export async function scheduleFor(organization: IOrganization, now = new Date()) {
  const plan = planOf(organization);
  const rows = await WeeklyActivity.find({ organizationId: organization._id }).sort({ slot: -1 }).limit(PAST_WEEKS_SHOWN + SERIES_LOOKAHEAD + 4).lean();
  const bySlot = new Map(rows.map((row) => [row.slot.getTime(), row]));
  const slots = plan.enabled ? upcomingSlots(plan, now) : [];
  const seriesRows = rows.filter((row) => row.source === 'series' && row.status === 'planned' && row.activityId && row.slot > now);
  const seriesNames = new Map((await Activity.find({ _id: { $in: seriesRows.map((row) => row.activityId).filter((id): id is Types.ObjectId => Boolean(id)) } }, { name: 1 }).lean()).map((a) => [String(a._id), a.name]));
  const plannedAhead = rows.filter((row) => !row.extra && row.slot > now && (row.status === 'skipped' || (row.status === 'planned' && (row.topic || row.activityId))));
  const lastPlanned = Math.max(0, ...plannedAhead.map((row) => row.slot.getTime()));
  const extended = plan.enabled && lastPlanned > 0 ? upcomingSlots(plan, now, SERIES_LOOKAHEAD).filter((slot) => slot.getTime() <= lastPlanned) : [];
  const waiting = (row: (typeof rows)[number]) => row.status === 'planned' && Boolean(row.publishAt && row.publishAt > now);
  const movedAhead = rows.filter((row) => row.slot <= now && waiting(row)).map((row) => row.slot).reverse();
  const upcoming = [...movedAhead, ...(extended.length > slots.length ? extended : slots)].map((slot) => {
    const row = bySlot.get(slot.getTime());
    const preset = row?.source === 'series' && row.status === 'planned' && row.activityId ? { id: String(row.activityId), name: seriesNames.get(String(row.activityId)) ?? '' } : null;
    return { slot, publishAt: row?.publishAt ?? null, topic: row?.topic ?? '', skipped: row?.status === 'skipped', ...(preset && { activity: preset }) };
  });
  const past: PastRow[] = rows.filter((row) => !waiting(row) && (row.slot <= now || !['planned', 'skipped'].includes(row.status))).slice(0, PAST_WEEKS_SHOWN);
  const activityIds = past.map((row) => row.activityId).filter((id): id is Types.ObjectId => Boolean(id));
  const documentIds = past.flatMap((row) => row.documentIds ?? []);
  const [activities, documents, done, workers, next] = await Promise.all([
    Activity.find({ _id: { $in: activityIds } }, { name: 1, code: 1, status: 1 }).lean(),
    KnowledgeDocument.find({ _id: { $in: documentIds } }, { title: 1 }).lean(),
    Report.aggregate<{ _id: Types.ObjectId; workers: number }>([
      { $match: { activityId: { $in: activityIds }, completionStatus: 'completed', employeeId: { $type: 'objectId' } } },
      { $group: { _id: { activityId: '$activityId', employeeId: '$employeeId' } } },
      { $group: { _id: '$_id.activityId', workers: { $sum: 1 } } },
    ]),
    Employee.countDocuments(registered(organization._id)),
    plan.enabled && upcoming[0] && !upcoming[0].skipped && !('activity' in upcoming[0]) ? previewMaterial(organization, upcoming[0].topic || undefined, now) : Promise.resolve(null),
  ]);
  const activityById = new Map(activities.map((a) => [String(a._id), a]));
  const titleById = new Map(documents.map((d) => [String(d._id), d.title]));
  const doneById = new Map(done.map((d) => [String(d._id), d.workers]));
  return {
    plan: { enabled: plan.enabled, dayOfWeek: plan.dayOfWeek, hour: plan.hour, stationCount: plan.stationCount, language: plan.language, notifyWorkers: plan.notifyWorkers, learning: plan.learning },
    configured: Boolean(organization.weeklyPlan),
    workers,
    next: next ? { source: next.source, topics: next.topics, documents: next.documents } : null,
    upcoming,
    past: past.map((row) => {
      const activity = row.activityId ? activityById.get(String(row.activityId)) : undefined;
      return {
        id: String(row._id),
        slot: row.slot,
        extra: row.extra,
        status: row.status,
        source: row.source ?? null,
        topic: row.topic ?? '',
        topics: row.topics ?? [],
        documents: (row.documentIds ?? []).map((id) => titleById.get(String(id)) ?? '').filter(Boolean),
        error: row.error ?? null,
        requestId: row.requestId ? String(row.requestId) : null,
        publishedAt: row.publishedAt ?? null,
        notified: row.notified ?? 0,
        activity: activity ? { id: String(activity._id), name: activity.name, code: activity.code } : null,
        done: activity ? doneById.get(String(activity._id)) ?? 0 : 0,
      };
    }),
  };
}

export interface WorkerWeeklyItem {
  id: string;
  name: string;
  publishedAt: Date;
  done: boolean;
}

export async function weeklyForWorker(employee: Pick<IEmployee, '_id' | 'organizationId'>): Promise<WorkerWeeklyItem[]> {
  const rows = await WeeklyActivity.find({ organizationId: employee.organizationId, status: 'published' }, { activityId: 1, publishedAt: 1, slot: 1 }).sort({ publishedAt: -1 }).limit(WORKER_WEEKS_SHOWN).lean();
  const ids = rows.map((row) => row.activityId).filter((id): id is Types.ObjectId => Boolean(id));
  const [activities, reports] = await Promise.all([
    Activity.find({ _id: { $in: ids }, status: 'live' }, { name: 1 }).lean(),
    Report.find({ activityId: { $in: ids }, employeeId: employee._id, completionStatus: 'completed' }, { activityId: 1 }).lean(),
  ]);
  const names = new Map(activities.map((a) => [String(a._id), a.name]));
  const finished = new Set(reports.map((r) => String(r.activityId)));
  return rows
    .filter((row) => row.activityId && names.has(String(row.activityId)))
    .map((row) => ({
      id: String(row._id),
      name: names.get(String(row.activityId)) as string,
      publishedAt: new Date(row.publishedAt ?? row.slot),
      done: finished.has(String(row.activityId)),
    }));
}

export async function weeklySessionFor(employee: Pick<IEmployee, '_id' | 'organizationId' | 'name' | 'email' | 'phone' | 'language'>, weeklyId: string, lang?: string) {
  if (!Types.ObjectId.isValid(weeklyId)) throw new WeeklyError('not_found');
  const row = await WeeklyActivity.findOne({ _id: weeklyId, organizationId: employee.organizationId, status: 'published' }, { activityId: 1 }).lean();
  const activity = row?.activityId ? await Activity.findOne({ _id: row.activityId, status: 'live' }) : null;
  if (!activity) throw new WeeklyError('not_found');
  return createParticipantSession(activity, {
    activityCode: activity.code,
    displayName: employee.name,
    ...(employee.email && { email: employee.email }),
    ...(employee.phone && { phoneNumber: employee.phone }),
    employeeId: employee._id,
    lang: lang ?? employee.language,
  });
}
