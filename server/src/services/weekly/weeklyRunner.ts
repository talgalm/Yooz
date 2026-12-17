import { Types } from 'mongoose';
import { ADMIN_EMAIL } from '../../config';
import {
  Activity,
  CustomTheme,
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
  type IWeeklyLearning,
  type IWeeklyPlan,
} from '../../models';
import { createParticipantSession } from '../../utils/participantAuth';
import { runRequest, saveRequest, withoutBlockingStations } from '../aiAgent/agentRunner';
import { pretranslateActivity } from '../activityPretranslate';
import { wipePlays } from '../activityReset';
import { audienceOf, audiencesOf, workersOf, WHOLE_COMPANY } from '../audience';
import { bankFilterFor, holdTopicAssignment, queueTopicAssignment, topicsFor } from '../topicAssignment';
import { limitedRunner } from '../../utils/limitedRunner';
import { appBaseUrl, sendEmail } from '../email';
import { getSmsProvider } from '../sms/smsProvider';
import { sanitizeLearningSettings } from '../learning/settings';
import type { LearningSettings } from '../learning/types';
import { chooseMaterial, topicsOf, topicsToPlan, withBrief, type Material, type MaterialDoc, type PastWeek, type PlannedTopic, type WeakTopic } from './material';
import { newWeeklyMessage } from './messages';
import { dueSlot, isDue, lastSlot, LATE_LIMIT_MS, nextPublication, publishTimeFor, shiftSlot, upcomingSlots } from './slots';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEAK_TOPIC_DAYS = 60;
const MIN_STATIONS = 2;
const STALE_BUILD_MS = 45 * 60 * 1000;
const PAST_WEEKS_SHOWN = 20;
const WORKER_WEEKS_SHOWN = 4;
export const TOPIC_MAX = 200;

export const DEFAULT_PLAN: IWeeklyPlan = { enabled: false, dayOfWeek: 0, hour: 8, stationCount: 3, language: 'he', notifyWorkers: true, learning: { enabled: true, passMark: 60, daysUntilRetest: 2 } };

export class WeeklyError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export function writtenLanguage(languages: string[]): 'he' | 'en' {
  return !languages.includes('he') && languages.includes('en') ? 'en' : 'he';
}

export function companyLearning(organization: Pick<IOrganization, 'weeklyPlan' | 'weeklyPlans' | 'learning'>): IWeeklyLearning {
  const earliest = organization.weeklyPlans?.find((p) => p.learning)?.learning ?? organization.weeklyPlan?.learning;
  return { ...DEFAULT_PLAN.learning, ...(organization.learning ?? earliest ?? {}) };
}

export function planOf(organization: Pick<IOrganization, 'weeklyPlan' | 'weeklyPlans' | 'learning'>, audience: string): IWeeklyPlan {
  const stored = audience === WHOLE_COMPANY ? organization.weeklyPlan : organization.weeklyPlans?.find((p) => p.audience === audience);
  const plan = { ...DEFAULT_PLAN, ...(stored ?? {}), learning: stored?.learning ? { ...DEFAULT_PLAN.learning, ...stored.learning } : companyLearning(organization) };
  const languages = plan.languages?.length ? plan.languages : [plan.language];
  return { ...plan, languages, language: writtenLanguage(languages) };
}

async function offerLanguages(activityId: Types.ObjectId, plan: IWeeklyPlan): Promise<void> {
  const offered = (plan.languages ?? []).filter((code) => code !== 'he');
  if (offered.length === 0) return;
  const opensIn = plan.language === 'he' && !plan.languages?.includes('he') ? offered[0] : null;
  await Activity.updateOne({ _id: activityId }, { $addToSet: { languages: { $each: offered } }, ...(opensIn && { $set: { defaultLanguage: opensIn } }) });
  pretranslateActivity(String(activityId), offered.filter((code) => code !== plan.language)).catch((err) => console.error('[weekly] translation failed', String(activityId), err));
}

export function weeklyLearning(plan: IWeeklyPlan, contactEmail?: string): LearningSettings | null {
  return plan.learning.enabled ? sanitizeLearningSettings({ enabled: true, passMark: plan.learning.passMark, daysUntilRetest: plan.learning.daysUntilRetest, hoursUntilRetest: plan.learning.hoursUntilRetest, contactEmail }) : null;
}

type BankDoc = { _id: unknown; title: string; topics?: string[]; departmentTopics?: { departmentId: Types.ObjectId; topic: string }[]; createdAt: Date };
const MATERIAL_FIELDS = { title: 1, topics: 1, departmentTopics: 1, createdAt: 1 };
const toMaterialDoc = (audience: string) => (d: BankDoc): MaterialDoc => ({ _id: String(d._id), title: d.title, topics: topicsFor({ topics: d.topics ?? [], departmentTopics: d.departmentTopics }, audience), createdAt: new Date(d.createdAt) });

const registered = (organizationId: Types.ObjectId) => ({ organizationId, username: { $type: 'string' as const } });

async function audienceWorkerIds(organizationId: Types.ObjectId, audience: string): Promise<Types.ObjectId[] | null> {
  if (audience === WHOLE_COMPANY) return null;
  const workers = await Employee.find({ organizationId, ...workersOf(audience) }, { _id: 1 }).lean();
  return workers.map((worker) => worker._id);
}

