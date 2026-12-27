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
  type IWeeklyDeadline,
  type IWeeklyLearning,
  type IWeeklyPlan,
} from '../../models';
import { createParticipantSession } from '../../utils/participantAuth';
import { runRequest, saveRequest, withoutBlockingStations } from '../aiAgent/agentRunner';
import { pretranslateActivity } from '../activityPretranslate';
import { namesByLanguage } from '../localNames';
import { wipePlays } from '../activityReset';
import { audienceName, audiencesOf, parentAudience, siteAudience, workersOf, WHOLE_COMPANY } from '../audience';
import { holdTopicAssignment, queueTopicAssignment } from '../topicAssignment';
import { keepLeased, leaseEnd, leaseExpired, whileLeased, type LeasedRow } from '../leases';
import { limitedRunner } from '../../utils/limitedRunner';
import { appBaseUrl, sendEmail } from '../email';
import { sendNewTestNotice, smsWeekOf } from './weeklySms';
import { notifyChannelOf, type WorkerNotifyChannel } from './notifyChannel';
import { collectAnswers, scoreOf } from '../learning/gaps';
import { sanitizeLearningSettings } from '../learning/settings';
import type { LearningSettings } from '../learning/types';
import { chooseMaterial, topicsOf, topicsToPlan, unitMaterialDoc, weekTopic, withBrief, type Material, type PastWeek, type PlannedTopic, type WeakTopic } from './material';
import { failureAlertGroups, newWeeklyMessage, weeklyFailedMessage } from './messages';
import { emailLanguageOf } from '../../utils/organizationLanguage';
import { BUILD_ATTEMPTS, dueSlot, isDue, lastSlot, LATE_LIMIT_MS, nextPublication, publishDays, publishTimeFor, reslotWeeks, retryAtFor, upcomingSlots } from './slots';
import { isQuietTime, nextSendTime } from '../learning/schedule';
import { companyDeadline, deadlineFor, ownDeadline, publishedDeadline, weekDeadlineView, weeklyClosesAt, weeklyOpenFor } from './deadline';
import { completeLesson, matchWeekLesson, openWithLesson, ownLesson, savedLesson, weeksToMatch } from './weeklyLesson';
import type { LessonStyle } from '../characterLesson/types';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEAK_TOPIC_DAYS = 60;
const MIN_STATIONS = 2;
const PAST_WEEKS_SHOWN = 20;
const WORKER_WEEKS_SHOWN = 7;
export const MAX_WEEKS = 26;
export const DEFAULT_WEEKS = 12;

export const DEFAULT_PLAN: IWeeklyPlan = { enabled: false, daysOfWeek: [0], hour: 8, stationCount: 3, language: 'he', notifyWorkers: true, weeks: DEFAULT_WEEKS, openingLesson: null, learning: { enabled: true, passMark: 60, daysUntilRetest: 2 } };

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

export function planLanguagesFor(organization: Pick<IOrganization, 'weeklyPlan' | 'weeklyPlans' | 'learning'>, employee: Pick<IEmployee, 'siteId' | 'departmentId'>): string[] {
  const plans = audiencesOf(employee).map((audience) => planOf(organization, audience)).filter((plan) => plan.enabled);
  return [...new Set(plans.flatMap((plan) => plan.languages ?? []))];
}

export function planOf(organization: Pick<IOrganization, 'weeklyPlan' | 'weeklyPlans' | 'learning'>, audience: string): IWeeklyPlan {
  const stored = audience === WHOLE_COMPANY ? organization.weeklyPlan : organization.weeklyPlans?.find((p) => p.audience === audience);
  const plan = { ...DEFAULT_PLAN, ...(stored ?? {}), learning: stored?.learning ? { ...DEFAULT_PLAN.learning, ...stored.learning } : companyLearning(organization) };
  const languages = plan.languages?.length ? plan.languages : [plan.language];
  const daysOfWeek = stored ? publishDays(stored.daysOfWeek, stored.dayOfWeek) : DEFAULT_PLAN.daysOfWeek;
  const weeks = stored ? stored.weeks ?? MAX_WEEKS : DEFAULT_WEEKS;
  return { ...plan, daysOfWeek, weeks, languages, language: writtenLanguage(languages) };
}

async function offerLanguages(activityId: Types.ObjectId, plan: IWeeklyPlan): Promise<void> {
  const offered = (plan.languages ?? []).filter((code) => code !== 'he');
  if (offered.length === 0) return;
  const opensIn = plan.language === 'he' && !plan.languages?.includes('he') ? offered[0] : null;
  await Activity.updateOne({ _id: activityId }, { $addToSet: { languages: { $each: offered } }, ...(opensIn && { $set: { defaultLanguage: opensIn } }) });
  pretranslateActivity(String(activityId), offered.filter((code) => code !== plan.language)).catch((err) => console.error('[weekly] translation failed', String(activityId), err));
}

export function weeklyLearning(plan: IWeeklyPlan, contactEmail?: string): LearningSettings | null {
  return plan.learning.enabled ? sanitizeLearningSettings({ ...plan.learning, enabled: true, contactEmail }) : null;
}

type Structure = Pick<IOrganization, 'sites'>;
type BankDoc = { _id: unknown; title: string; topics?: string[]; departmentTopics?: { departmentId: Types.ObjectId; topic: string }[]; createdAt: Date };
const MATERIAL_FIELDS = { title: 1, topics: 1, departmentTopics: 1, createdAt: 1 };

export function unitDepartments(organization: Structure, audience: string): string[] | null {
  const [kind, id] = audience.split(':');
  if (kind === 'dept') return [id];
  if (kind !== 'site') return null;
  const ids = (organization.sites ?? []).find((site) => String(site._id) === id)?.departments.map((department) => String(department._id)) ?? [];
  return ids.length > 0 ? ids : null;
}

function bankScope(organization: Structure, audience: string): Record<string, unknown> {
  const ids = unitDepartments(organization, audience);
  return ids ? { 'departmentTopics.departmentId': { $in: ids.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id)) } } : {};
}

function materialDocs(organization: Structure, audience: string, docs: BankDoc[]) {
  const unit = unitDepartments(organization, audience);
  const departments = (organization.sites ?? []).reduce((sum, site) => sum + site.departments.length, 0);
  return docs.map((doc) => unitMaterialDoc(doc, unit, departments));
}

const registered = (organizationId: Types.ObjectId) => ({ organizationId, username: { $type: 'string' as const }, disabledAt: null });
const ACTIVE_PERSON = { disabledAt: null, $or: [{ username: { $type: 'string' as const } }, { importedAt: { $exists: true } }] };

async function hasActiveWorkers(organizationId: Types.ObjectId, audience: string): Promise<boolean> {
  return Boolean(await Employee.exists({ organizationId, ...ACTIVE_PERSON, ...workersOf(audience) }));
}

async function audienceWorkerIds(organizationId: Types.ObjectId, audience: string): Promise<Types.ObjectId[] | null> {
  if (audience === WHOLE_COMPANY) return null;
  const workers = await Employee.find({ organizationId, ...workersOf(audience) }, { _id: 1 }).lean();
  return workers.map((worker) => worker._id);
}