async function materialInput(organization: Pick<IOrganization, '_id' | 'sites'>, audience: string, now: Date) {
  const bankKey = String(organization._id);
  const workerIds = await audienceWorkerIds(organization._id, audience);
  const [docs, weak, past, lastPublished] = await Promise.all([
    KnowledgeDocument.find({ bankKey, ...bankFilterFor(audience), status: 'ready' }, MATERIAL_FIELDS).lean(),
    LearningProcess.aggregate<{ _id: string; count: number }>([
      { $match: { organizationId: organization._id, ...(workerIds && { employeeId: { $in: workerIds } }), createdAt: { $gte: new Date(now.getTime() - WEAK_TOPIC_DAYS * DAY_MS) } } },
      { $unwind: '$topics' },
      { $match: { 'topics.weak': true } },
      { $group: { _id: '$topics.topic', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    WeeklyActivity.find({ organizationId: organization._id, audience, status: 'published' }, { slot: 1, topics: 1 }).sort({ slot: -1 }).limit(12).lean(),
    WeeklyActivity.findOne({ organizationId: organization._id, audience, status: 'published', materialUpTo: { $exists: true } }, { materialUpTo: 1 }).sort({ materialUpTo: -1 }).lean(),
  ]);
  return {
    docs: docs.map(toMaterialDoc(audience)),
    weak: weak.filter((w) => w._id).map((w): WeakTopic => ({ topic: String(w._id), count: w.count })),
    past: past.map((w): PastWeek => ({ slot: new Date(w.slot), topics: w.topics ?? [] })),
    since: lastPublished?.materialUpTo ? new Date(lastPublished.materialUpTo) : null,
  };
}

export async function previewMaterial(organization: IOrganization, audience: string, topic: string | undefined, now = new Date()): Promise<(Material & { documents: string[] }) | null> {
  const input = await materialInput(organization, audience, now);
  const material = chooseMaterial({ ...input, topic, language: planOf(organization, audience).language });
  if (!material) return null;
  const titles = new Map(input.docs.map((d) => [d._id, d.title]));
  return { ...material, documents: material.documentIds.map((id) => titles.get(id) ?? '').filter(Boolean) };
}

async function notifyWorkers(organization: IOrganization, activityName: string, audience: string): Promise<number> {
  const workers = await Employee.find({ ...registered(organization._id), ...workersOf(audience) }, { username: 1, email: 1, phone: 1, name: 1, language: 1 }).lean();
  let sent = 0;
  for (const worker of workers) {
    const message = newWeeklyMessage({ language: worker.language, workerName: worker.name, organization: organization.name, activityName, url: `${appBaseUrl()}/my` });
    const email = worker.email ?? (worker.username?.includes('@') ? worker.username : undefined);
    const result = email
      ? await sendEmail({ to: [email], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' })
      : worker.phone
        ? await getSmsProvider().send(worker.phone, message.sms)
        : { success: false, error: 'no_contact' };
    if (result.success) sent += 1;
    else console.error('[weekly] email failed', String(worker._id), result.error);
  }
  return sent;
}

async function startBuild(organization: IOrganization, plan: IWeeklyPlan, audience: string, topic: string | undefined, now: Date) {
  const input = await materialInput(organization, audience, now);
  const scoped = audience !== WHOLE_COMPANY || (organization.sites?.length ?? 0) > 0;
  const material = chooseMaterial({ ...input, topic, language: plan.language });
  const webSearch = defaultWebSearchFor(organization);
  if (!material || (input.docs.length === 0 && webSearch === 'off')) throw new WeeklyError('no_material');
  const request = await GenerationRequest.create({
    requestedByEmail: plan.ownerEmail || organization.createdByEmail || ADMIN_EMAIL,
    bankKey: String(organization._id),
    organizationId: organization._id,
    mode: material.mode,
    prompt: withBrief(material.prompt, plan.brief, plan.language),
    settings: { stationCount: plan.stationCount, activityCount: 1, language: plan.language, documentIds: material.documentIds.length > 0 || !scoped ? material.documentIds : input.docs.map((doc) => doc._id), webSearch, approvePlan: false, manualKinds: [] },
  });
  return {
    material,
    found: {
      requestId: request._id,
      source: material.source,
      topics: material.topics,
      documentIds: material.documentIds.map((id) => new Types.ObjectId(id)),
      ...(material.materialUpTo && { materialUpTo: material.materialUpTo }),
    },
  };
}

async function finishBuild(requestId: Types.ObjectId): Promise<Types.ObjectId> {
  await runRequest(String(requestId));
  const finished = await GenerationRequest.findById(requestId).lean();
  if (!finished || !['ready', 'stopped'].includes(finished.status)) throw new WeeklyError(finished?.error || 'ai_failed');
  const drafts = withoutBlockingStations(finished.drafts, new Set(finished.evidence.map((e) => e.id))).filter((d) => d.stations.length >= MIN_STATIONS);
  if (drafts.length === 0) throw new WeeklyError('no_valid_stations');
  const [activityId] = await saveRequest(String(requestId), drafts.slice(0, 1));
  return activityId;
}

async function discardPrepared(activityId: Types.ObjectId | undefined): Promise<void> {
  if (!activityId) return;
  await Activity.deleteOne({ _id: activityId, status: 'preview' });
  await Report.deleteMany({ activityId });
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
    const plan = planOf(organization, weekly.audience ?? WHOLE_COMPANY);
    const learning = weeklyLearning(plan, organization.contactEmail);
    if (weekly.activityId) {
      await wipePlays(weekly.activityId);
      const ready = await Activity.findOneAndUpdate({ _id: weekly.activityId, organizationId: organization._id }, { $set: { status: 'live', ...(weekly.audience && { audience: weekly.audience }) } }, { new: true, projection: { name: 1, learning: 1 } }).lean();
      if (!ready) throw new WeeklyError('not_found');
      if (learning && !ready.learning?.enabled) await Activity.updateOne({ _id: ready._id }, { $set: { learning } });
      weekly.status = 'published';
      weekly.publishedAt = new Date();
      await weekly.save();
      if (plan.notifyWorkers) {
        weekly.notified = await notifyWorkers(organization, ready.name, weekly.audience ?? WHOLE_COMPANY);
        await weekly.save();
      }
      return;
    }
    const { found } = await startBuild(organization, plan, weekly.audience ?? WHOLE_COMPANY, weekly.topic, now);
    weekly.set(found);
    await weekly.save();

    const activityId = await finishBuild(found.requestId);
    await offerLanguages(activityId, plan);
    const activity = await Activity.findByIdAndUpdate(activityId, { $set: { status: 'live', ...(learning && { learning }), ...(weekly.audience && { audience: weekly.audience }) } }, { new: true, projection: { name: 1 } }).lean();

    weekly.status = 'published';
    weekly.activityId = activityId;
    weekly.publishedAt = new Date();
    await weekly.save();
    if (plan.notifyWorkers && activity) {
      weekly.notified = await notifyWorkers(organization, activity.name, weekly.audience ?? WHOLE_COMPANY);
      await weekly.save();
    }
  } catch (err) {
    if (!(err instanceof WeeklyError)) console.error('[weekly] build failed', weeklyId, err);
    await WeeklyActivity.updateOne({ _id: weekly._id }, { $set: { status: 'failed', error: err instanceof WeeklyError ? err.code : 'ai_failed' } });
  }
}

export async function prepareWeek(weeklyId: string, now = new Date()): Promise<void> {
  const weekly = await WeeklyActivity.findOneAndUpdate(
    { _id: weeklyId, status: 'planned', 'prepare.status': 'queued' },
    { $set: { prepare: { status: 'building', startedAt: now } } },
    { new: true },
  );
  if (!weekly) return;
  const stillThisWeek = { _id: weekly._id, status: 'planned', topic: weekly.topic, 'prepare.status': 'building', 'prepare.startedAt': now };
  try {
    const organization = await Organization.findById(weekly.organizationId).lean();
    if (!organization) throw new WeeklyError('not_found');
    const audience = weekly.audience ?? WHOLE_COMPANY;
    const plan = planOf(organization, audience);
    const { found } = await startBuild(organization, plan, audience, weekly.topic, now);
    await WeeklyActivity.updateOne(stillThisWeek, { $set: { requestId: found.requestId } });
    const activityId = await finishBuild(found.requestId);
    await offerLanguages(activityId, plan);
    const learning = weeklyLearning(plan, organization.contactEmail);
    if (audience || learning) await Activity.updateOne({ _id: activityId }, { $set: { ...(audience && { audience }), ...(learning && { learning }) } });
    const placed = await WeeklyActivity.updateOne(stillThisWeek, { $set: { ...found, activityId, prepare: { status: 'ready' } } });
    if (placed.modifiedCount === 0) await discardPrepared(activityId);
  } catch (err) {
    if (!(err instanceof WeeklyError)) console.error('[weekly] prepare failed', weeklyId, err);
    await WeeklyActivity.updateOne(stillThisWeek, { $set: { prepare: { status: 'failed', error: err instanceof WeeklyError ? err.code : 'ai_failed' } } });
  }
}

const BUILDS_AT_ONCE = 30;
const runBuild = limitedRunner(BUILDS_AT_ONCE);

export function queueBuild(weeklyId: string): void {
  runBuild(() => buildWeekly(weeklyId).catch((err) => console.error('[weekly] queue step failed', weeklyId, err)));
}

function queuePrepare(weeklyId: string): void {
  runBuild(() => prepareWeek(weeklyId).catch((err) => console.error('[weekly] prepare step failed', weeklyId, err)));
}

async function slotRow(organizationId: Types.ObjectId, audience: string, slot: Date) {
  try {
    return await WeeklyActivity.findOneAndUpdate({ organizationId, audience, slot }, { $setOnInsert: { status: 'planned', extra: false } }, { upsert: true, new: true });
  } catch {
    return WeeklyActivity.findOne({ organizationId, audience, slot });
  }
}

export function scheduledAudiences(organization: Pick<IOrganization, 'weeklyPlan' | 'weeklyPlans' | 'sites'>): string[] {
  const unscoped = organization.weeklyPlan?.enabled && (organization.sites?.length ?? 0) === 0 ? [WHOLE_COMPANY] : [];
  return [...unscoped, ...(organization.weeklyPlans ?? []).filter((p) => p.enabled).map((p) => p.audience)];
}

async function wantsWeek(organization: Pick<IOrganization, '_id' | 'sites'>, audience: string, slot: Date): Promise<boolean> {
  if (audience === WHOLE_COMPANY) return true;
  const organizationId = organization._id;
  return Boolean((await KnowledgeDocument.exists({ bankKey: String(organizationId), ...bankFilterFor(audience), status: 'ready' })) || (await WeeklyActivity.exists({ organizationId, audience, slot, status: 'planned' })));
}

export async function runWeeklySweep(now = new Date()): Promise<number> {
  await recoverInterruptedWeeklies(now);
  const organizations = await Organization.find({ $or: [{ 'weeklyPlan.enabled': true }, { 'weeklyPlans.enabled': true }] }, { weeklyPlan: 1, weeklyPlans: 1, sites: 1 }).lean();
  let queued = 0;
  for (const organization of organizations) {
    const due = new Set<string>();
    for (const audience of scheduledAudiences(organization)) {
      const slot = dueSlot(planOf(organization, audience), now);
      if (!slot || !(await wantsWeek(organization, audience, slot))) continue;
      const row = await slotRow(organization._id, audience, slot);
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

export async function movePublication(organization: IOrganization, audience: string, slot: Date, time: { day: unknown; hour: unknown } | null, now = new Date()): Promise<void> {
  const plan = planOf(organization, audience);
  if (!plan.enabled) throw new WeeklyError('plan_off');
  const row = await WeeklyActivity.findOne({ organizationId: organization._id, audience, slot });
  if (row && !['planned', 'skipped'].includes(row.status)) throw new WeeklyError('not_upcoming');
  const upcoming = upcomingSlots(plan, now, SERIES_LOOKAHEAD).some((s) => s.getTime() === slot.getTime());
  const movedAhead = Boolean(row?.publishAt && row.publishAt > now);
  if (!upcoming && !movedAhead) throw new WeeklyError('not_upcoming');
  if (!time) {
    if (row) await WeeklyActivity.updateOne({ _id: row._id }, { $unset: { publishAt: 1 } });
    return;
  }
  const at = publishTimeFor(time.day, time.hour, now);
  if (!at) throw new WeeklyError('invalid_time');
  const moved = await WeeklyActivity.findOneAndUpdate(
    { organizationId: organization._id, audience, slot },
    { $set: { publishAt: at }, $setOnInsert: { status: 'planned', extra: false } },
    { upsert: true, new: true, projection: { _id: 1, status: 1 } },
  ).lean();
  if (at <= now && moved?.status === 'planned') queueBuild(String(moved._id));
}

type BuildAttempt = { requestId?: Types.ObjectId | null; startedAt?: Date | null };
export const buildOrphaned = (attempt: BuildAttempt, failedRequestStarts: Map<string, Date>, stale: Date): boolean => {
  if (!attempt.startedAt) return false;
  const failedRequestStart = attempt.requestId ? failedRequestStarts.get(String(attempt.requestId)) : undefined;
  return attempt.startedAt < stale || Boolean(failedRequestStart && failedRequestStart >= attempt.startedAt);
};

async function failedRequestStartsOf(requestIds: Types.ObjectId[]): Promise<Map<string, Date>> {
  const failed = await GenerationRequest.find({ _id: { $in: requestIds }, status: 'failed' }, { createdAt: 1 }).lean();
  return new Map(failed.map((request) => [String(request._id), request.createdAt]));
}

export async function recoverInterruptedWeeklies(now = new Date()): Promise<number> {
  const stale = new Date(now.getTime() - STALE_BUILD_MS);
  const [publishing, preparing] = await Promise.all([
    WeeklyActivity.find({ status: 'building' }, { requestId: 1, startedAt: 1, slot: 1, publishAt: 1 }).lean(),
    WeeklyActivity.find({ status: 'planned', 'prepare.status': 'building' }, { requestId: 1, prepare: 1 }).lean(),
  ]);
  const failed = await failedRequestStartsOf([...publishing, ...preparing].flatMap((row) => (row.requestId ? [row.requestId] : [])));
  const interrupted = publishing.filter((row) => buildOrphaned(row, failed, stale));
  const orphaned = preparing.filter((row) => buildOrphaned({ requestId: row.requestId, startedAt: row.prepare?.startedAt }, failed, stale));
  if (interrupted.length) await WeeklyActivity.updateMany({ _id: { $in: interrupted.map((row) => row._id) }, status: 'building' }, { $set: { status: 'failed', error: 'interrupted' } });
  if (orphaned.length) await WeeklyActivity.updateMany({ _id: { $in: orphaned.map((row) => row._id) }, status: 'planned', 'prepare.status': 'building' }, { $set: { prepare: { status: 'queued' } } });
  for (const row of interrupted) if (isDue(row.publishAt ?? row.slot, now)) queueBuild(String(row._id));
  const waiting = await WeeklyActivity.find({ status: 'planned', 'prepare.status': 'queued', slot: { $gt: now } }, { _id: 1 }).sort({ slot: 1 }).lean();
  for (const row of waiting) queuePrepare(String(row._id));
  return interrupted.length;
}

export interface PlanInput {
  enabled: boolean;
  dayOfWeek: number;
  hour: number;
  stationCount: number;
  languages: string[];
  notifyWorkers: boolean;
  brief: string;
  weeks: number | null;
  learning?: IWeeklyLearning;
}

export async function savePlan(organization: IOrganization, audience: string, input: PlanInput, ownerEmail: string, now = new Date()): Promise<IWeeklyPlan> {
  const previous = planOf(organization, audience);
  const turnedOn = input.enabled && !previous.enabled;
  const plan: IWeeklyPlan = {
    ...input,
    learning: input.learning ?? previous.learning,
    language: writtenLanguage(input.languages),
    ownerEmail: turnedOn || !previous.ownerEmail ? ownerEmail : previous.ownerEmail,
    ...(turnedOn ? { enabledAt: now } : previous.enabledAt ? { enabledAt: previous.enabledAt } : {}),
  };
  if (audience === WHOLE_COMPANY) await Organization.updateOne({ _id: organization._id }, { $set: { weeklyPlan: plan } });
  else {
    const stored = await Organization.updateOne({ _id: organization._id, 'weeklyPlans.audience': audience }, { $set: { 'weeklyPlans.$': { ...plan, audience } } });
    if (stored.matchedCount === 0) await Organization.updateOne({ _id: organization._id }, { $push: { weeklyPlans: { ...plan, audience } } });
  }
  if (previous.dayOfWeek !== plan.dayOfWeek || previous.hour !== plan.hour) {
    const future = await WeeklyActivity.find({ organizationId: organization._id, audience, extra: false, status: { $in: ['planned', 'skipped'] }, slot: { $gt: now } });
    for (const row of future) {
      const moved = shiftSlot(row.slot, plan);
      if (moved <= now || (await WeeklyActivity.exists({ organizationId: organization._id, audience: row.audience ?? WHOLE_COMPANY, slot: moved, _id: { $ne: row._id } }))) await row.deleteOne();
      else await WeeklyActivity.updateOne({ _id: row._id }, { $set: { slot: moved }, $unset: { publishAt: 1 } });
    }
  }
  return plan;
}

export const SERIES_LOOKAHEAD = 26;

export async function planWeek(organization: IOrganization, audience: string, slot: Date, change: { topic: string; skipped: boolean }, now = new Date()): Promise<void> {
  const plan = planOf(organization, audience);
  const slots = plan.enabled ? upcomingSlots(plan, now, SERIES_LOOKAHEAD) : [];
  if (!slots.some((s) => s.getTime() === slot.getTime())) throw new WeeklyError('not_upcoming');
  const topic = change.topic.trim().slice(0, TOPIC_MAX);
  const editable = { organizationId: organization._id, audience, slot, status: { $in: ['planned', 'skipped'] } };
  const current = await WeeklyActivity.findOne(editable, { activityId: 1, source: 1, topic: 1, status: 1, prepare: 1 }).lean();
  const seriesWeek = current?.source === 'series' && Boolean(current.activityId);
  if (seriesWeek && !topic && !change.skipped) return;
  const unchanged = current?.status === 'planned' && !change.skipped && current.topic === topic && Boolean(current.prepare);
  if (unchanged) return;
  const prepared = current?.prepare ? current.activityId : undefined;
  const prepare = Boolean(topic) && !change.skipped;
  const moving = seriesWeek
    ? await WeeklyActivity.find({ organizationId: organization._id, audience, source: 'series', status: 'planned', activityId: { $exists: true }, slot: { $gte: slot } }, { activityId: 1 }).sort({ slot: 1 }).lean()
    : [];
  if (moving.length > 0) await WeeklyActivity.deleteMany({ _id: { $in: moving.map((row) => row._id) } });
  if (!topic && !change.skipped) {
    await WeeklyActivity.deleteOne(editable);
  } else {
    const row = await WeeklyActivity.findOneAndUpdate(
      editable,
      {
        $set: { status: change.skipped ? 'skipped' : 'planned', topic, extra: false, ...(prepare && { prepare: { status: 'queued' } }) },
        $unset: { activityId: 1, source: 1, requestId: 1, ...(!prepare && { prepare: 1 }) },
      },
      { upsert: true, new: true, projection: { _id: 1 } },
    );
    if (row && prepare) queuePrepare(String(row._id));
  }
  await discardPrepared(prepared);
  const parts = moving.map((row) => row.activityId).filter((id): id is Types.ObjectId => Boolean(id));
  if (parts.length > 0) await placeSeries(organization, audience, parts, slots.filter((s) => s > slot));
}

async function preparedWeek(organization: IOrganization, audience: string, slot: Date) {
  const row = await WeeklyActivity.findOne({ organizationId: organization._id, audience, slot, status: 'planned', prepare: { $exists: true } }, { activityId: 1, prepare: 1 }).lean();
  if (!row) throw new WeeklyError('not_upcoming');
  return row;
}

export async function rebuildWeek(organization: IOrganization, audience: string, slot: Date): Promise<void> {
  const row = await preparedWeek(organization, audience, slot);
  if (row.prepare?.status === 'queued' || row.prepare?.status === 'building') throw new WeeklyError('busy');
  await WeeklyActivity.updateOne({ _id: row._id }, { $set: { prepare: { status: 'queued' } }, $unset: { activityId: 1, requestId: 1 } });
  await discardPrepared(row.activityId);
  queuePrepare(String(row._id));
}

export function freeSlotsFor(slots: Date[], taken: { slot: Date; status: string; topic?: string; activityId?: unknown }[], count: number): Date[] {
  const busy = new Set(taken.filter((row) => row.status !== 'planned' || row.topic || row.activityId).map((row) => new Date(row.slot).getTime()));
  return slots.filter((slot) => !busy.has(slot.getTime())).slice(0, count);
}

export interface ProposedWeek extends PlannedTopic {
  slot: Date;
}

async function upcomingFreeWeeks(organization: Pick<IOrganization, '_id'>, audience: string, plan: IWeeklyPlan, now: Date) {
  const slots = upcomingSlots(plan, now, SERIES_LOOKAHEAD);
  const rows = await WeeklyActivity.find(
    { organizationId: organization._id, audience, $or: [{ status: 'published' }, { slot: { $in: slots } }] },
    { slot: 1, status: 1, topic: 1, topics: 1, activityId: 1 },
  ).lean();
  return { rows, free: freeSlotsFor(slots, rows, slots.length) };
}

export async function proposeTopics(organization: IOrganization, audience: string, now = new Date(), onlyDocument?: Types.ObjectId): Promise<ProposedWeek[]> {
  const plan = planOf(organization, audience);
  if (!plan.enabled) throw new WeeklyError('plan_off');
  const [docs, { rows, free }] = await Promise.all([
    KnowledgeDocument.find({ bankKey: String(organization._id), ...bankFilterFor(audience), status: 'ready', ...(onlyDocument && { _id: onlyDocument }) }, MATERIAL_FIELDS).lean(),
    upcomingFreeWeeks(organization, audience, plan, now),
  ]);
  const covered = rows.flatMap((row) => [...topicsOf(row.topic), ...(row.topics ?? [])]);
  const planned = topicsToPlan(docs.map(toMaterialDoc(audience)), covered, free.length);
  if (planned.length === 0) throw new WeeklyError('no_topics');
  return planned.map((entry, index) => ({ ...entry, slot: free[index] }));
}

export async function saveTopics(organization: IOrganization, audience: string, weeks: { slot: Date; topic: string }[], now = new Date()): Promise<number> {
  const plan = planOf(organization, audience);
  if (!plan.enabled) throw new WeeklyError('plan_off');
  const { free } = await upcomingFreeWeeks(organization, audience, plan, now);
  const open = new Set(free.map((slot) => slot.getTime()));
  let saved = 0;
  for (const week of weeks) {
    const topic = week.topic.trim().slice(0, TOPIC_MAX);
    if (!topic || !open.delete(week.slot.getTime())) continue;
    const row = await WeeklyActivity.findOneAndUpdate(
      { organizationId: organization._id, audience, slot: week.slot },
      { $set: { status: 'planned', topic, extra: false, prepare: { status: 'queued' } }, $unset: { activityId: 1, source: 1, requestId: 1 } },
      { upsert: true, new: true, projection: { _id: 1 } },
    );
    if (row) queuePrepare(String(row._id));
    saved += 1;
  }
  return saved;
}

async function planDocumentTopics(organization: IOrganization, audience: string, documentId: Types.ObjectId): Promise<number> {
  try {
    return await saveTopics(organization, audience, await proposeTopics(organization, audience, new Date(), documentId));
  } catch (err) {
    if (err instanceof WeeklyError) return 0;
    throw err;
  }
}

let topicQueue: Promise<void> = Promise.resolve();

export function planTopicsOfDocument(documentId: string, bankKey: string): Promise<void> {
  const release = holdTopicAssignment(bankKey);
  topicQueue = topicQueue
    .then(async () => {
      const doc = await KnowledgeDocument.findOne({ _id: documentId }, { bankKey: 1, status: 1 }).lean();
      const organization = doc && Types.ObjectId.isValid(doc.bankKey) ? await Organization.findById(doc.bankKey).lean() : null;
      if (!doc || !organization) return;
      await queueTopicAssignment(doc.bankKey);
      if (doc.status !== 'ready') return;
      for (const audience of scheduledAudiences(organization)) await planDocumentTopics(organization, audience, doc._id);
    })
    .catch((err) => console.error('[weekly] planning topics of a new file failed', documentId, err))
    .finally(release);
  return topicQueue;
}

async function placeSeries(organization: IOrganization, audience: string, parts: Types.ObjectId[], slots: Date[]): Promise<Date[]> {
  const taken = await WeeklyActivity.find({ organizationId: organization._id, audience, slot: { $in: slots } }, { slot: 1, status: 1, topic: 1, activityId: 1 }).lean();
  const free = freeSlotsFor(slots, taken, parts.length);
  for (const [index, slot] of free.entries()) {
    await WeeklyActivity.updateOne(
      { organizationId: organization._id, audience, slot },
      { $set: { status: 'planned', source: 'series', activityId: parts[index], topic: '', extra: false } },
      { upsert: true },
    );
  }
  return free;
}

export async function scheduleSeries(organization: IOrganization, audience: string, activityIds: string[], now = new Date()): Promise<Date[]> {
  const plan = planOf(organization, audience);
  if (!plan.enabled) throw new WeeklyError('plan_off');
  const ids = activityIds.filter((id) => Types.ObjectId.isValid(id));
  const activities = await Activity.find({ _id: { $in: ids }, organizationId: organization._id, learningRetestOf: { $exists: false } }, { _id: 1 }).lean();
  const ordered = ids.filter((id) => activities.some((a) => String(a._id) === id));
  if (ordered.length === 0) throw new WeeklyError('not_found');
  const already = await WeeklyActivity.find({ organizationId: organization._id, activityId: { $in: ordered.map((id) => new Types.ObjectId(id)) } }, { activityId: 1 }).lean();
  const pending = ordered.filter((id) => !already.some((row) => String(row.activityId) === id));
  return placeSeries(organization, audience, pending.map((id) => new Types.ObjectId(id)), upcomingSlots(plan, now, SERIES_LOOKAHEAD));
}

export async function buildNow(organization: IOrganization, audience: string, topic: string, now = new Date()): Promise<string> {
  if (await WeeklyActivity.exists({ organizationId: organization._id, status: 'building' })) throw new WeeklyError('busy');
  const row = await WeeklyActivity.create({ organizationId: organization._id, audience, slot: now, extra: true, status: 'planned', ...(topic.trim() && { topic: topic.trim().slice(0, TOPIC_MAX) }) });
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

export async function scheduleFor(organization: IOrganization, audience: string, now = new Date()) {
  const plan = planOf(organization, audience);
  const rows = await WeeklyActivity.find({ organizationId: organization._id, audience }).sort({ slot: -1 }).limit(PAST_WEEKS_SHOWN + SERIES_LOOKAHEAD + 4).lean();
  const bySlot = new Map(rows.map((row) => [row.slot.getTime(), row]));
  const slots = plan.enabled ? upcomingSlots(plan, now, plan.weeks ? SERIES_LOOKAHEAD : undefined) : [];
  const readyRows = rows.filter((row) => row.status === 'planned' && row.activityId && row.slot > now);
  const readyActivities = await Activity.find({ _id: { $in: readyRows.map((row) => row.activityId).filter((id): id is Types.ObjectId => Boolean(id)) } }, { name: 1, code: 1, 'module.items': 1 }).lean();
  const readyById = new Map(readyActivities.map((a) => [String(a._id), a]));
  const plannedAhead = rows.filter((row) => !row.extra && row.slot > now && (row.status === 'skipped' || (row.status === 'planned' && (row.topic || row.activityId))));
  const lastPlanned = Math.max(0, ...plannedAhead.map((row) => row.slot.getTime()));
  const extended = plan.enabled && lastPlanned > 0 ? upcomingSlots(plan, now, SERIES_LOOKAHEAD).filter((slot) => slot.getTime() <= lastPlanned) : [];
  const waiting = (row: (typeof rows)[number]) => row.status === 'planned' && Boolean(row.publishAt && row.publishAt > now);
  const movedAhead = rows.filter((row) => row.slot <= now && waiting(row)).map((row) => row.slot).reverse();
  const stillAhead = (slot: Date) => ['planned', 'skipped'].includes(bySlot.get(slot.getTime())?.status ?? 'planned');
  const upcoming = [...movedAhead, ...(extended.length > slots.length ? extended : slots).filter(stillAhead)].map((slot) => {
    const row = bySlot.get(slot.getTime());
    const ready = row?.status === 'planned' && row.activityId ? readyById.get(String(row.activityId)) : undefined;
    const activity = ready ? { id: String(ready._id), name: ready.name, code: ready.code, stations: ready.module?.items?.length ?? 0 } : null;
    const prep = row?.status === 'planned' && row.prepare
      ? { status: row.prepare.status, error: row.prepare.error ?? null, requestId: row.requestId ? String(row.requestId) : null }
      : null;
    return { slot, publishAt: row?.publishAt ?? null, topic: row?.topic ?? '', skipped: row?.status === 'skipped', ...(activity && { activity }), ...(prep && { prep }) };
  }).sort((a, b) => (a.publishAt ?? a.slot).getTime() - (b.publishAt ?? b.slot).getTime());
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
    Employee.countDocuments({ ...registered(organization._id), ...workersOf(audience) }),
    plan.enabled && upcoming[0] && !upcoming[0].skipped && !('activity' in upcoming[0]) ? previewMaterial(organization, audience, upcoming[0].topic || undefined, now) : Promise.resolve(null),
  ]);
  const activityById = new Map(activities.map((a) => [String(a._id), a]));
  const titleById = new Map(documents.map((d) => [String(d._id), d.title]));
  const doneById = new Map(done.map((d) => [String(d._id), d.workers]));
  return {
    plan: { enabled: plan.enabled, dayOfWeek: plan.dayOfWeek, hour: plan.hour, stationCount: plan.stationCount, language: plan.language, languages: plan.languages, notifyWorkers: plan.notifyWorkers, learning: plan.learning, brief: plan.brief ?? '', weeks: plan.weeks ?? null, endsAt: lastSlot(plan) },
    configured: Boolean(audience === WHOLE_COMPANY ? organization.weeklyPlan : organization.weeklyPlans?.some((p) => p.audience === audience)),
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

export interface WorkerWeeklyMap {
  theme: string | null;
  customTheme: { mainColor: string; roadmapImage?: string; roadmapActiveNodeColor?: string; roadmapPathColor?: string } | null;
  stationIds: string[];
}

export interface WorkerWeeklyItem {
  id: string;
  name: string;
  publishedAt: Date;
  done: boolean;
  stations: number;
  points: number;
  map: WorkerWeeklyMap;
  progress?: { done: number; total: number };
}

type StationResult = { itemIndex: number; completedAt?: Date; score?: number };

export function stationsDone(itemResults: StationResult[] | undefined): number {
  return new Set((itemResults ?? []).filter((result) => result.completedAt).map((result) => result.itemIndex)).size;
}

export function pointsOf(itemResults: StationResult[] | undefined): number {
  const firstScore = new Map<number, number>();
  for (const result of itemResults ?? []) if (!firstScore.has(result.itemIndex)) firstScore.set(result.itemIndex, result.score ?? 0);
  return [...firstScore.values()].reduce((sum, score) => sum + score, 0);
}

export type WorkerMapDesign = Omit<WorkerWeeklyMap, 'stationIds'>;

export async function mapDesignOf(theme: string | undefined): Promise<WorkerMapDesign> {
  const custom = theme && Types.ObjectId.isValid(theme) ? await CustomTheme.findById(theme, { mainColor: 1, roadmapImage: 1, roadmapActiveNodeColor: 1, roadmapPathColor: 1 }).lean() : null;
  return {
    theme: theme || null,
    customTheme: custom ? { mainColor: custom.mainColor, roadmapImage: custom.roadmapImage, roadmapActiveNodeColor: custom.roadmapActiveNodeColor, roadmapPathColor: custom.roadmapPathColor } : null,
  };
}

export async function weeklyForWorker(employee: Pick<IEmployee, '_id' | 'organizationId' | 'siteId' | 'departmentId'>): Promise<WorkerWeeklyItem[]> {
  const rows = await WeeklyActivity.find({ organizationId: employee.organizationId, audience: { $in: audiencesOf(employee) }, status: 'published' },{ activityId: 1, publishedAt: 1, slot: 1 }).sort({ publishedAt: -1 }).limit(WORKER_WEEKS_SHOWN).lean();
  const ids = rows.map((row) => row.activityId).filter((id): id is Types.ObjectId => Boolean(id));
  const [activities, reports] = await Promise.all([
    Activity.find({ _id: { $in: ids }, status: 'live' }, { name: 1, 'module.theme': 1, 'module.items.ref': 1 }).lean(),
    Report.find({ activityId: { $in: ids }, employeeId: employee._id }, { activityId: 1, completionStatus: 1, 'data.itemResults.itemIndex': 1, 'data.itemResults.completedAt': 1, 'data.itemResults.score': 1 }).sort({ joinedAt: -1 }).lean(),
  ]);
  const themeIds = activities.map((a) => a.module?.theme).filter((id): id is string => typeof id === 'string' && Types.ObjectId.isValid(id));
  const themes = await CustomTheme.find({ _id: { $in: themeIds } }, { mainColor: 1, roadmapImage: 1, roadmapActiveNodeColor: 1, roadmapPathColor: 1 }).lean();
  const themeById = new Map(themes.map((theme) => [String(theme._id), theme]));
  const activityById = new Map(activities.map((a) => [String(a._id), a]));
  const reportOf = new Map<string, (typeof reports)[number]>();
  for (const report of reports) {
    const key = String(report.activityId);
    if (!reportOf.has(key) || report.completionStatus === 'completed') reportOf.set(key, report);
  }
  return rows.flatMap((row) => {
    const activity = row.activityId ? activityById.get(String(row.activityId)) : undefined;
    if (!activity) return [];
    const items = activity.module?.items ?? [];
    const theme = activity.module?.theme ?? null;
    const custom = theme ? themeById.get(theme) : undefined;
    const report = reportOf.get(String(activity._id));
    const done = report?.completionStatus === 'completed';
    const total = items.length;
    const doneStations = Math.min(stationsDone(report?.data?.itemResults), total);
    return [{
      id: String(row._id),
      name: activity.name,
      publishedAt: new Date(row.publishedAt ?? row.slot),
      done,
      stations: total,
      points: pointsOf(report?.data?.itemResults),
      map: {
        theme,
        customTheme: custom ? { mainColor: custom.mainColor, roadmapImage: custom.roadmapImage, roadmapActiveNodeColor: custom.roadmapActiveNodeColor, roadmapPathColor: custom.roadmapPathColor } : null,
        stationIds: items.map((item, index) => `${item.ref}-${index}`),
      },
      ...(!done && doneStations > 0 && total > 0 && { progress: { done: doneStations, total } }),
    }];
  });
}

export async function nextWeeklyFor(employee: Pick<IEmployee, 'organizationId' | 'siteId' | 'departmentId'>, now = new Date()): Promise<{ at: Date; notify: boolean } | null> {
  const { organizationId } = employee;
  const organization = await Organization.findById(organizationId, { weeklyPlan: 1, weeklyPlans: 1 }).lean();
  if (!organization) return null;
  const plan = planOf(organization, audienceOf(employee));
  if (!plan.enabled) return null;
  const slots = upcomingSlots(plan, now);
  const rows = await WeeklyActivity.find(
    { organizationId, audience: { $in: audiencesOf(employee) }, $or: [{ slot: { $in: slots } }, { status: 'planned', publishAt: { $gt: now } }] },
    { slot: 1, status: 1, publishAt: 1 },
  ).lean();
  const at = nextPublication(slots, rows, now);
  return at ? { at, notify: plan.notifyWorkers } : null;
}

export async function weeklySessionFor(employee: Pick<IEmployee, '_id' | 'organizationId' | 'name' | 'email' | 'phone' | 'language'>, weeklyId: string, lang?: string) {
  if (!Types.ObjectId.isValid(weeklyId)) throw new WeeklyError('not_found');
  const row = await WeeklyActivity.findOne({ _id: weeklyId, organizationId: employee.organizationId, status: 'published' }, { activityId: 1 }).lean();
  const activity = row?.activityId ? await Activity.findOne({ _id: row.activityId, status: 'live' }) : null;
  if (!activity) throw new WeeklyError('not_found');
  if (await Report.exists({ activityId: activity._id, employeeId: employee._id, completionStatus: 'completed' })) throw new WeeklyError('already_done');
  return createParticipantSession(activity, {
    activityCode: activity.code,
    displayName: employee.name,
    ...(employee.email && { email: employee.email }),
    ...(employee.phone && { phoneNumber: employee.phone }),
    employeeId: employee._id,
    lang: lang ?? employee.language,
  });
}