async function materialInput(organization: Pick<IOrganization, '_id' | 'sites'>, audience: string, now: Date) {
  const bankKey = String(organization._id);
  const workerIds = await audienceWorkerIds(organization._id, audience);
  const [docs, weak, past, lastPublished] = await Promise.all([
    KnowledgeDocument.find({ bankKey, ...bankScope(organization, audience), status: 'ready' }, MATERIAL_FIELDS).lean(),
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
    docs: materialDocs(organization, audience, docs),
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

async function notifyWorkers(organization: IOrganization, activityName: string, audience: string, now: Date): Promise<number> {
  const workers = await Employee.find({ ...registered(organization._id), ...workersOf(audience) }, { username: 1, email: 1, phone: 1, name: 1, language: 1 }).lean();
  const namesFor = namesByLanguage([organization.name, activityName]);
  let sent = 0;
  for (const worker of workers) {
    const nameOf = await namesFor(worker.language);
    const message = newWeeklyMessage({ language: worker.language, workerName: worker.name, organization: nameOf(organization.name), activityName: nameOf(activityName), url: `${appBaseUrl()}/my` });
    const outcome = await sendNewTestNotice(worker, message, now);
    if (outcome.status === 'sent') sent += 1;
    else if (outcome.status === 'failed') console.error('[weekly] notice failed', String(worker._id), outcome.error);
  }
  return sent;
}

async function announce(weekly: { _id: Types.ObjectId; audience?: string | null }, organization: IOrganization, activityName: string, now = new Date()): Promise<void> {
  if (isQuietTime(now)) {
    await WeeklyActivity.updateOne({ _id: weekly._id }, { $set: { notifyAt: nextSendTime(now) } });
    return;
  }
  const notified = await notifyWorkers(organization, activityName, weekly.audience ?? WHOLE_COMPANY, now);
  await WeeklyActivity.updateOne({ _id: weekly._id }, { $set: { notified } });
}

async function sendHeldNotices(now: Date): Promise<number> {
  let sent = 0;
  for (;;) {
    const row = await WeeklyActivity.findOneAndUpdate({ status: 'published', notifyAt: { $lte: now } }, { $unset: { notifyAt: 1 } }, { projection: { organizationId: 1, audience: 1, activityId: 1 } }).lean();
    if (!row) return sent;
    const [organization, activity] = await Promise.all([Organization.findById(row.organizationId).lean(), Activity.findOne({ _id: row.activityId, status: 'live' }, { name: 1 }).lean()]);
    if (!organization || !activity || !planOf(organization, row.audience ?? WHOLE_COMPANY).notifyWorkers) continue;
    const notified = await notifyWorkers(organization, activity.name, row.audience ?? WHOLE_COMPANY, now);
    await WeeklyActivity.updateOne({ _id: row._id }, { $set: { notified } });
    sent += 1;
  }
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

async function finishBuild(requestId: Types.ObjectId, stationCount: number): Promise<Types.ObjectId> {
  await runRequest(String(requestId));
  const finished = await GenerationRequest.findById(requestId).lean();
  if (!finished || !['ready', 'stopped'].includes(finished.status)) throw new WeeklyError(finished?.error || 'ai_failed');
  const drafts = withoutBlockingStations(finished.drafts, new Set(finished.evidence.map((e) => e.id))).filter((d) => d.stations.length >= Math.min(MIN_STATIONS, stationCount));
  if (drafts.length === 0) throw new WeeklyError('no_valid_stations');
  const [activityId] = await saveRequest(String(requestId), drafts.slice(0, 1));
  return activityId;
}

async function discardPrepared(activityId: Types.ObjectId | undefined): Promise<void> {
  if (!activityId) return;
  await Activity.deleteOne({ _id: activityId, status: 'preview' });
  await Report.deleteMany({ activityId });
}

export function scheduleUrl(organization: Structure & { _id: Types.ObjectId }, audience: string): string {
  const base = `${appBaseUrl()}/admin/dashboard?tab=companies&company=${organization._id}&section=schedule`;
  const [kind, id] = audience.split(':');
  if (kind === 'site') return `${base}&group=${id}`;
  const site = kind === 'dept' ? parentAudience(organization, audience)?.split(':')[1] : undefined;
  return site ? `${base}&group=${site}&dept=${id}` : base;
}

async function alertFailure(weeklyId: string): Promise<void> {
  try {
    const row = await WeeklyActivity.findOneAndUpdate({ _id: weeklyId, status: 'failed', alertedAt: { $exists: false } }, { $set: { alertedAt: new Date() } }, { new: true }).lean();
    if (!row) return;
    const organization = await Organization.findById(row.organizationId, { name: 1, sites: 1, weeklyPlan: 1, weeklyPlans: 1, learning: 1, emailLanguage: 1 }).lean();
    if (!organization) return;
    const audience = row.audience ?? WHOLE_COMPANY;
    for (const group of failureAlertGroups(planOf(organization, audience).ownerEmail, ADMIN_EMAIL, emailLanguageOf(organization))) {
      const message = weeklyFailedMessage({
        organization: organization.name,
        unit: audienceName(organization, audience),
        when: row.publishAt ?? row.slot,
        reason: row.error ?? '',
        attempts: Math.max(1, row.attempts ?? 0),
        url: scheduleUrl(organization, audience),
        language: group.language,
      });
      const result = await sendEmail({ to: group.to, subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
      if (!result.success) console.error('[weekly] failure alert not sent', weeklyId, result.error);
    }
  } catch (err) {
    console.error('[weekly] failure alert failed', weeklyId, err);
  }
}

type FailedBuild = Pick<IWeeklyActivity, '_id' | 'slot' | 'extra'> & { publishAt?: Date | null; attempts?: number | null };

async function failBuild(row: FailedBuild, code: string, now: Date, immediate = false): Promise<void> {
  const retryAt = row.extra && !immediate ? null : retryAtFor(row.attempts ?? 0, row.publishAt ?? row.slot, now, immediate);
  const failed = await WeeklyActivity.updateOne(
    { _id: row._id, status: 'building' },
    retryAt ? { $set: { status: 'failed', error: code, retryAt } } : { $set: { status: 'failed', error: code }, $unset: { retryAt: 1 } },
  );
  if (failed.modifiedCount === 0) return;
  if (retryAt) {
    const id = String(row._id);
    setTimeout(() => queueBuild(id), Math.max(0, retryAt.getTime() - now.getTime())).unref();
  } else if (!row.extra) await alertFailure(String(row._id));
}

export async function buildWeekly(weeklyId: string, now = new Date()): Promise<void> {
  const weekly = await WeeklyActivity.findOneAndUpdate(
    { _id: weeklyId, $or: [{ status: 'planned' }, { status: 'failed', retryAt: { $lte: now } }] },
    { $set: { status: 'building', startedAt: now, leaseUntil: leaseEnd(now) }, $inc: { attempts: 1 }, $unset: { error: 1, retryAt: 1 } },
    { new: true },
  );
  if (!weekly) return;
  const stopLease = keepLeased((until) => WeeklyActivity.updateOne({ _id: weekly._id, status: 'building' }, { $set: { leaseUntil: until } }));
  try {
    const organization = await Organization.findById(weekly.organizationId).lean();
    if (!organization) throw new WeeklyError('not_found');
    const plan = planOf(organization, weekly.audience ?? WHOLE_COMPANY);
    const learning = weeklyLearning(plan);
    if (weekly.activityId) {
      await wipePlays(weekly.activityId);
      await completeLesson(weekly, plan.openingLesson);
      const ready = await Activity.findOneAndUpdate({ _id: weekly.activityId, organizationId: organization._id }, { $set: { status: 'live', ...(weekly.audience && { audience: weekly.audience }) } }, { new: true, projection: { name: 1, learning: 1 } }).lean();
      if (!ready) throw new WeeklyError('not_found');
      if (learning && !ready.learning?.enabled) await Activity.updateOne({ _id: ready._id }, { $set: { learning } });
      weekly.status = 'published';
      weekly.publishedAt = new Date();
      weekly.set(publishedDeadline(deadlineFor(organization, weekly.audience ?? WHOLE_COMPANY), weekly.publishedAt, plan.notifyWorkers));
      await weekly.save();
      if (plan.notifyWorkers) await announce(weekly, organization, ready.name);
      return;
    }
    const { found } = await startBuild(organization, plan, weekly.audience ?? WHOLE_COMPANY, weekly.topic, now);
    weekly.set(found);
    await weekly.save();

    const activityId = await finishBuild(found.requestId, plan.stationCount);
    await openWithLesson({ activityId, requestId: found.requestId }, plan.openingLesson);
    await offerLanguages(activityId, plan);
    const activity = await Activity.findByIdAndUpdate(activityId, { $set: { status: 'live', ...(learning && { learning }), ...(weekly.audience && { audience: weekly.audience }) } }, { new: true, projection: { name: 1 } }).lean();

    weekly.status = 'published';
    weekly.activityId = activityId;
    weekly.publishedAt = new Date();
    weekly.set(publishedDeadline(deadlineFor(organization, weekly.audience ?? WHOLE_COMPANY), weekly.publishedAt, plan.notifyWorkers));
    await weekly.save();
    if (plan.notifyWorkers && activity) await announce(weekly, organization, activity.name);
  } catch (err) {
    if (!(err instanceof WeeklyError)) console.error('[weekly] build failed', weeklyId, err);
    await failBuild(weekly, err instanceof WeeklyError ? err.code : 'ai_failed', new Date());
  } finally {
    stopLease();
  }
}

export async function prepareWeek(weeklyId: string, now = new Date()): Promise<void> {
  const weekly = await WeeklyActivity.findOneAndUpdate(
    { _id: weeklyId, status: 'planned', 'prepare.status': 'queued' },
    { $set: { prepare: { status: 'building', startedAt: now, leaseUntil: leaseEnd(now) } } },
    { new: true },
  );
  if (!weekly) return;
  const stillThisWeek = { _id: weekly._id, status: 'planned', topic: weekly.topic, 'prepare.status': 'building', 'prepare.startedAt': now };
  const stopLease = keepLeased((until) => WeeklyActivity.updateOne(stillThisWeek, { $set: { 'prepare.leaseUntil': until } }));
  try {
    const organization = await Organization.findById(weekly.organizationId).lean();
    if (!organization) throw new WeeklyError('not_found');
    const audience = weekly.audience ?? WHOLE_COMPANY;
    const plan = planOf(organization, audience);
    const { found } = await startBuild(organization, plan, audience, weekly.topic, now);
    await WeeklyActivity.updateOne(stillThisWeek, { $set: { requestId: found.requestId } });
    const activityId = await finishBuild(found.requestId, plan.stationCount);
    await openWithLesson({ activityId, requestId: found.requestId }, plan.openingLesson);
    await offerLanguages(activityId, plan);
    const learning = weeklyLearning(plan);
    if (audience || learning) await Activity.updateOne({ _id: activityId }, { $set: { ...(audience && { audience }), ...(learning && { learning }) } });
    const placed = await WeeklyActivity.updateOne(stillThisWeek, { $set: { ...found, activityId, prepare: { status: 'ready' } } });
    if (placed.modifiedCount === 0) await discardPrepared(activityId);
    else if ((await savedLesson(organization._id, audience)) !== (plan.openingLesson ?? null)) queueLessonMatch(weeklyId);
  } catch (err) {
    if (!(err instanceof WeeklyError)) console.error('[weekly] prepare failed', weeklyId, err);
    await WeeklyActivity.updateOne(stillThisWeek, { $set: { prepare: { status: 'failed', error: err instanceof WeeklyError ? err.code : 'ai_failed' } } });
  } finally {
    stopLease();
  }
}

const BUILDS_AT_ONCE = 30;
const runBuild = limitedRunner(BUILDS_AT_ONCE);

export function queueBuild(weeklyId: string): void {
  runBuild(() => buildWeekly(weeklyId).catch((err) => console.error('[weekly] queue step failed', weeklyId, err)));
}

function queueLessonMatch(weeklyId: string): void {
  runBuild(() => matchWeekLesson(weeklyId).catch((err) => console.error('[weekly] matching the opening lesson failed', weeklyId, err)));
}

const preparesQueued = new Set<string>();

function queuePrepare(weeklyId: string): void {
  preparesQueued.add(weeklyId);
  runBuild(() =>
    prepareWeek(weeklyId)
      .catch((err) => console.error('[weekly] prepare step failed', weeklyId, err))
      .finally(() => preparesQueued.delete(weeklyId)),
  );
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

export type ScheduleState = 'none' | 'active' | 'paused' | 'ended';

export function scheduleState(organization: Pick<IOrganization, 'weeklyPlan' | 'weeklyPlans' | 'learning'>, audience: string, now = new Date()): ScheduleState {
  const stored = audience === WHOLE_COMPANY ? organization.weeklyPlan : organization.weeklyPlans?.find((p) => p.audience === audience);
  if (!stored) return 'none';
  if (!stored.enabled) return 'paused';
  const end = lastSlot(planOf(organization, audience));
  return end && end <= now ? 'ended' : 'active';
}

async function hasMaterial(organization: Pick<IOrganization, '_id' | 'sites'>, audience: string, slot: Date): Promise<boolean> {
  if (audience === WHOLE_COMPANY) return true;
  const organizationId = organization._id;
  return Boolean((await KnowledgeDocument.exists({ bankKey: String(organizationId), ...bankScope(organization, audience), status: 'ready' })) || (await WeeklyActivity.exists({ organizationId, audience, slot, status: 'planned' })));
}

type DueRow = { _id: Types.ObjectId; audience?: string; activityId?: Types.ObjectId | null };

export async function runWeeklySweep(now = new Date()): Promise<number> {
  await recoverInterruptedWeeklies(now);
  await sendHeldNotices(now).catch((err) => console.error('[weekly] sending held notices failed', err));
  const organizations = await Organization.find({ $or: [{ 'weeklyPlan.enabled': true }, { 'weeklyPlans.enabled': true }] }, { weeklyPlan: 1, weeklyPlans: 1, sites: 1 }).lean();
  let queued = 0;
  for (const organization of organizations) {
    const enabled = scheduledAudiences(organization);
    const staffed = new Map<string, Promise<boolean>>();
    const hasWorkers = (audience: string) => staffed.get(audience) ?? staffed.set(audience, hasActiveWorkers(organization._id, audience)).get(audience)!;
    const due = new Set<string>();
    const take = async (row: DueRow) => {
      if (row.activityId || (await hasWorkers(row.audience ?? WHOLE_COMPANY))) due.add(String(row._id));
      else await WeeklyActivity.updateOne({ _id: row._id, status: 'planned' }, { $set: { status: 'skipped', error: 'no_workers' } });
    };
    for (const audience of enabled) {
      const slot = dueSlot(planOf(organization, audience), now);
      if (!slot || !(await hasMaterial(organization, audience, slot))) continue;
      const existing = await WeeklyActivity.findOne({ organizationId: organization._id, audience, slot }, { status: 1, activityId: 1, publishAt: 1 }).lean();
      if (!existing && !(await hasWorkers(audience))) continue;
      const row = existing ?? (await slotRow(organization._id, audience, slot));
      if (row?.status === 'planned' && (!row.publishAt || isDue(row.publishAt, now))) await take({ _id: row._id, audience, activityId: row.activityId });
    }
    const moved = await WeeklyActivity.find(
      { organizationId: organization._id, audience: { $in: enabled }, status: 'planned', publishAt: { $lte: now, $gt: new Date(now.getTime() - LATE_LIMIT_MS) } },
      { audience: 1, activityId: 1 },
    ).lean();
    for (const row of moved) await take(row);
    const retrying = await WeeklyActivity.find(
      { organizationId: organization._id, status: 'failed', extra: false, retryAt: { $lte: now } },
      { audience: 1, slot: 1, publishAt: 1, attempts: 1 },
    ).lean();
    for (const row of retrying) {
      if (!enabled.includes(row.audience ?? WHOLE_COMPANY)) await WeeklyActivity.updateOne({ _id: row._id, status: 'failed' }, { $unset: { retryAt: 1 } });
      else if ((row.attempts ?? 0) < BUILD_ATTEMPTS && isDue(row.publishAt ?? row.slot, now)) due.add(String(row._id));
      else {
        await WeeklyActivity.updateOne({ _id: row._id, status: 'failed' }, { $unset: { retryAt: 1 } });
        await alertFailure(String(row._id));
      }
    }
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

export const preparationLease = (row: { prepare?: { leaseUntil?: Date | null } | null; updatedAt?: Date | null }): LeasedRow => ({ leaseUntil: row.prepare?.leaseUntil, updatedAt: row.updatedAt });

export async function recoverInterruptedWeeklies(now = new Date()): Promise<number> {
  const [publishing, preparing] = await Promise.all([
    WeeklyActivity.find({ status: 'building' }, { slot: 1, publishAt: 1, extra: 1, attempts: 1, leaseUntil: 1, updatedAt: 1 }).lean(),
    WeeklyActivity.find({ status: 'planned', 'prepare.status': 'building' }, { prepare: 1, updatedAt: 1 }).lean(),
  ]);
  let interrupted = 0;
  for (const row of publishing.filter((week) => leaseExpired(week, now))) {
    const taken = await WeeklyActivity.updateOne({ _id: row._id, status: 'building', leaseUntil: row.leaseUntil ?? null }, { $set: { leaseUntil: leaseEnd(now) } });
    if (taken.modifiedCount === 0) continue;
    await failBuild(row, 'interrupted', now, true);
    interrupted += 1;
  }
  for (const row of preparing.filter((week) => leaseExpired(preparationLease(week), now))) {
    const requeued = await WeeklyActivity.updateOne({ _id: row._id, status: 'planned', 'prepare.status': 'building', 'prepare.leaseUntil': row.prepare?.leaseUntil ?? null }, { $set: { prepare: { status: 'queued' } } });
    if (requeued.modifiedCount > 0) queuePrepare(String(row._id));
  }
  const waiting = await WeeklyActivity.find({ status: 'planned', 'prepare.status': 'queued', slot: { $gt: now } }, { _id: 1 }).sort({ slot: 1 }).lean();
  for (const row of waiting) if (!preparesQueued.has(String(row._id))) queuePrepare(String(row._id));
  return interrupted;
}

export interface PlanInput {
  enabled: boolean;
  daysOfWeek: number[];
  hour: number;
  stationCount: number;
  languages: string[];
  notifyWorkers: boolean;
  brief: string;
  weeks: number;
  learning?: IWeeklyLearning;
  deadline?: IWeeklyDeadline | null;
  openingLesson?: LessonStyle | null;
}

export async function savePlan(organization: IOrganization, audience: string, input: PlanInput, ownerEmail: string, now = new Date()): Promise<IWeeklyPlan> {
  const previous = planOf(organization, audience);
  const turnedOn = input.enabled && !previous.enabled;
  const plan: IWeeklyPlan = {
    ...input,
    learning: input.learning ?? previous.learning,
    deadline: input.deadline === undefined ? ownDeadline(organization, audience) : input.deadline,
    openingLesson: input.openingLesson === undefined ? ownLesson(organization, audience) : input.openingLesson,
    language: writtenLanguage(input.languages),
    ownerEmail: turnedOn || !previous.ownerEmail ? ownerEmail : previous.ownerEmail,
    ...(turnedOn ? { enabledAt: now } : previous.enabledAt ? { enabledAt: previous.enabledAt } : {}),
  };
  if (audience === WHOLE_COMPANY) await Organization.updateOne({ _id: organization._id }, { $set: { weeklyPlan: plan } });
  else {
    const stored = await Organization.updateOne({ _id: organization._id, 'weeklyPlans.audience': audience }, { $set: { 'weeklyPlans.$': { ...plan, audience } } });
    if (stored.matchedCount === 0) await Organization.updateOne({ _id: organization._id }, { $push: { weeklyPlans: { ...plan, audience } } });
  }
  if (previous.daysOfWeek.join() !== plan.daysOfWeek.join() || previous.hour !== plan.hour) await reslotPlan(organization._id, audience, plan, now);
  if (ownLesson(organization, audience) !== plan.openingLesson) for (const weeklyId of await weeksToMatch(organization._id, audience)) queueLessonMatch(weeklyId);
  return plan;
}

async function reslotPlan(organizationId: Types.ObjectId, audience: string, plan: IWeeklyPlan, now: Date): Promise<void> {
  const rows = await WeeklyActivity.find({ organizationId, audience, extra: false, status: { $in: ['planned', 'skipped'] }, slot: { $gt: now } }, { slot: 1, activityId: 1, prepare: 1 }).lean();
  if (rows.length === 0) return;
  const others = await WeeklyActivity.find({ organizationId, audience, slot: { $gt: now }, _id: { $nin: rows.map((row) => row._id) } }, { slot: 1 }).lean();
  const placed = reslotWeeks(rows.map((row) => ({ id: String(row._id), slot: row.slot })), plan, now, others.map((row) => row.slot));
  for (const row of rows) {
    const slot = placed.get(String(row._id));
    try {
      if (slot) await WeeklyActivity.updateOne({ _id: row._id }, { $set: { slot }, $unset: { publishAt: 1 } });
      else {
        await WeeklyActivity.deleteOne({ _id: row._id });
        if (row.prepare) await discardPrepared(row.activityId);
      }
    } catch (err) {
      console.error('[weekly] moving a week to the new day failed', String(row._id), err);
    }
  }
}

export const SERIES_LOOKAHEAD = 26;

export async function planWeek(organization: IOrganization, audience: string, slot: Date, change: { topic: string; skipped: boolean }, now = new Date()): Promise<void> {
  const plan = planOf(organization, audience);
  const slots = plan.enabled ? upcomingSlots(plan, now, SERIES_LOOKAHEAD) : [];
  if (!slots.some((s) => s.getTime() === slot.getTime())) throw new WeeklyError('not_upcoming');
  const topic = weekTopic(change.topic);
  const editable ={ organizationId: organization._id, audience, slot, status: { $in: ['planned', 'skipped'] } };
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

export async function rebuildWeeksUsing(documentId: string, bankKey: string, now = new Date()): Promise<number> {
  try {
    if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(bankKey)) return 0;
    const docId = new Types.ObjectId(documentId);
    const rows = await WeeklyActivity.find(
      { organizationId: new Types.ObjectId(bankKey), status: 'planned', 'prepare.status': { $in: ['building', 'ready', 'failed'] }, $or: [{ slot: { $gt: now } }, { publishAt: { $gt: now } }] },
      { requestId: 1, documentIds: 1, activityId: 1 },
    ).lean();
    const requestIds = rows.flatMap((row) => (row.requestId ? [row.requestId] : []));
    const usedBy = new Set((await GenerationRequest.find({ _id: { $in: requestIds }, 'evidence.documentId': documentId }, { _id: 1 }).lean()).map((request) => String(request._id)));
    const stale = rows.filter((row) => (row.documentIds ?? []).some((id) => id.equals(docId)) || (row.requestId && usedBy.has(String(row.requestId))));
    for (const row of stale) {
      const reset = await WeeklyActivity.updateOne({ _id: row._id, status: 'planned' }, { $set: { prepare: { status: 'queued' } }, $unset: { activityId: 1, requestId: 1, source: 1, documentIds: 1, topics: 1 } });
      if (reset.modifiedCount === 0) continue;
      await discardPrepared(row.activityId);
      queuePrepare(String(row._id));
    }
    return stale.length;
  } catch (err) {
    console.error('[weekly] rebuilding the weeks of a deleted file failed', documentId, err);
    return 0;
  }
}

export async function moveCompanyPlanToSite(organizationId: Types.ObjectId, siteId: Types.ObjectId): Promise<void> {
  const organization = await Organization.findById(organizationId, { weeklyPlan: 1, weeklyPlans: 1 }).lean();
  const audience = siteAudience(siteId);
  if (!organization?.weeklyPlan || organization.weeklyPlans?.some((plan) => plan.audience === audience)) return;
  await Organization.updateOne({ _id: organizationId }, { $push: { weeklyPlans: { ...organization.weeklyPlan, audience } }, $unset: { weeklyPlan: 1 } });
  const rows = await WeeklyActivity.find({ organizationId, audience: WHOLE_COMPANY }, { activityId: 1 }).lean();
  await WeeklyActivity.updateMany({ organizationId, audience: WHOLE_COMPANY }, { $set: { audience } });
  const activityIds = rows.flatMap((row) => (row.activityId ? [row.activityId] : []));
  if (activityIds.length > 0) await Activity.updateMany({ _id: { $in: activityIds }, audience: { $in: [null, WHOLE_COMPANY] } }, { $set: { audience } });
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
    KnowledgeDocument.find({ bankKey: String(organization._id), ...bankScope(organization, audience), status: 'ready', ...(onlyDocument && { _id: onlyDocument }) }, MATERIAL_FIELDS).lean(),
    upcomingFreeWeeks(organization, audience, plan, now),
  ]);
  const covered = rows.flatMap((row) => [...topicsOf(row.topic), ...(row.topics ?? [])]);
  const planned = topicsToPlan(materialDocs(organization, audience, docs), covered, free.length);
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
    const topic = weekTopic(week.topic);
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
    .then(() => whileLeased(`week-topics:${bankKey}`, async () => {
      const doc = await KnowledgeDocument.findOne({ _id: documentId }, { bankKey: 1, status: 1 }).lean();
      const organization = doc && Types.ObjectId.isValid(doc.bankKey) ? await Organization.findById(doc.bankKey).lean() : null;
      if (!doc || !organization) return;
      await queueTopicAssignment(doc.bankKey);
      if (doc.status !== 'ready') return;
      for (const audience of scheduledAudiences(organization)) await planDocumentTopics(organization, audience, doc._id);
    }))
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
  if (audience === WHOLE_COMPANY && (organization.sites?.length ?? 0) > 0) throw new WeeklyError('unit_required');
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
  const chosen = weekTopic(topic);
  const row = await WeeklyActivity.create({ organizationId: organization._id, audience, slot: now, extra: true, status: 'planned', ...(chosen && { topic: chosen }) });
  queueBuild(String(row._id));
  return String(row._id);
}

export async function retryWeek(organization: IOrganization, weeklyId: string): Promise<void> {
  if (!Types.ObjectId.isValid(weeklyId)) throw new WeeklyError('not_found');
  const reset = await WeeklyActivity.updateOne({ _id: weeklyId, organizationId: organization._id, status: 'failed' }, { $set: { status: 'planned', attempts: 0 }, $unset: { error: 1, retryAt: 1, alertedAt: 1 } });
  if (reset.modifiedCount === 0) throw new WeeklyError('not_found');
  queueBuild(weeklyId);
}

type PastRow = Pick<IWeeklyActivity, '_id' | 'slot' | 'extra' | 'status' | 'source' | 'topic' | 'topics' | 'documentIds' | 'error' | 'activityId' | 'publishedAt' | 'notified' | 'requestId' | 'attempts' | 'retryAt' | 'alertedAt' | 'dueAt' | 'missed' | 'reminderSentAt' | 'reminded' | 'reportedAt'>;

export async function scheduleFor(organization: IOrganization, audience: string, now = new Date()) {
  const plan = planOf(organization, audience);
  const rows = await WeeklyActivity.find({ organizationId: organization._id, audience }).sort({ slot: -1 }).limit(PAST_WEEKS_SHOWN + SERIES_LOOKAHEAD + 4).lean();
  const bySlot = new Map(rows.map((row) => [row.slot.getTime(), row]));
  const slots = plan.enabled ? upcomingSlots(plan, now, SERIES_LOOKAHEAD) : [];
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
  const [activities, documents, done, workers, staffed, next] = await Promise.all([
    Activity.find({ _id: { $in: activityIds } }, { name: 1, code: 1, status: 1 }).lean(),
    KnowledgeDocument.find({ _id: { $in: documentIds } }, { title: 1 }).lean(),
    Report.aggregate<{ _id: Types.ObjectId; workers: number }>([
      { $match: { activityId: { $in: activityIds }, completionStatus: 'completed', employeeId: { $type: 'objectId' } } },
      { $group: { _id: { activityId: '$activityId', employeeId: '$employeeId' } } },
      { $group: { _id: '$_id.activityId', workers: { $sum: 1 } } },
    ]),
    Employee.countDocuments({ ...registered(organization._id), ...workersOf(audience) }),
    hasActiveWorkers(organization._id, audience),
    plan.enabled && upcoming[0] && !upcoming[0].skipped && !('activity' in upcoming[0]) ? previewMaterial(organization, audience, upcoming[0].topic || undefined, now) : Promise.resolve(null),
  ]);
  const activityById = new Map(activities.map((a) => [String(a._id), a]));
  const titleById = new Map(documents.map((d) => [String(d._id), d.title]));
  const doneById = new Map(done.map((d) => [String(d._id), d.workers]));
  return {
    plan: { enabled: plan.enabled, daysOfWeek: plan.daysOfWeek, hour: plan.hour, stationCount: plan.stationCount, language: plan.language, languages: plan.languages, notifyWorkers: plan.notifyWorkers, learning: plan.learning, brief: plan.brief ?? '', weeks: plan.weeks ?? DEFAULT_WEEKS, endsAt: lastSlot(plan), deadline: ownDeadline(organization, audience), companyDeadline: companyDeadline(organization), openingLesson: ownLesson(organization, audience) },
    configured: Boolean(audience === WHOLE_COMPANY ? organization.weeklyPlan : organization.weeklyPlans?.some((p) => p.audience === audience)),
    workers,
    noWorkers: !staffed,
    next: next ? { source: next.source, topics: next.topics, documents: next.documents } : null,
    upcoming,
    past: past.map((row) => {
      const activity = row.activityId ? activityById.get(String(row.activityId)) : undefined;
      const doneCount = activity ? doneById.get(String(activity._id)) ?? 0 : 0;
      return {
        ...weekDeadlineView(row, doneCount, workers, now),
        id: String(row._id),
        slot: row.slot,
        extra: row.extra,
        status: row.status,
        source: row.source ?? null,
        topic: row.topic ?? '',
        topics: row.topics ?? [],
        documents: (row.documentIds ?? []).map((id) => titleById.get(String(id)) ?? '').filter(Boolean),
        error: row.error ?? null,
        attempts: row.attempts ?? 0,
        retryAt: row.status === 'failed' ? row.retryAt ?? null : null,
        alerted: Boolean(row.alertedAt),
        requestId: row.requestId ? String(row.requestId) : null,
        publishedAt: row.publishedAt ?? null,
        notified: row.notified ?? 0,
        activity: activity ? { id: String(activity._id), name: activity.name, code: activity.code } : null,
        done: doneCount,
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
  score?: number;
  map: WorkerWeeklyMap;
  progress?: { done: number; total: number };
  dueAt?: Date;
  missed?: boolean;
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

export function weeklyGradeOf(itemResults: unknown): number | undefined {
  const { total, percent } = scoreOf(collectAnswers(itemResults, new Map()));
  return total > 0 ? Math.floor(percent) : undefined;
}

export type WorkerMapDesign = Omit<WorkerWeeklyMap, 'stationIds'>;

export async function mapDesignOf(theme: string | undefined): Promise<WorkerMapDesign> {
  const custom = theme && Types.ObjectId.isValid(theme) ? await CustomTheme.findById(theme, { mainColor: 1, roadmapImage: 1, roadmapActiveNodeColor: 1, roadmapPathColor: 1 }).lean() : null;
  return {
    theme: theme || null,
    customTheme: custom ? { mainColor: custom.mainColor, roadmapImage: custom.roadmapImage, roadmapActiveNodeColor: custom.roadmapActiveNodeColor, roadmapPathColor: custom.roadmapPathColor } : null,
  };
}

export async function weeklyForWorker(employee: Pick<IEmployee, '_id' | 'organizationId' | 'siteId' | 'departmentId'>, now = new Date()): Promise<WorkerWeeklyItem[]> {
  const rows = await WeeklyActivity.find({ organizationId: employee.organizationId, audience: { $in: audiencesOf(employee) }, status: 'published' },{ activityId: 1, publishedAt: 1, slot: 1, dueAt: 1 }).sort({ publishedAt: -1 }).limit(WORKER_WEEKS_SHOWN).lean();
  const ids = rows.map((row) => row.activityId).filter((id): id is Types.ObjectId => Boolean(id));
  const [activities, reports] = await Promise.all([
    Activity.find({ _id: { $in: ids }, status: 'live' }, { name: 1, 'module.theme': 1, 'module.items.ref': 1 }).lean(),
    Report.find({ activityId: { $in: ids }, employeeId: employee._id }, { activityId: 1, completionStatus: 1, joinedAt: 1, 'data.itemResults.itemIndex': 1, 'data.itemResults.itemId': 1, 'data.itemResults.completedAt': 1, 'data.itemResults.questionAnswers.questionIndex': 1, 'data.itemResults.questionAnswers.isCorrect': 1 }).sort({ joinedAt: -1 }).lean(),
  ]);
  const firstJoined = new Map<string, Date>();
  for (const report of reports) {
    const key = String(report.activityId);
    const earlier = firstJoined.get(key);
    if (report.joinedAt && (!earlier || report.joinedAt < earlier)) firstJoined.set(key, report.joinedAt);
  }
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
    const closesAt = done ? null : weeklyClosesAt(row.dueAt, firstJoined.get(String(activity._id)));
    const grade = done ? weeklyGradeOf(report?.data?.itemResults) : undefined;
    return [{
      id: String(row._id),
      name: activity.name,
      publishedAt: new Date(row.publishedAt ?? row.slot),
      done,
      stations: total,
      ...(grade !== undefined && { score: grade }),
      map: {
        theme,
        customTheme: custom ? { mainColor: custom.mainColor, roadmapImage: custom.roadmapImage, roadmapActiveNodeColor: custom.roadmapActiveNodeColor, roadmapPathColor: custom.roadmapPathColor } : null,
        stationIds: items.map((item, index) => `${item.ref}-${index}`),
      },
      ...(!done && doneStations > 0 && total > 0 && { progress: { done: doneStations, total } }),
      ...(closesAt && { dueAt: closesAt }),
      ...(closesAt && closesAt <= now && { missed: true }),
    }];
  });
}

export async function nextWeeklyFor(employee: Pick<IEmployee, 'organizationId' | 'siteId' | 'departmentId' | 'email' | 'username' | 'phone' | 'newTestSmsWeek'>, now = new Date()): Promise<{ at: Date; notify: boolean; channel: WorkerNotifyChannel | null } | null> {
  const { organizationId } = employee;
  const organization = await Organization.findById(organizationId, { weeklyPlan: 1, weeklyPlans: 1, sites: 1 }).lean();
  if (!organization) return null;
  const scheduled = scheduledAudiences(organization);
  const audiences = audiencesOf(employee).filter((audience) => scheduled.includes(audience));
  if (audiences.length === 0) return null;
  const rows = await WeeklyActivity.find(
    { organizationId, audience: { $in: audiences }, $or: [{ slot: { $gt: now } }, { status: 'planned', publishAt: { $gt: now } }] },
    { audience: 1, slot: 1, status: 1, publishAt: 1 },
  ).lean();
  const next = audiences
    .map((audience) => {
      const plan = planOf(organization, audience);
      const at = nextPublication(upcomingSlots(plan, now), rows.filter((row) => (row.audience ?? WHOLE_COMPANY) === audience), now);
      return at ? { at, notify: plan.notifyWorkers } : null;
    })
    .filter((entry): entry is { at: Date; notify: boolean } => entry !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime())[0];
  if (!next) return null;
  const channel = notifyChannelOf(employee);
  const textedThatWeek = channel === 'sms' && employee.newTestSmsWeek === smsWeekOf(next.at);
  return { ...next, notify: next.notify && !textedThatWeek, channel };
}

export async function weeklySessionFor(employee: Pick<IEmployee, '_id' | 'organizationId' | 'siteId' | 'departmentId' | 'name' | 'email' | 'phone' | 'language'>, weeklyId: string, lang?: string, now = new Date()) {
  if (!Types.ObjectId.isValid(weeklyId)) throw new WeeklyError('not_found');
  const row = await WeeklyActivity.findOne({ _id: weeklyId, organizationId: employee.organizationId, audience: { $in: audiencesOf(employee) }, status: 'published' }, { activityId: 1, dueAt: 1 }).lean();
  const activity = row?.activityId ? await Activity.findOne({ _id: row.activityId, status: 'live' }) : null;
  if (!activity) throw new WeeklyError('not_found');
  if (await Report.exists({ activityId: activity._id, employeeId: employee._id, completionStatus: 'completed' })) throw new WeeklyError('already_done');
  if (row?.dueAt && row.dueAt <= now) {
    const started = await Report.findOne({ activityId: activity._id, employeeId: employee._id }, { joinedAt: 1 }).sort({ joinedAt: 1 }).lean();
    if (!weeklyOpenFor(row.dueAt, started?.joinedAt, now)) throw new WeeklyError('closed');
  }
  return createParticipantSession(activity, {
    activityCode: activity.code,
    displayName: employee.name,
    ...(employee.email && { email: employee.email }),
    ...(employee.phone && { phoneNumber: employee.phone }),
    employeeId: employee._id,
    lang: lang ?? employee.language,
  });
}
