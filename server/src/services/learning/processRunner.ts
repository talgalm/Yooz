import crypto from 'node:crypto';
import { Types, type HydratedDocument } from 'mongoose';
import { ADMIN_EMAIL } from '../../config';
import { Activity, CustomTheme, Employee, Game, KnowledgeRecord, LearningProcess, Organization, Report, Station, bankKeyOf, type IActivity, type IEmployee, type ILearningPackage, type ILearningProcess, type IOrganization } from '../../models';
import { createParticipantSession } from '../../utils/participantAuth';
import { DEFAULT_LANG, isLanguage } from '../../utils/languages';
import { MESSAGE_TEXTS, textsFor } from '../messageTexts';
import { emailLanguageOf } from '../../utils/organizationLanguage';
import { loginEmail, type WorkerLanguage } from '../workerAccounts';
import { siteContactEmails } from '../siteContacts';
import { isWorkerLanguage, setWorkerLanguage } from '../workerLanguage';
import { namesIn, READ_WAIT_MS, SEND_WAIT_MS, type NameOf } from '../localNames';
import { USD_TO_ILS } from '../aiAgent/gemini';
import { STATION_FORMATS } from '../aiAgent/stationFormats';
import { appBaseUrl, sendEmail } from '../email';
import { emitLearningChange, type LearningChange } from '../integrations/webhooks';
import { getSmsProvider } from '../sms/smsProvider';
import { onlyLeader } from '../leases';
import { sendWhatsApp } from '../whatsapp/whatsapp';
import { classifyTopics, gatherMaterial, LearningError, sequenceEvidence, taughtMaterial, topicKey, weakTopicQuestions, writeLesson, writeRetestStation, type CostMeter, type OriginalQuestion, type Passage } from './content';
import { contentSettingsKey, findPackage, nameTopicsOnce, oneAtATime, packageQueueKey, removeSharedContent, savePackage, shuffledStations, topicKeysOf, type PackageKey } from './contentReuse';
import { loadGames, testGameRefs } from './gameLoader';
import { answerKey, collectAnswers, passes, scoredItemAnswers, scoreOf, topicScores, withTopics, type GameForGrading, type ScoredItem } from './gaps';
import { nextRoundTopics, refreshDue, refreshTopics, topicProfiles } from './knowledge';
import { pointsFor, recordActivityKnowledge, recordTopics } from './knowledgeStore';
import { pickLessonMedia, questionMediaOf } from './lessonMedia';
import { replaceUnordered, reviewNote, reviewPackage } from './packageReview';
import { adminErrorMessage, contactMessage, formatDate, lessonMessage, personalLinkMessage, refreshMessage, retestInstructions, retestMessage, type OutgoingMessage } from './messages';
import { isQuietTime, nextSendTime, personalAreaOpen, reminderSendAt, RETEST_FINISH_GRACE_MS, retestClosesAt, retestDueAt, retestSendAt } from './schedule';
import { itemsPerStation, retestDocsOf, retestItemCount, retestStationSettings, retestStationsOf, stationItemTexts } from './retestStations';
import { learningBlockers, learningChannelsOf, retestKinds, retestStationCount, sanitizeLearningSettings } from './settings';
import { historyOf, lessonView, pickCurrent, processView, resultView, type WorkerHome, type WorkerTheme } from './workerHome';
import { mapDesignOf, nextWeeklyFor, planLanguagesFor, weeklyForWorker, weeklySessionFor } from '../weekly/weeklyRunner';
import {
  ANSWER_GAME_TYPES,
  LATE_RESULT_WINDOW_MS,
  LEARNING_RETEST_TAG,
  MAX_LESSON_MEDIA,
  OPEN_STATUSES,
  SCORE_GRADED_KINDS,
  type ExternalAnswer,
  type GradedAnswer,
  type LearningLanguage,
  type LearningSettings,
  type LearningStatus,
  type Lesson,
  type LessonMedia,
  type RetestKind,
  type RetestStation,
  type RetestState,
  type RoundRecord,
  type TopicScore,
} from './types';

type ProcessDoc = HydratedDocument<ILearningProcess>;
type EmployeeDoc = HydratedDocument<IEmployee>;
type ContentOutcome = 'content' | 'done';

export const ANALYZE_DELAY_MS = 30_000;
const RECHECK_MS = 2 * 60_000;
const LOCK_MS = 10 * 60_000;
const ANALYSIS_LOCK_MS = 45 * 60_000;
const MAX_REFRESHES_PER_TEST = 100;
const MAX_SEND_FAILURES = 10;
const FIRST_SEND_RETRY_MS = 5 * 60_000;
const MAX_SEND_RETRY_MS = 2 * 60 * 60_000;
const MAX_PARALLEL_ANALYSES = 4;
const SWEEP_BATCH = 100;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_AI_FAILURES = 5;
const FIRST_AI_RETRY_MS = 10 * 60_000;
const MAX_AI_RETRY_MS = 2 * HOUR_MS;
export const LEARNING_COST_CAP_USD = Number(process.env.LEARNING_COST_CAP_ILS || 500) / USD_TO_ILS;
const COST_WINDOW_MS = 30 * DAY_MS;
const COST_CAP_WAIVER_MS = DAY_MS;
export const LINK_TTL_MS = 30 * DAY_MS;
const MAX_REFRESH_TOPICS = 4;
const KNOWLEDGE_DELAY_MS = ANALYZE_DELAY_MS + 15_000;
export const LINK_RESEND_GAP_MS = 5 * 60_000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MEDIA_URL = /^https?:\/\/\S+$/i;
const GENERAL_TOPIC = Object.fromEntries(Object.entries(MESSAGE_TEXTS).map(([code, texts]) => [code, texts.names.general])) as Record<LearningLanguage, string>;
const GENERAL_TOPICS = Object.values(GENERAL_TOPIC);

export class LearningActionError extends Error {
  constructor(readonly code: 'not_found' | 'not_available' | 'expired' | 'done' | 'invalid' | 'busy' | 'lesson_first') {
    super(code);
  }
}

export function personalAreaLink(employee: Pick<IEmployee, 'accessToken' | 'username'>): string {
  return employee.username ? `${appBaseUrl()}/my` : `${appBaseUrl()}/learn/${employee.accessToken}`;
}

export function lessonLink(employee: Pick<IEmployee, 'accessToken' | 'username'>, processId: string): string {
  return `${personalAreaLink(employee)}/lesson/${processId}`;
}

export function learningReportLink(activityId: string): string {
  return `${appBaseUrl()}/admin/dashboard?tab=statistics&activityId=${activityId}`;
}

function languageOf(lang: string | undefined): LearningLanguage {
  return lang && isLanguage(lang) ? lang : DEFAULT_LANG;
}

function settingsOf(proc: Pick<ILearningProcess, 'settings'>): LearningSettings {
  return sanitizeLearningSettings({ ...proc.settings, enabled: true });
}

function isRefreshQuiz(proc: Pick<ILearningProcess, 'kind' | 'round'>): boolean {
  return proc.kind === 'refresh' && (proc.round ?? 1) === 0;
}

export function retestItems(retest: Pick<RetestState, 'questions' | 'statements' | 'stations'> | null | undefined): number {
  return retestItemCount(retest);
}

function stationsFor(activity: Pick<IActivity, 'module'>, topics: TopicScore[] | undefined): number {
  return retestStationCount((activity.module?.items ?? []).length, weakTopics(topics).length, (topics ?? []).length);
}

function retestGameIds(retest: Pick<RetestState, 'gameIds' | 'gameId'> | null | undefined): string[] {
  if (retest?.gameIds?.length) return retest.gameIds;
  return retest?.gameId ? [retest.gameId] : [];
}

function log(proc: ProcessDoc, step: string, message: string): void {
  proc.log.push({ at: new Date(), step, message });
  proc.markModified('log');
}

function meterFor(proc: ProcessDoc): CostMeter {
  return { add: (usd) => { proc.costUsd += usd; } };
}

async function claim(filter: Record<string, unknown>, now = new Date(), lockMs = LOCK_MS): Promise<ProcessDoc | null> {
  return LearningProcess.findOneAndUpdate(
    { $and: [filter, { $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] }] },
    { $set: { lockedUntil: new Date(Math.max(now.getTime(), Date.now()) + lockMs) } },
    { returnDocument: 'after' },
  );
}

export function sendRetryDelayMs(failures: number): number {
  return Math.min(FIRST_SEND_RETRY_MS * 2 ** Math.max(0, failures - 1), MAX_SEND_RETRY_MS);
}

function sendDue(now: Date): Record<string, unknown> {
  return { $or: [{ sendRetryAt: null }, { sendRetryAt: { $lte: now } }] };
}

export function aiRetryDelayMs(failures: number): number {
  return Math.min(FIRST_AI_RETRY_MS * 3 ** Math.max(0, failures - 1), MAX_AI_RETRY_MS);
}

export function aiFailureOutcome(code: LearningError['code'], failures: number): 'retry' | 'error' | 'hold' {
  if (code === 'cost_cap') return 'hold';
  if (code === 'no_material' || failures >= MAX_AI_FAILURES) return 'error';
  return 'retry';
}

export function overCostCap(spentUsd: number, capUsd: number): boolean {
  return capUsd > 0 && spentUsd >= capUsd;
}

export function linkExpired(employee: Pick<IEmployee, 'accessTokenExpiresAt'>, now: Date): boolean {
  return Boolean(employee.accessTokenExpiresAt && new Date(employee.accessTokenExpiresAt) <= now);
}

export function expiryDue(now: Date): Record<string, unknown> {
  return { $or: [{ 'retest.startedAt': null, 'retest.dueAt': { $lte: now } }, { 'retest.dueAt': { $lte: new Date(now.getTime() - RETEST_FINISH_GRACE_MS) } }] };
}

const PLANNED_REMINDER = { $subtract: ['$retest.dueAt', { $multiply: ['$settings.reminderHoursBefore', HOUR_MS] }] };

export function remindersDue(now: Date): Record<string, unknown> {
  return {
    status: 'retest_sent',
    'retest.reminderSentAt': null,
    'retest.reportId': null,
    'retest.dueAt': { $gt: now },
    'settings.reminderHoursBefore': { $gt: 0 },
    $expr: { $and: [{ $lte: [PLANNED_REMINDER, now] }, { $gt: [PLANNED_REMINDER, { $ifNull: ['$retest.sentAt', new Date(0)] }] }] },
  };
}

class CostCapReached extends LearningError {
  constructor(readonly spentUsd: number) {
    super('cost_cap');
  }
}

async function learningSpendUsd(organizationId: Types.ObjectId, now: Date): Promise<number> {
  const [row] = await LearningProcess.aggregate<{ total: number }>([
    { $match: { organizationId: new Types.ObjectId(String(organizationId)), updatedAt: { $gte: new Date(now.getTime() - COST_WINDOW_MS) } } },
    { $group: { _id: null, total: { $sum: '$costUsd' } } },
  ]);
  return row?.total ?? 0;
}

async function ensureAiBudget(proc: ProcessDoc, now: Date): Promise<void> {
  if (proc.costCapWaivedAt && now.getTime() - new Date(proc.costCapWaivedAt).getTime() < COST_CAP_WAIVER_MS) return;
  const spent = await learningSpendUsd(proc.organizationId, now);
  if (overCostCap(spent, LEARNING_COST_CAP_USD)) throw new CostCapReached(spent);
}

function ils(usd: number): string {
  return (usd * USD_TO_ILS).toFixed(2);
}

async function workerDisabled(employeeId: Types.ObjectId | undefined): Promise<boolean> {
  return Boolean(employeeId && await Employee.exists({ _id: employeeId, disabledAt: { $ne: null } }));
}

async function cancelForDisabledWorker(proc: ProcessDoc, now: Date): Promise<void> {
  proc.status = 'cancelled';
  proc.cancelledAt = now;
  proc.closedAt = now;
  proc.lastError = 'worker_disabled';
  log(proc, 'cancelled', 'העובד הושבת, ולכן התהליך בוטל ולא יישלח לו דבר');
  await release(proc);
}

function newAccessToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

type LinkHolder = Pick<IEmployee, '_id' | 'accessToken' | 'accessTokenExpiresAt' | 'username'>;

async function freshAreaLink(employee: LinkHolder, now: Date): Promise<string> {
  if (employee.username) return personalAreaLink(employee);
  const accessTokenExpiresAt = new Date(now.getTime() + LINK_TTL_MS);
  const projection = { accessToken: 1, username: 1 };
  const renewed = await Employee.findOneAndUpdate(
    { _id: employee._id, accessToken: employee.accessToken },
    { $set: { accessTokenExpiresAt, ...(linkExpired(employee, now) && { accessToken: newAccessToken() }) } },
    { returnDocument: 'after', projection },
  ).lean();
  if (renewed) return personalAreaLink(renewed);
  const current = await Employee.findOneAndUpdate({ _id: employee._id }, { $set: { accessTokenExpiresAt } }, { returnDocument: 'after', projection }).lean();
  return personalAreaLink(current ?? employee);
}

export function parallelLimit(max: number): <T>(run: () => Promise<T>) => Promise<T> {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(run: () => Promise<T>): Promise<T> => {
    if (running < max) running += 1;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return await run();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running -= 1;
    }
  };
}

const analysisSlot = parallelLimit(MAX_PARALLEL_ANALYSES);

async function release(proc: ProcessDoc): Promise<void> {
  proc.lockedUntil = undefined;
  await proc.save();
}

function emit(proc: ProcessDoc, change: LearningChange): void {
  void emitLearningChange(proc.toObject() as ILearningProcess, change);
}

function isDuplicateKey(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: number }).code === 11000);
}

function scheduleActivityKnowledge(activity: IActivity, report: { _id: Types.ObjectId; employeeId?: Types.ObjectId }): void {
  if (!report.employeeId || !activity.organizationId) return;
  setTimeout(() => {
    recordActivityKnowledge(String(activity._id), String(report._id)).catch((err) => console.error('[learning] knowledge record failed', String(report._id), err));
  }, KNOWLEDGE_DELAY_MS).unref();
}

export async function onReportCompleted(activity: IActivity, report: { _id: Types.ObjectId; email?: string; phoneNumber?: string; employeeId?: Types.ObjectId; lang?: string; sessionCompletedAt?: Date }): Promise<void> {
  if (activity.learningRetestOf) {
    await markRetestFinished(activity._id as Types.ObjectId, activity.learningRetestOf, report);
    return;
  }
  if (activity.status === 'preview') return;
  if (await workerDisabled(report.employeeId)) return;
  const settings = activity.learning ? sanitizeLearningSettings(activity.learning) : null;
  if (!settings?.enabled) {
    scheduleActivityKnowledge(activity, report);
    return;
  }
  if (learningBlockers(activity).length > 0) return;
  if (report.employeeId || report.email || report.phoneNumber) {
    const earlier = await Report.exists({
      activityId: activity._id,
      _id: { $ne: report._id },
      completionStatus: 'completed',
      sessionCompletedAt: { $lt: report.sessionCompletedAt ?? new Date() },
      ...(report.employeeId ? { employeeId: report.employeeId } : report.email ? { email: report.email } : { phoneNumber: report.phoneNumber }),
    });
    if (earlier) return;
  }
  let proc: ProcessDoc;
  try {
    proc = await LearningProcess.create({
      organizationId: activity.organizationId as Types.ObjectId,
      activityId: activity._id,
      reportId: report._id,
      status: 'pending',
      analyzeAfter: new Date(Date.now() + ANALYZE_DELAY_MS),
      language: languageOf(report.lang),
      settings,
    });
  } catch (err) {
    if (isDuplicateKey(err)) return;
    throw err;
  }
  scheduleAnalysis(String(proc._id), ANALYZE_DELAY_MS);
}

function scheduleAnalysis(processId: string, delayMs: number): void {
  setTimeout(() => {
    analyzeProcess(processId).catch((err) => console.error('[learning] analysis failed', processId, err));
  }, delayMs + 1000).unref();
}

export function queueAnalysis(processId: string): void {
  scheduleAnalysis(processId, 0);
}

function scheduleEvaluation(processId: string, delayMs: number): void {
  setTimeout(() => {
    evaluateRetest(processId).catch((err) => console.error('[learning] retest evaluation failed', processId, err));
  }, delayMs + 1000).unref();
}

function msUntil(at: Date | null | undefined, now: Date): number {
  return at ? Math.max(0, new Date(at).getTime() - now.getTime()) : 0;
}

async function markRetestStarted(processId: Types.ObjectId, now: Date): Promise<void> {
  await LearningProcess.updateOne({ _id: processId, status: 'retest_sent', 'retest.startedAt': null }, { $set: { 'retest.startedAt': now } });
}

async function releaseStaleLocks(now: Date): Promise<void> {
  await LearningProcess.updateMany({ status: 'analyzing', lockedUntil: { $lt: now } }, { $set: { status: 'pending' }, $unset: { lockedUntil: 1 } });
}

export async function recoverLearningTimers(now = new Date()): Promise<number> {
  await releaseStaleLocks(now);
  const [analyses, evaluations] = await Promise.all([
    LearningProcess.find({ status: 'pending', analyzeAfter: { $ne: null } }, { analyzeAfter: 1 }).limit(SWEEP_BATCH).lean(),
    LearningProcess.find({ status: 'retest_sent', 'retest.reportId': { $ne: null }, 'retest.finishedAt': null, 'retest.evaluateAfter': { $ne: null } }, { 'retest.evaluateAfter': 1 }).limit(SWEEP_BATCH).lean(),
  ]);
  for (const proc of analyses) scheduleAnalysis(String(proc._id), msUntil(proc.analyzeAfter, now));
  for (const proc of evaluations) scheduleEvaluation(String(proc._id), msUntil(proc.retest?.evaluateAfter, now));
  return analyses.length + evaluations.length;
}

export function belongsToEmployee(report: { email?: string; phoneNumber?: string; employeeId?: unknown }, employee: { _id?: unknown; email?: string; phone?: string } | null): boolean {
  if (!employee) return false;
  if (report.employeeId && employee._id && String(report.employeeId) === String(employee._id)) return true;
  const sameEmail = Boolean(employee.email && report.email && report.email.trim().toLowerCase() === employee.email);
  const samePhone = Boolean(employee.phone && report.phoneNumber && report.phoneNumber.trim() === employee.phone);
  return sameEmail || samePhone;
}

async function markRetestFinished(retestActivityId: Types.ObjectId, processId: Types.ObjectId, report: { _id: Types.ObjectId; email?: string; phoneNumber?: string; employeeId?: Types.ObjectId }): Promise<void> {
  const current = { _id: processId, status: 'retest_sent', 'retest.activityId': String(retestActivityId), 'retest.reportId': { $exists: false } };
  const proc = await LearningProcess.findOne(current, { employeeId: 1 }).lean();
  if (!proc?.employeeId) return;
  const employee = await Employee.findById(proc.employeeId, { email: 1, phone: 1 }).lean();
  if (!belongsToEmployee(report, employee)) return;
  const evaluateAfter = new Date(Date.now() + ANALYZE_DELAY_MS);
  const result = await LearningProcess.updateOne(current, { $set: { 'retest.reportId': String(report._id), 'retest.evaluateAfter': evaluateAfter } });
  if (result.modifiedCount === 0) return;
  scheduleEvaluation(String(processId), ANALYZE_DELAY_MS);
}

function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object') : [];
}

export function originalQuestionsOf(games: Map<string, GameForGrading>, language: LearningLanguage): OriginalQuestion[] {
  const questions: OriginalQuestion[] = [];
  for (const game of games.values()) {
    if (game.type === 'trivia' || game.type === 'ballGame') {
      for (const q of list(game.settings.questions)) {
        const correct = list(q.answers).filter((a) => a.isCorrect === true);
        const explanation = correct.map((a) => a.explanation).find((e) => typeof e === 'string' && e.trim());
        questions.push({ text: String(q.text ?? '').trim(), correctAnswer: correct.map((a) => String(a.text ?? '').trim()).filter(Boolean).join(' / '), ...(typeof explanation === 'string' && { explanation }) });
      }
    } else if (game.type === 'trueFalse') {
      for (const s of list(game.settings.statements)) {
        const { true: yes, false: no } = textsFor(language).quiz;
        const explanation = typeof s.explanation === 'string' ? s.explanation.trim() : '';
        questions.push({ text: String(s.text ?? '').trim(), correctAnswer: s.isTrue === true ? yes : no, ...(explanation && { explanation }) });
      }
    } else if (game.type === 'trashSort') {
      const bins = new Map(list(game.settings.bins).map((b) => [String(b.id ?? ''), String(b.label ?? '').trim()]));
      for (const item of list(game.settings.items)) {
        const label = String(item.label ?? '').trim();
        const bin = bins.get(String(item.correctBinId ?? '')) ?? '';
        if (!label || !bin) continue;
        questions.push({ text: textsFor(language).quiz.whereGoes(label), correctAnswer: bin });
      }
    }
  }
  return questions.filter((q) => q.text);
}

export function externalGraded(answers: ExternalAnswer[]): GradedAnswer[] {
  return answers.map((a, i) => ({ gameId: 'external', questionIndex: i, text: a.text, isCorrect: a.isCorrect, ...(a.topic && { topic: a.topic }) }));
}

export function externalOriginals(answers: ExternalAnswer[]): OriginalQuestion[] {
  return answers.filter((a) => a.text && a.correctAnswer).map((a) => ({ text: a.text, correctAnswer: a.correctAnswer as string }));
}

async function accountEmployee(organizationId: Types.ObjectId, employeeId: Types.ObjectId, report: { email?: string; phoneNumber?: string }): Promise<EmployeeDoc | null> {
  const employee = await Employee.findOne({ _id: employeeId, organizationId });
  if (!employee) return null;
  const email = loginEmail(report.email) ?? undefined;
  const phone = report.phoneNumber?.trim() || undefined;
  const missing = { ...(!employee.email && email && { email }), ...(!employee.phone && phone && { phone }) };
  if (Object.keys(missing).length === 0) return employee;
  try {
    return (await Employee.findOneAndUpdate({ _id: employee._id }, { $set: missing }, { returnDocument: 'after' })) ?? employee;
  } catch (err) {
    if (isDuplicateKey(err)) return employee;
    throw err;
  }
}

export async function resolveEmployee(organizationId: Types.ObjectId, report: { participantName: string; email?: string; phoneNumber?: string; employeeId?: Types.ObjectId }, language: LearningLanguage): Promise<EmployeeDoc> {
  if (report.employeeId) {
    const account = await accountEmployee(organizationId, report.employeeId, report);
    if (account) return account;
  }
  const email = loginEmail(report.email) ?? undefined;
  const phone = report.phoneNumber?.trim() || undefined;
  const filter = email ? { organizationId, email } : { organizationId, phone };
  const update = {
    $set: { name: report.participantName, language },
    $setOnInsert: { accessToken: crypto.randomBytes(24).toString('base64url'), ...(email && { email }), ...(phone && { phone }) },
  };
  try {
    return await Employee.findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'after' });
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    const existing = await Employee.findOne(filter);
    if (existing) return existing;
    return Employee.findOneAndUpdate(filter, { ...update, $setOnInsert: { accessToken: crypto.randomBytes(24).toString('base64url'), ...(email && { email }) } }, { upsert: true, returnDocument: 'after' });
  }
}

async function fail(proc: ProcessDoc, reason: string, notify = true): Promise<void> {
  proc.status = 'error';
  proc.lastError = reason;
  proc.closedAt = new Date();
  log(proc, 'error', reason);
  await release(proc);
  if (notify) await notifyAdmin(proc, reason);
}

function weakTopics(topics: TopicScore[] | undefined): string[] {
  return (topics ?? []).filter((t) => t.weak).map((t) => t.topic);
}

function topicNamesOf(proc: Pick<ILearningProcess, 'topics' | 'retest'> | null | undefined): string[] {
  return [...(proc?.topics ?? []), ...(proc?.retest?.topics ?? [])].map((t) => t.topic);
}

async function localWords(proc: Pick<ILearningProcess, 'topics' | 'language'>, activityName: string): Promise<{ testName: string; topics: string[] }> {
  const topics = weakTopics(proc.topics);
  const nameOf = await namesIn(proc.language, [activityName, ...topics], SEND_WAIT_MS);
  return { testName: nameOf(activityName), topics: topics.map(nameOf) };
}

function localTopics<T extends { topic: string }>(topics: T[], nameOf: NameOf): T[] {
  return topics.map((each) => ({ ...each, topic: nameOf(each.topic) }));
}

export function analyzeProcess(processId: string, now = new Date()): Promise<void> {
  return analysisSlot(() => analyzeNow(processId, now));
}

async function analyzeNow(processId: string, now: Date): Promise<void> {
  const proc = await claim({ _id: processId, status: 'pending', analyzeAfter: { $lte: now } }, now, ANALYSIS_LOCK_MS);
  if (!proc) return;
  if (await workerDisabled(proc.employeeId)) return cancelForDisabledWorker(proc, now);
  proc.status = 'analyzing';
  await proc.save();
  try {
    const [activity, organization] = await Promise.all([Activity.findById(proc.activityId).lean(), Organization.findById(proc.organizationId).lean()]);
    if (!activity) return await fail(proc, 'no_answers', false);
    if (!organization) return await fail(proc, 'no_organization');
    const outcome = isRefreshQuiz(proc)
      ? await prepareRefreshQuiz(proc, activity, organization, now)
      : (proc.rounds ?? []).length > 0
        ? await prepareNextRound(proc, activity, organization, now)
        : await gradeFirstTest(proc, activity, organization, now);
    if (outcome === 'done') return;
    proc.aiFailures = 0;
    if (proc.settings.requireApproval) {
      proc.status = 'awaiting_approval';
      return await release(proc);
    }
    await scheduleContent(proc, activity, now);
    await release(proc);
  } catch (err) {
    console.error('[learning] analysis error', processId, err);
    await afterFailedAnalysis(proc, err);
    return;
  }
  await sendLesson(String(proc._id));
}

async function afterFailedAnalysis(proc: ProcessDoc, err: unknown): Promise<void> {
  const code = err instanceof LearningError ? err.code : 'ai_failed';
  const failures = code === 'ai_failed' ? (proc.aiFailures ?? 0) + 1 : proc.aiFailures ?? 0;
  const outcome = aiFailureOutcome(code, failures);
  if (outcome === 'hold') return holdForCostCap(proc, err instanceof CostCapReached ? err.spentUsd : 0);
  if (outcome === 'error') return fail(proc, code);
  const delayMs = aiRetryDelayMs(failures);
  const retryAt = new Date(Date.now() + delayMs);
  proc.aiFailures = failures;
  proc.status = 'pending';
  proc.analyzeAfter = retryAt;
  proc.lastError = code;
  log(proc, 'ai_retry', `כתיבת התוכן עם AI נכשלה (ניסיון ${failures} מתוך ${MAX_AI_FAILURES}), ניסיון נוסף ב-${formatDate(retryAt, 'he')}`);
  await release(proc);
  scheduleAnalysis(String(proc._id), delayMs);
}

async function holdForCostCap(proc: ProcessDoc, spentUsd: number): Promise<void> {
  const firstToday = !(await LearningProcess.exists({ _id: { $ne: proc._id }, organizationId: proc.organizationId, status: 'error', lastError: 'cost_cap', updatedAt: { $gte: new Date(Date.now() - DAY_MS) } }));
  log(proc, 'cost_cap', `ההוצאה על AI בלמידה המתקנת של החברה הגיעה לתקרה (${ils(spentUsd)} מתוך ${ils(LEARNING_COST_CAP_USD)} ש"ח ב-30 הימים האחרונים), ולכן התהליך הושהה בלי לפנות ל-AI. "לנסות שוב" בדוח הלמידה ממשיך אותו מעבר לתקרה`);
  await fail(proc, 'cost_cap', firstToday);
}

async function gradeFirstTest(proc: ProcessDoc, activity: IActivity, organization: IOrganization, now: Date): Promise<ContentOutcome> {
  const external = proc.external ?? null;
  const report = external ? null : await Report.findById(proc.reportId).lean();
  if (!external && !report) {
    await fail(proc, 'no_answers', false);
    return 'done';
  }
  if (report && !report.employeeId && !report.email && !report.phoneNumber) {
    await fail(proc, 'no_contact', false);
    return 'done';
  }
  if (report) {
    const employee = await resolveEmployee(organization._id, report, proc.language);
    proc.employeeId = employee._id;
    if (employee.disabledAt) {
      await cancelForDisabledWorker(proc, now);
      return 'done';
    }
  }
  if (proc.employeeId && await LearningProcess.exists({ _id: { $ne: proc._id }, activityId: proc.activityId, employeeId: proc.employeeId, status: { $in: OPEN_STATUSES } })) {
    proc.status = 'cancelled';
    proc.closedAt = now;
    proc.lastError = 'process_open';
    log(proc, 'analyze', 'לעובד כבר יש תהליך פתוח במבחן הזה, ולכן התהליך הזה נסגר');
    await release(proc);
    return 'done';
  }

  const games = await loadGames(testGameRefs(activity));
  const answers = external ? externalGraded(external.answers) : collectAnswers((report?.data as { itemResults?: unknown })?.itemResults, games);
  if (report) {
    const expectedGames = [...games.values()].filter((g) => ANSWER_GAME_TYPES.includes(g.type)).length;
    const answeredGames = new Set(answers.map((a) => a.gameId)).size;
    const completedAt = report.sessionCompletedAt ? new Date(report.sessionCompletedAt).getTime() : 0;
    if (answeredGames < expectedGames && now.getTime() - completedAt < LATE_RESULT_WINDOW_MS) {
      proc.status = 'pending';
      proc.analyzeAfter = new Date(now.getTime() + RECHECK_MS);
      log(proc, 'analyze', `ממתין לתשובות: ${answeredGames} מתוך ${expectedGames} משחקים`);
      await release(proc);
      scheduleAnalysis(String(proc._id), RECHECK_MS);
      return 'done';
    }
  }
  if (answers.length === 0) {
    await fail(proc, 'no_answers', false);
    return 'done';
  }

  const score = scoreOf(answers);
  proc.firstScore = score.percent;
  proc.answeredCount = score.total;
  const passed = passes(score.correct, score.total, proc.settings.passMark);
  const graded = await gradeTopics(proc, answers, passed, now);
  proc.topics = topicScores(graded, proc.settings.passMark);
  proc.markModified('topics');
  const takenAt = external ? new Date(external.completedAt) : report?.sessionCompletedAt ? new Date(report.sessionCompletedAt) : now;
  if (proc.employeeId) {
    await recordTopics({
      organizationId: proc.organizationId,
      employeeId: proc.employeeId,
      activityId: proc.activityId,
      processId: proc._id,
      source: external ? 'external' : 'test',
      at: takenAt,
      keyBase: external ? `x:${proc._id}` : `r:${proc.reportId}`,
      topics: proc.topics,
    });
  }
  if (passed) {
    proc.status = 'passed_first';
    proc.closedAt = new Date();
    log(proc, 'analyze', `עבר במבחן הראשון: ${score.percent}%`);
    await release(proc);
    emit(proc, 'passed_first');
    return 'done';
  }

  const weak = weakTopics(proc.topics);
  log(proc, 'analyze', `ציון ${score.percent}%, נושאים חלשים: ${weak.join(', ')}`);
  await writeRoundContent(proc, activity, organization, { topics: weak, games, graded, withLesson: true, avoid: [], stations: stationsFor(activity, proc.topics), perStation: proc.settings.retestQuestions }, now);
  return 'content';
}

async function gradeTopics(proc: ProcessDoc, answers: GradedAnswer[], passed: boolean, now: Date): Promise<GradedAnswer[]> {
  const missing = answers.filter((a) => !a.topic);
  if (missing.length === 0) return answers;
  const knownTopics = [...new Set([...answers.map((a) => a.topic), ...(proc.topics ?? []).map((t) => t.topic)].filter((t): t is string => Boolean(t)))];
  try {
    const beforeAi = () => ensureAiBudget(proc, now);
    const named = proc.external
      ? await nameExternalTopics(proc, answers, knownTopics, beforeAi)
      : await nameTopicsOnce({ activityId: proc.activityId, language: proc.language, answers, knownTopics, meter: meterFor(proc), beforeAi });
    return named.map((a) => (a.topic || passed ? a : { ...a, topic: GENERAL_TOPIC[proc.language] }));
  } catch (err) {
    if (!passed) throw err;
    console.warn('[learning] topic classification skipped for a passed test', String(proc._id), err);
    return answers;
  }
}

async function nameExternalTopics(proc: ProcessDoc, answers: GradedAnswer[], knownTopics: string[], beforeAi: () => Promise<void>): Promise<GradedAnswer[]> {
  await beforeAi();
  const missing = answers.filter((a) => !a.topic);
  const classified = await classifyTopics(missing.map((a) => ({ key: answerKey(a), text: a.text })), proc.language, knownTopics, meterFor(proc));
  return withTopics(answers, classified);
}

async function prepareNextRound(proc: ProcessDoc, activity: IActivity, organization: IOrganization, now: Date): Promise<ContentOutcome> {
  const games = await loadGames(testGameRefs(activity));
  const previous = (proc.rounds ?? []).filter((r) => r.lessonText);
  const lastLesson = previous[previous.length - 1];
  const avoid = (proc.rounds ?? []).flatMap((r) => r.retest.itemTexts ?? []);
  await writeRoundContent(proc, activity, organization, {
    topics: weakTopics(proc.topics),
    games,
    withLesson: true,
    ...(lastLesson && { previousLesson: { title: lastLesson.lessonTitle ?? '', text: lastLesson.lessonText ?? '' } }),
    avoid,
    stations: stationsFor(activity, proc.topics),
    perStation: proc.settings.retestQuestions,
  }, now);
  return 'content';
}

async function prepareRefreshQuiz(proc: ProcessDoc, activity: IActivity, organization: IOrganization, now: Date): Promise<ContentOutcome> {
  const games = await loadGames(testGameRefs(activity));
  await writeRoundContent(proc, activity, organization, { topics: weakTopics(proc.topics), games, withLesson: false, avoid: [], stations: 1, perStation: settingsOf(proc).refresh.questions }, now);
  return 'content';
}

async function writeStation(input: Parameters<typeof writeRetestStation>[0], perStation: number, onSkipped: () => void): Promise<RetestStation> {
  const written = await writeRetestStation({ ...input, count: itemsPerStation(input.kind, perStation) });
  if (written) return written;
  onSkipped();
  const instead = await writeRetestStation({ ...input, kind: 'trivia', count: itemsPerStation('trivia', perStation) });
  if (!instead) throw new LearningError('ai_failed');
  return instead;
}

interface RoundInput {
  topics: string[];
  games: Map<string, GameForGrading>;
  graded?: GradedAnswer[];
  withLesson: boolean;
  previousLesson?: { title: string; text: string };
  avoid: string[];
  stations: number;
  perStation: number;
}

const sharedContentQueue = oneAtATime();

function packageKeyOf(proc: ProcessDoc, input: RoundInput, settings: LearningSettings): PackageKey | null {
  if (proc.external) return null;
  const topicKeys = topicKeysOf(input.topics);
  if (topicKeys.length === 0) return null;
  const rounds = proc.rounds ?? [];
  const previous = rounds[rounds.length - 1];
  if (previous && !previous.packageId) return null;
  return {
    activityId: proc.activityId,
    language: proc.language,
    kind: proc.kind ?? 'remedial',
    round: proc.round ?? 1,
    afterPackageId: previous?.packageId ? new Types.ObjectId(previous.packageId) : null,
    settingsKey: contentSettingsKey(settings, input),
    topicKeys,
  };
}

function useStoredPackage(proc: ProcessDoc, stored: ILearningPackage, topics: string[]): void {
  proc.lesson = stored.lesson;
  proc.retest = { questions: [], stations: shuffledStations(stored.stations ?? []) };
  proc.documentIds = stored.documentIds ?? [];
  proc.packageId = stored._id;
  proc.markModified('lesson');
  proc.markModified('retest');
  const wanted = new Set(topicKeysOf(topics));
  const extra = (stored.topics ?? []).filter((topic) => !wanted.has(topicKey(topic)));
  const parts = [stored.lesson ? 'קטע הלימוד' : '', `${proc.retest.stations?.length ?? 0} התחנות`];
  const extraNote = extra.length > 0 ? `. החבילה כוללת גם את הנושא: ${extra.join(', ')}` : '';
  log(proc, 'content', `${parts.filter(Boolean).join(' ו-')} נלקחו מחבילה שכבר נכתבה לעובד אחר שנכשל באותם נושאים, בלי כתיבה חדשה עם AI${proc.round > 1 ? ` (סבב ${proc.round})` : ''}${extraNote}`);
}

async function writeRoundContent(proc: ProcessDoc, activity: IActivity, organization: IOrganization, input: RoundInput, now: Date): Promise<void> {
  const settings = settingsOf(proc);
  const key = packageKeyOf(proc, input, settings);
  if (!key) return writeNewContent(proc, activity, organization, input, settings, now);
  await sharedContentQueue(packageQueueKey(key), async () => {
    const stored = await findPackage(key, now);
    if (stored) return useStoredPackage(proc, stored, input.topics);
    const costBefore = proc.costUsd;
    await writeNewContent(proc, activity, organization, input, settings, now);
    proc.packageId = await savePackage(key, {
      topics: input.topics,
      lesson: proc.lesson,
      stations: proc.retest.stations ?? [],
      documentIds: proc.documentIds,
      costUsd: proc.costUsd - costBefore,
    }).catch((err: unknown) => {
      console.warn('[learning] content package not saved', String(proc._id), err);
      return undefined;
    });
  });
}

async function writeNewContent(proc: ProcessDoc, activity: IActivity, organization: IOrganization, input: RoundInput, settings: LearningSettings, now: Date): Promise<void> {
  await ensureAiBudget(proc, now);
  const meter = meterFor(proc);
  const originals = proc.external ? externalOriginals(proc.external.answers) : originalQuestionsOf(input.games, proc.language);
  const passages = await gatherMaterial({
    bankKey: bankKeyOf(organization._id),
    documentIds: settings.documentIds,
    topics: input.topics,
    originalQuestions: originals,
    testName: activity.name,
    webSearch: settings.webSearch,
    language: proc.language,
    meter,
  });
  proc.documentIds = [...new Set(passages.map((p) => p.documentId).filter((id): id is string => Boolean(id)))];
  let lesson: Lesson | null = null;
  if (input.withLesson) {
    lesson = await writeLesson({ topics: input.topics, passages, language: proc.language, maxWords: settings.lessonMaxWords, testName: activity.name, meter, ...(input.previousLesson && { previousLesson: input.previousLesson }) });
    if (settings.lessonMedia) {
      const topicByKey = new Map((input.graded ?? []).filter((a) => a.topic).map((a) => [answerKey(a), a.topic as string]));
      const media = pickLessonMedia({ weakTopics: input.topics, topicMedia: settings.topicMedia, questionMedia: questionMediaOf(input.games, topicByKey) });
      if (media.length > 0) lesson = { ...lesson, media };
    }
  }
  const evidence: Passage[] = sequenceEvidence(lesson, weakTopicQuestions(originals, input.graded ?? (proc.external ? externalGraded(proc.external.answers) : []), input.topics));
  const material = taughtMaterial(passages, lesson);
  const logQuestionsInstead = () => log(proc, 'content', 'לנושאים החלשים אין סדר שלבים אמיתי בחומר, ולכן במקום תחנת סידור נכתבה תחנת שאלות');
  const writeBeside = (others: RetestStation[], kind: RetestKind, taught: Lesson | null): Promise<RetestStation> => {
    const avoid = [...input.avoid, ...others.flatMap(stationItemTexts)];
    return writeStation({ kind, count: 0, topics: input.topics, passages: taughtMaterial(passages, taught), lesson: taught, evidence, originalQuestions: originals, avoid, takenTitles: others.map((s) => s.title), language: proc.language, meter }, input.perStation, logQuestionsInstead);
  };
  const written: RetestStation[] = [];
  for (const kind of retestKinds(settings.retestFormat, input.stations)) written.push(await writeBeside(written, kind, lesson));
  const seenTexts = [...originals.map((q) => q.text), ...input.avoid];
  const reviewed = await reviewPackage({ topics: input.topics, passages: material, lesson, stations: written, seenTexts, maxWords: settings.lessonMaxWords, language: proc.language }, meter);
  proc.lesson = reviewed.lesson;
  const stations = await replaceUnordered(reviewed, async (others) => {
    const questions = await writeBeside(others, 'trivia', reviewed.lesson);
    logQuestionsInstead();
    return questions;
  });
  proc.retest = { questions: [], stations };
  proc.markModified('lesson');
  proc.markModified('retest');
  const parts = [lesson ? 'קטע לימוד' : '', `${stations.length} תחנות (${stations.map((s) => s.kind).join(', ')}) עם ${retestItemCount(proc.retest)} פריטים`];
  log(proc, 'content', `נכתבו ${parts.filter(Boolean).join(' ו-')}${proc.round > 1 ? ` (סבב ${proc.round})` : ''}`);
  const note = reviewNote(reviewed);
  if (note) log(proc, 'content_check', note);
}

export async function buildRetestActivity(proc: ProcessDoc, test: Pick<IActivity, 'name' | 'createdByEmail' | 'organizationId'>): Promise<{ activityId: string; activityCode: string; gameId: string; gameIds: string[]; stationIds: string[] }> {
  const refresh = isRefreshQuiz(proc);
  const names = textsFor(proc.language).names;
  const label = refresh ? names.refresh : names.retest;
  const roundSuffix = !refresh && proc.round > 1 ? ` (${names.round} ${proc.round})` : '';
  const name = `${test.name} - ${label}${roundSuffix}`.slice(0, 100);
  const gameIds: string[] = [];
  const stationIds: string[] = [];
  const items: { type: 'game' | 'station'; ref: Types.ObjectId }[] = [];
  let secondsPerQuestion: number | undefined;
  const removeCreated = () => Promise.all([
    gameIds.length && Game.deleteMany({ _id: { $in: gameIds } }),
    stationIds.length && Station.deleteMany({ _id: { $in: stationIds } }),
  ]).catch(() => undefined);
  try {
    for (const station of retestStationsOf(proc.retest)) {
      const format = STATION_FORMATS[station.kind];
      const settings = retestStationSettings(station);
      const doc = { name: (station.title.trim() || name).slice(0, 100), type: format.modelType, settings, createdByEmail: test.createdByEmail, tags: ['ai', LEARNING_RETEST_TAG] };
      if (format.docType === 'game') {
        const game = await Game.create(doc);
        gameIds.push(String(game._id));
        items.push({ type: 'game', ref: game._id });
        secondsPerQuestion ??= (settings.scoring as { timeLimitSeconds?: number } | undefined)?.timeLimitSeconds;
      } else {
        const created = await Station.create({ ...doc, description: '' });
        stationIds.push(String(created._id));
        items.push({ type: 'station', ref: created._id });
      }
    }
  } catch (err) {
    await removeCreated();
    throw err;
  }
  const customInstructions = retestInstructions({
    language: proc.language,
    questionCount: retestItems(proc.retest),
    topics: weakTopics(proc.topics),
    secondsPerQuestion,
    passMark: proc.settings.passMark,
    refresh,
  });
  const theme = (await Activity.findById(proc.activityId, { 'module.theme': 1 }).lean())?.module?.theme;
  const activity = await Activity.create({
    name,
    status: 'live',
    loginFields: ['name'],
    connectionType: 'single',
    module: { type: 'story', items, popups: [], ...(theme && { theme }) },
    createdByEmail: test.createdByEmail,
    organizationId: test.organizationId,
    learningRetestOf: proc._id,
    customInstructions,
    ...(proc.language !== DEFAULT_LANG && { languages: [proc.language], defaultLanguage: proc.language }),
  }).catch(async (err: unknown) => {
    await removeCreated();
    throw err;
  });
  return { activityId: String(activity._id), activityCode: activity.code, gameId: gameIds[0], gameIds, stationIds };
}

async function scheduleContent(proc: ProcessDoc, test: Pick<IActivity, 'name' | 'createdByEmail' | 'organizationId'>, now = new Date()): Promise<void> {
  if (!proc.retest.activityId) {
    const built = await buildRetestActivity(proc, test);
    proc.retest = { ...proc.retest, ...built };
  }
  proc.retest = { ...proc.retest, scheduledAt: proc.lesson ? retestSendAt(now, proc.settings) : now };
  proc.markModified('retest');
  proc.status = 'scheduled';
  log(proc, 'schedule', proc.lesson ? `המבחן החוזר מתוזמן ל${proc.retest.scheduledAt ? formatDate(new Date(proc.retest.scheduledAt), 'he') : ''}` : 'מבחן הרענון מוכן לשליחה');
}

async function deliver(proc: ProcessDoc, employee: IEmployee, message: OutgoingMessage, testOpens: boolean): Promise<{ delivered: boolean; errors: string[] }> {
  const channels = learningChannelsOf(proc.settings.channel, employee, testOpens);
  if (channels.length === 0 && (employee.username || (!testOpens && employee.phone))) return { delivered: true, errors: [] };
  const errors: string[] = [];
  let delivered = false;
  for (const channel of channels) {
    if (channel === 'email') {
      const result = await sendEmail({ to: [employee.email as string], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
      if (result.success) delivered = true;
      else errors.push(`email: ${result.error}`);
    } else if (channel === 'whatsapp') {
      const result = await sendWhatsApp(employee.phone as string, message.sms);
      if (result.success) delivered = true;
      else errors.push(`whatsapp: ${result.error}`);
    } else {
      const result = await getSmsProvider().send(employee.phone as string, message.sms);
      if (result.success) delivered = true;
      else errors.push(`sms: ${result.error}`);
    }
  }
  if (!delivered && channels.includes('whatsapp') && employee.email) {
    const result = await sendEmail({ to: [employee.email], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
    if (result.success) delivered = true;
    else errors.push(`email fallback: ${result.error}`);
  }
  if (channels.length === 0) errors.push('no channel');
  return { delivered, errors };
}

async function afterFailedSend(proc: ProcessDoc, errors: string[], now: Date): Promise<void> {
  proc.sendFailures += 1;
  proc.sendRetryAt = new Date(now.getTime() + sendRetryDelayMs(proc.sendFailures));
  proc.lastError = errors.join('; ');
  log(proc, 'send_failed', proc.lastError);
  if (proc.sendFailures >= MAX_SEND_FAILURES) return fail(proc, 'send_failed');
  await release(proc);
}

async function contextOf(proc: ProcessDoc): Promise<{ employee: EmployeeDoc; activity: IActivity } | null> {
  const [employee, activity] = await Promise.all([Employee.findById(proc.employeeId), Activity.findById(proc.activityId).lean()]);
  return employee && activity ? { employee, activity } : null;
}

async function deferForQuietHours(proc: ProcessDoc, now: Date, defer: (at: Date) => void): Promise<boolean> {
  if (!isQuietTime(now)) return false;
  const at = nextSendTime(now);
  defer(at);
  log(proc, 'quiet_hours', `לא שולחים לעובדים בלילה ובשבת, ההודעה תצא ב-${formatDate(at, 'he')}`);
  await release(proc);
  return true;
}

export async function sendLesson(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: 'scheduled', lessonSentAt: null, ...sendDue(now) }, now);
  if (!proc) return;
  const context = await contextOf(proc);
  if (!context) return fail(proc, 'no_contact', false);
  if (context.employee.disabledAt) return cancelForDisabledWorker(proc, now);
  if (await deferForQuietHours(proc, now, (at) => { proc.sendRetryAt = at; })) return;
  if (!proc.lesson) return sendQuiz(proc, context, now);
  const words = await localWords(proc, context.activity.name);
  const message = lessonMessage({
    language: proc.language,
    name: context.employee.name,
    testName: words.testName,
    topics: words.topics,
    daysUntilRetest: proc.settings.daysUntilRetest,
    hoursUntilRetest: proc.settings.hoursUntilRetest,
    link: `${await freshAreaLink(context.employee, now)}/lesson/${proc._id}`,
    round: proc.round,
    afterRefresh: proc.kind === 'refresh' && proc.round === 1,
  });
  const { delivered, errors } = await deliver(proc, context.employee, message, false);
  if (!delivered) return afterFailedSend(proc, errors, now);
  proc.lessonSentAt = now;
  proc.retest = { ...proc.retest, scheduledAt: retestSendAt(now, proc.settings) };
  proc.markModified('retest');
  proc.status = 'lesson_sent';
  proc.sendFailures = 0;
  log(proc, 'lesson_sent', errors.length ? `נשלח, חלק מהערוצים נכשלו: ${errors.join('; ')}` : 'קטע הלימוד נשלח');
  await release(proc);
}

async function sendQuiz(proc: ProcessDoc, context: { employee: EmployeeDoc; activity: IActivity }, now: Date): Promise<void> {
  const dueAt = retestDueAt(now, proc.settings);
  const words = await localWords(proc, context.activity.name);
  const message = refreshMessage({
    language: proc.language,
    name: context.employee.name,
    testName: words.testName,
    topics: words.topics,
    questionCount: retestItems(proc.retest),
    dueAt,
    link: await freshAreaLink(context.employee, now),
    reminder: false,
  });
  const { delivered, errors } = await deliver(proc, context.employee, message, true);
  if (!delivered) return afterFailedSend(proc, errors, now);
  proc.retest = { ...proc.retest, sentAt: now, dueAt };
  proc.markModified('retest');
  proc.status = 'retest_sent';
  proc.sendFailures = 0;
  log(proc, 'retest_sent', `מבחן הרענון נשלח, אפשר לבצע עד ${formatDate(dueAt, 'he')}`);
  await release(proc);
}

export async function sendRetest(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: 'lesson_sent', 'retest.scheduledAt': { $lte: now }, ...sendDue(now) }, now);
  if (!proc) return;
  const context = await contextOf(proc);
  if (!context) return fail(proc, 'no_contact', false);
  if (context.employee.disabledAt) return cancelForDisabledWorker(proc, now);
  const deferRetest = (at: Date) => {
    proc.retest = { ...proc.retest, scheduledAt: at };
    proc.markModified('retest');
  };
  if (await deferForQuietHours(proc, now, deferRetest)) return;
  const dueAt = retestDueAt(now, proc.settings);
  const words = await localWords(proc, context.activity.name);
  const message = retestMessage({ language: proc.language, name: context.employee.name, topics: words.topics, dueAt, link: await freshAreaLink(context.employee, now), reminder: false, lessonRead: Boolean(proc.lessonReadAt) });
  const { delivered, errors } = await deliver(proc, context.employee, message, true);
  if (!delivered) return afterFailedSend(proc, errors, now);
  proc.retest = { ...proc.retest, sentAt: now, dueAt };
  proc.markModified('retest');
  proc.status = 'retest_sent';
  proc.sendFailures = 0;
  log(proc, 'retest_sent', `המבחן החוזר נשלח, אפשר לבצע עד ${formatDate(dueAt, 'he')}`);
  await release(proc);
}

export async function sendReminder(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: 'retest_sent', 'retest.reminderSentAt': null, 'retest.reportId': null }, now);
  if (!proc) return;
  const dueAt = proc.retest.dueAt ? new Date(proc.retest.dueAt) : null;
  const sentAt = proc.retest.sentAt ? new Date(proc.retest.sentAt) : null;
  const remindAt = dueAt ? reminderSendAt(dueAt, proc.settings, sentAt) : null;
  if (!dueAt || !remindAt || remindAt > now || dueAt <= now || isQuietTime(now)) return release(proc);
  const context = await contextOf(proc);
  if (!context) return release(proc);
  if (context.employee.disabledAt) return cancelForDisabledWorker(proc, now);
  const link = await freshAreaLink(context.employee, now);
  const words = await localWords(proc, context.activity.name);
  const message = isRefreshQuiz(proc)
    ? refreshMessage({ language: proc.language, name: context.employee.name, testName: words.testName, topics: words.topics, questionCount: retestItems(proc.retest), dueAt, link, reminder: true })
    : retestMessage({ language: proc.language, name: context.employee.name, topics: words.topics, dueAt, link, reminder: true, lessonRead: Boolean(proc.lessonReadAt) });
  const { delivered, errors } = await deliver(proc, context.employee, message, false);
  if (!delivered) {
    log(proc, 'reminder_failed', errors.join('; '));
    return release(proc);
  }
  await LearningProcess.updateOne({ _id: proc._id }, { $set: { 'retest.reminderSentAt': now } });
  log(proc, 'reminder', 'נשלחה תזכורת');
  await release(proc);
}

export async function expireRetest(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: 'retest_sent', 'retest.reportId': null, ...expiryDue(now) }, now);
  if (!proc) return;
  const message = isRefreshQuiz(proc) ? 'מבחן הרענון לא בוצע בזמן' : 'המבחן החוזר לא בוצע בזמן';
  const expired = await LearningProcess.findOneAndUpdate(
    { _id: proc._id, status: 'retest_sent', 'retest.reportId': { $exists: false } },
    { $set: { status: 'no_response', closedAt: now }, $unset: { lockedUntil: 1 }, $push: { log: { at: new Date(), step: 'expired', message } } },
    { returnDocument: 'after' },
  );
  if (!expired) {
    await LearningProcess.updateOne({ _id: proc._id }, { $unset: { lockedUntil: 1 } });
    return;
  }
  emit(expired, 'no_response');
  await notifyContact(String(proc._id));
}

export function retestAnswers(itemResults: unknown, games: Map<string, GameForGrading>, docs: Map<string, ScoredItem>): GradedAnswer[] {
  return [...collectAnswers(itemResults, games), ...scoredItemAnswers(itemResults, docs)];
}

export function gradedRetestItems(games: Map<string, GameForGrading>, docs: Map<string, ScoredItem>): number {
  const answerGames = [...games].filter(([, game]) => ANSWER_GAME_TYPES.includes(game.type)).map(([id]) => id);
  const scoredItems = [...docs].filter(([, doc]) => SCORE_GRADED_KINDS.includes(doc.kind)).map(([id]) => id);
  return new Set([...answerGames, ...scoredItems]).size;
}

export async function evaluateRetest(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: 'retest_sent', 'retest.reportId': { $exists: true }, 'retest.finishedAt': null, 'retest.evaluateAfter': { $lte: now } }, now);
  if (!proc) return;
  if (await workerDisabled(proc.employeeId)) return cancelForDisabledWorker(proc, now);
  const report = await Report.findById(proc.retest.reportId).lean();
  const gameIds = retestGameIds(proc.retest);
  const games = await loadGames(gameIds);
  const docs = retestDocsOf(proc.retest, gameIds);
  const answers = retestAnswers((report?.data as { itemResults?: unknown })?.itemResults, games, docs);
  const answeredGames = new Set(answers.map((a) => a.gameId)).size;
  const expectedGames = gradedRetestItems(games, docs);
  const finishedAt = report?.sessionCompletedAt ? new Date(report.sessionCompletedAt).getTime() : 0;
  if (answeredGames < expectedGames && Date.now() - finishedAt < LATE_RESULT_WINDOW_MS) {
    proc.retest = { ...proc.retest, evaluateAfter: new Date(now.getTime() + RECHECK_MS) };
    proc.markModified('retest');
    log(proc, 'retest_wait', `ממתין לתשובות: ${answeredGames} מתוך ${expectedGames} תחנות`);
    await release(proc);
    scheduleEvaluation(String(proc._id), RECHECK_MS);
    return;
  }
  const score = scoreOf(answers);
  const passed = passes(score.correct, score.total, proc.settings.passMark);
  const quiz = isRefreshQuiz(proc);
  proc.retest = { ...proc.retest, score: score.percent, topics: topicScores(answers, proc.settings.passMark), finishedAt: now };
  proc.markModified('retest');
  if (quiz) {
    proc.firstScore = score.percent;
    proc.answeredCount = score.total;
  }
  if (proc.employeeId && proc.retest.topics?.length) {
    await recordTopics({
      organizationId: proc.organizationId,
      employeeId: proc.employeeId,
      activityId: proc.activityId,
      processId: proc._id,
      source: quiz ? 'refresh' : 'retest',
      at: report?.sessionCompletedAt ? new Date(report.sessionCompletedAt) : now,
      keyBase: `r:${proc.retest.reportId}`,
      topics: proc.retest.topics,
    });
  }
  const label = quiz ? 'במבחן הרענון' : 'במבחן החוזר';
  log(proc, 'retest_done', `${passed ? 'עבר' : 'נכשל'} ${label}: ${score.percent}%`);
  if (passed) {
    proc.status = 'passed';
    proc.closedAt = now;
    await release(proc);
    emit(proc, 'passed');
    return;
  }
  if (quiz || proc.round < settingsOf(proc).rounds) {
    await startNextRound(proc, 'failed', now);
    return;
  }
  proc.status = 'failed_again';
  proc.closedAt = now;
  await release(proc);
  emit(proc, 'failed_again');
  await notifyContact(String(proc._id));
}

function archiveRound(proc: ProcessDoc, outcome: RoundRecord['outcome'], now: Date): RoundRecord {
  const retest = proc.retest ?? { questions: [] };
  return {
    round: proc.round,
    topics: proc.topics,
    ...(proc.lesson && { lessonTitle: proc.lesson.title, lessonText: proc.lesson.text }),
    ...(proc.lessonSentAt && { lessonSentAt: proc.lessonSentAt }),
    ...(proc.lessonOpenedAt && { lessonOpenedAt: proc.lessonOpenedAt }),
    ...(proc.lessonReadAt && { lessonReadAt: proc.lessonReadAt }),
    retest: {
      ...(retest.score !== undefined && { score: retest.score }),
      ...(retest.topics && { topics: retest.topics }),
      ...(retest.sentAt && { sentAt: retest.sentAt }),
      ...(retest.dueAt && { dueAt: retest.dueAt }),
      ...(retest.finishedAt && { finishedAt: retest.finishedAt }),
      ...(retest.activityId && { activityId: retest.activityId }),
      gameIds: retestGameIds(retest),
      ...(retest.stationIds?.length && { stationIds: retest.stationIds }),
      itemCount: retestItems(retest),
      itemTexts: retestStationsOf(retest).flatMap(stationItemTexts),
    },
    ...(proc.packageId && { packageId: String(proc.packageId) }),
    outcome,
    closedAt: now,
  };
}

async function startNextRound(proc: ProcessDoc, outcome: RoundRecord['outcome'], now: Date): Promise<void> {
  const archived = archiveRound(proc, outcome, now);
  proc.rounds = [...(proc.rounds ?? []), archived];
  proc.markModified('rounds');
  if (outcome === 'failed') {
    proc.topics = nextRoundTopics(proc.retest.topics ?? [], proc.topics);
    proc.markModified('topics');
  }
  proc.round = (proc.round ?? 1) + 1;
  proc.lesson = null;
  proc.lessonSentAt = undefined;
  proc.lessonOpenedAt = undefined;
  proc.lessonReadAt = undefined;
  proc.retest = { questions: [] };
  proc.packageId = undefined;
  proc.markModified('lesson');
  proc.markModified('retest');
  proc.approvedAt = undefined;
  proc.approvedByEmail = undefined;
  proc.closedAt = undefined;
  proc.contactNotifiedAt = undefined;
  proc.contactSkippedAt = undefined;
  proc.sendFailures = 0;
  proc.aiFailures = 0;
  proc.lastError = undefined;
  proc.status = 'pending';
  proc.analyzeAfter = now;
  log(proc, 'round', `סבב ${proc.round} מתחיל: ${weakTopics(proc.topics).join(', ')}`);
  await release(proc);
  emit(proc, 'round_started');
  scheduleAnalysis(String(proc._id), 0);
}

export async function startExtraRound(processId: string, byEmail: string, now = new Date()): Promise<ILearningProcess> {
  const proc = await claim({ _id: processId, status: { $in: ['failed_again', 'no_response'] } }, now);
  if (!proc) {
    const busy = await LearningProcess.exists({ _id: processId, status: { $in: ['failed_again', 'no_response'] } });
    throw new LearningActionError(busy ? 'busy' : 'not_available');
  }
  log(proc, 'manual_round', `סבב נוסף הופעל על ידי ${byEmail}`);
  await startNextRound(proc, proc.status === 'no_response' ? 'no_response' : 'failed', now);
  return (await LearningProcess.findById(processId).lean()) as ILearningProcess;
}

type ContactSource = Pick<IOrganization, 'contactEmail' | 'sites'>;

export function contactAddresses(proc: Pick<ILearningProcess, 'settings'>, activity: Pick<IActivity, 'managerEmail'>, organization: ContactSource | null | undefined, siteId?: Types.ObjectId | null): string[] {
  const chosen = proc.settings.contactEmail;
  if (chosen && chosen !== organization?.contactEmail) return [chosen];
  const site = siteContactEmails(organization, siteId);
  if (site.length > 0) return site;
  const manager = activity.managerEmail?.trim().toLowerCase();
  if (manager) return [manager];
  return organization?.contactEmail ? [organization.contactEmail] : [];
}

export async function notifyContact(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: { $in: ['failed_again', 'no_response'] }, contactNotifiedAt: null, contactSkippedAt: null }, now);
  if (!proc) return;
  const context = await contextOf(proc);
  if (!context) return release(proc);
  if (context.employee.disabledAt) return skipContact(proc, now, 'העובד הושבת, ולכן לא נשלחה עליו הודעה לאיש הקשר');
  const organization = await Organization.findById(proc.organizationId).lean();
  const to = contactAddresses(proc, context.activity, organization, context.employee.siteId);
  if (to.length === 0) return skipContact(proc, now, 'לאתר של העובד, לחברה ולמבחן אין מייל של איש קשר, ולכן ההודעה על העובד לא נשלחה לאף אחד');
  const stillWeak = proc.status === 'failed_again' ? weakTopics(proc.retest.topics) : weakTopics(proc.topics);
  const message = contactMessage({
    employeeName: context.employee.name,
    employeeContact: context.employee.email || context.employee.phone || '',
    testName: context.activity.name,
    firstScore: proc.firstScore ?? 0,
    retestScore: proc.retest.score,
    passMark: proc.settings.passMark,
    lessonOpened: Boolean(proc.lessonOpenedAt),
    retestDone: proc.status === 'failed_again',
    dueAt: proc.retest.dueAt ? new Date(proc.retest.dueAt) : undefined,
    weakTopics: stillWeak,
    reportLink: learningReportLink(String(proc.activityId)),
    rounds: Math.max(1, proc.round ?? 1),
    refresh: proc.kind === 'refresh',
    language: emailLanguageOf(organization),
  });
  const result = await sendEmail({ to, subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
  if (!result.success) {
    log(proc, 'contact_failed', result.error ?? '');
    return release(proc);
  }
  proc.contactNotifiedAt = now;
  log(proc, 'contact', 'נשלחה הודעה לאיש הקשר');
  await release(proc);
}

async function skipContact(proc: ProcessDoc, now: Date, reason: string): Promise<void> {
  proc.contactSkippedAt = now;
  log(proc, 'contact_skipped', reason);
  await release(proc);
}

async function notifyAdmin(proc: ProcessDoc, reason: string): Promise<void> {
  try {
    const [activity, report, employee] = await Promise.all([
      Activity.findById(proc.activityId, { name: 1 }).lean(),
      proc.reportId ? Report.findById(proc.reportId, { participantName: 1 }).lean() : null,
      proc.employeeId ? Employee.findById(proc.employeeId, { name: 1 }).lean() : null,
    ]);
    const message = adminErrorMessage({ employeeName: report?.participantName ?? employee?.name ?? '', testName: activity?.name ?? '', reason, reportLink: learningReportLink(String(proc.activityId)) });
    const result = await sendEmail({ to: [ADMIN_EMAIL], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
    if (result.success) await LearningProcess.updateOne({ _id: proc._id }, { $set: { adminNotifiedAt: new Date() } });
  } catch (err) {
    console.error('[learning] admin notification failed', String(proc._id), err);
  }
}

export function sanitizeLessonMedia(raw: unknown): LessonMedia[] | null {
  if (!Array.isArray(raw)) return null;
  const media: LessonMedia[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const url = typeof item.url === 'string' ? item.url.trim() : '';
    if (!MEDIA_URL.test(url) || url.length > 1000) continue;
    const caption = typeof item.caption === 'string' ? item.caption.trim().slice(0, 140) : '';
    const topic = typeof item.topic === 'string' ? item.topic.trim().slice(0, 80) : '';
    media.push({ kind: item.kind === 'video' ? 'video' : 'image', url, ...(caption && { caption }), ...(topic && { topic }) });
    if (media.length >= MAX_LESSON_MEDIA) break;
  }
  return media;
}

export async function approveProcess(processId: string, byEmail: string, edits: { title?: unknown; text?: unknown; media?: unknown } = {}): Promise<ILearningProcess> {
  const proc = await claim({ _id: processId, status: 'awaiting_approval' });
  if (!proc) throw new LearningActionError('not_available');
  const activity = await Activity.findById(proc.activityId).lean();
  if (!activity || (!proc.lesson && !isRefreshQuiz(proc))) {
    await release(proc);
    throw new LearningActionError('not_found');
  }
  try {
    await scheduleContent(proc, activity);
  } catch (err) {
    await LearningProcess.updateOne({ _id: proc._id }, { $unset: { lockedUntil: 1 } });
    throw err;
  }
  if (proc.lesson) {
    const title = typeof edits.title === 'string' ? edits.title.trim().slice(0, 200) : '';
    const text = typeof edits.text === 'string' ? edits.text.trim().slice(0, 6000) : '';
    const media = sanitizeLessonMedia(edits.media);
    proc.lesson = { ...proc.lesson, ...(title && { title }), ...(text && { text }), ...(media && { media }) };
    proc.markModified('lesson');
  }
  proc.approvedAt = new Date();
  proc.approvedByEmail = byEmail;
  log(proc, 'approved', `אושר על ידי ${byEmail}`);
  await release(proc);
  await sendLesson(String(proc._id));
  return (await LearningProcess.findById(processId).lean()) as ILearningProcess;
}

export async function cancelProcess(processId: string, byEmail: string): Promise<ILearningProcess> {
  const closable: LearningStatus[] = [...OPEN_STATUSES, 'error'];
  const now = new Date();
  const proc = await LearningProcess.findOneAndUpdate(
    { _id: processId, status: { $in: closable }, $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] },
    { $set: { status: 'cancelled', cancelledAt: now, cancelledByEmail: byEmail, closedAt: now }, $push: { log: { at: now, step: 'cancelled', message: `בוטל על ידי ${byEmail}` } } },
    { returnDocument: 'after' },
  ).lean();
  if (proc) return proc as ILearningProcess;
  const busy = await LearningProcess.exists({ _id: processId, status: { $in: closable } });
  throw new LearningActionError(busy ? 'busy' : 'not_available');
}

export function resumeStatusOf(proc: Pick<ILearningProcess, 'lessonSentAt' | 'retest'>): LearningStatus | null {
  if (proc.retest?.sentAt) return null;
  if (proc.lessonSentAt) return 'lesson_sent';
  return proc.retest?.scheduledAt ? 'scheduled' : 'pending';
}

export async function retryProcess(processId: string, byEmail: string): Promise<ILearningProcess> {
  const now = new Date();
  const proc = await claim({ _id: processId, status: 'error' }, now);
  if (!proc) {
    const busy = await LearningProcess.exists({ _id: processId, status: 'error' });
    throw new LearningActionError(busy ? 'busy' : 'not_available');
  }
  const resumeAt = resumeStatusOf(proc);
  if (!resumeAt) {
    await release(proc);
    throw new LearningActionError('not_available');
  }
  const pastCostCap = proc.lastError === 'cost_cap';
  proc.status = resumeAt;
  proc.analyzeAfter = now;
  proc.sendFailures = 0;
  proc.sendRetryAt = undefined;
  proc.aiFailures = 0;
  if (pastCostCap) proc.costCapWaivedAt = now;
  proc.lastError = undefined;
  proc.closedAt = undefined;
  log(proc, 'retried', `הופעל מחדש על ידי ${byEmail}${pastCostCap ? ', מעבר לתקרת העלות של ה-AI ל-24 השעות הקרובות' : ''}`);
  await release(proc);
  if (resumeAt === 'pending') queueAnalysis(processId);
  else if (resumeAt === 'scheduled') await sendLesson(processId);
  else await sendRetest(processId);
  return (await LearningProcess.findById(processId).lean()) as ILearningProcess;
}

async function employeeByToken(token: string, now = new Date()): Promise<EmployeeDoc> {
  if (!token || token.length < 20) throw new LearningActionError('not_found');
  const employee = await Employee.findOne({ accessToken: token });
  if (!employee) throw new LearningActionError('not_found');
  if (employee.disabledAt || linkExpired(employee, now)) throw new LearningActionError('expired');
  return employee;
}

export function normalizedEmail(value: unknown): string | null {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 200 && EMAIL_PATTERN.test(email) ? email : null;
}

export async function sendPersonalLinks(rawEmail: unknown, now = new Date()): Promise<number> {
  const email = normalizedEmail(rawEmail);
  if (!email) throw new LearningActionError('invalid');
  const employees = await Employee.find({ email, disabledAt: null }).lean();
  let sent = 0;
  for (const employee of employees) {
    const processes = await LearningProcess.find({ employeeId: employee._id }, { status: 1, closedAt: 1 }).lean();
    if (!personalAreaOpen(processes, OPEN_STATUSES, now)) continue;
    const claimed = await Employee.findOneAndUpdate(
      { _id: employee._id, $or: [{ linkSentAt: null }, { linkSentAt: { $lt: new Date(now.getTime() - LINK_RESEND_GAP_MS) } }] },
      { $set: { linkSentAt: now } },
    );
    if (!claimed) continue;
    const message = personalLinkMessage({ language: employee.language, name: employee.name, link: await freshAreaLink(employee, now) });
    const result = await sendEmail({ to: [email], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
    if (result.success) {
      sent++;
      continue;
    }
    console.error('[learning] personal link email failed', String(employee._id), result.error);
    await Employee.updateOne({ _id: employee._id, linkSentAt: now }, { $unset: { linkSentAt: 1 } });
  }
  return sent;
}

export async function workerHome(token: string, now = new Date()): Promise<WorkerHome> {
  return workerHomeFor(await employeeByToken(token), now, true);
}

export async function setLanguageByToken(token: string, language: WorkerLanguage): Promise<void> {
  const employee = await employeeByToken(token);
  await setWorkerLanguage(employee._id, language);
}

export async function employeeForWorker(employeeId: string, organizationId: string): Promise<EmployeeDoc> {
  const employee = await Employee.findOne({ _id: employeeId, organizationId });
  if (!employee) throw new LearningActionError('not_found');
  return employee;
}

export async function workerHomeFor(employee: EmployeeDoc, now = new Date(), linkOnly = false): Promise<WorkerHome> {
  const processes = await LearningProcess.find({ employeeId: employee._id }).sort({ createdAt: -1 }).lean();
  if (linkOnly && !personalAreaOpen(processes, OPEN_STATUSES, now)) throw new LearningActionError('expired');
  const current = pickCurrent(processes, now);
  const activities = await Activity.find({ _id: { $in: processes.map((p) => p.activityId) } }, { name: 1, managerEmail: 1, module: 1 }).lean();
  const organization = await Organization.findById(employee.organizationId, { name: 1, contactEmail: 1, sites: 1, activityTheme: 1, weeklyPlan: 1, weeklyPlans: 1, learning: 1 }).lean();
  const weekly = await weeklyForWorker(employee);
  const nameOf = await namesIn(employee.language, [organization?.name, ...activities.map((a) => a.name), ...weekly.map((item) => item.name), ...topicNamesOf(current)]);
  const testNames = new Map(activities.map((a) => [String(a._id), nameOf(a.name)]));
  const activity = current ? activities.find((a) => String(a._id) === String(current.activityId)) : undefined;
  const theme = await themeOf(activity?.module?.theme);
  const contactEmail = current && activity ? contactAddresses(current, activity, organization, employee.siteId)[0] ?? '' : '';
  const view = current ? processView(current, testNames.get(String(current.activityId)) ?? '', theme, contactEmail, now) : null;
  return {
    name: employee.name,
    language: employee.language,
    languages: [...new Set([employee.language, ...(organization ? planLanguagesFor(organization, employee) : [])])].filter(isWorkerLanguage),
    organization: organization ? nameOf(organization.name) : null,
    current: view && { ...view, topics: localTopics(view.topics, nameOf) },
    history: historyOf(processes, current ? String(current._id) : null, testNames),
    weekly: weekly.map((item) => ({ ...item, name: nameOf(item.name) })),
    nextWeekly: await nextWeeklyFor(employee, now),
    companyMap: await mapDesignOf(organization?.activityTheme),
  };
}

export async function startWeeklySession(token: string, weeklyId: string, lang?: string) {
  return weeklySessionFor(await employeeByToken(token), weeklyId, lang);
}

export async function personalLesson(token: string, processId: string, now = new Date()) {
  return lessonFor(await employeeByToken(token), processId, now);
}

export async function lessonFor(employee: EmployeeDoc, processId: string, now = new Date()) {
  if (!Types.ObjectId.isValid(processId)) throw new LearningActionError('not_found');
  const proc = await LearningProcess.findOne({ _id: processId, employeeId: employee._id }).lean();
  if (!proc || !proc.lesson || !proc.lessonSentAt || proc.status === 'cancelled') throw new LearningActionError('not_found');
  if (!proc.lessonOpenedAt) await LearningProcess.updateOne({ _id: proc._id, lessonOpenedAt: null }, { $set: { lessonOpenedAt: now } });
  const [activity, organization] = await Promise.all([
    Activity.findById(proc.activityId, { name: 1, module: 1 }).lean(),
    Organization.findById(employee.organizationId, { name: 1 }).lean(),
  ]);
  const lesson = proc.lesson;
  const nameOf = await namesIn(employee.language, [activity?.name, organization?.name, ...topicNamesOf(proc), lesson.title, lesson.text, ...(lesson.keyPoints ?? [])], READ_WAIT_MS);
  const view = lessonView(proc, {
    name: employee.name,
    language: employee.language,
    testName: nameOf(activity?.name ?? ''),
    organization: organization ? nameOf(organization.name) : null,
    theme: await themeOf(activity?.module?.theme),
    now,
  });
  return { ...view, title: nameOf(view.title), text: nameOf(view.text), keyPoints: view.keyPoints.map(nameOf), weakTopics: localTopics(view.weakTopics, nameOf) };
}

export async function markLessonRead(employee: EmployeeDoc, processId: string, now = new Date()): Promise<{ read: true }> {
  if (!Types.ObjectId.isValid(processId)) throw new LearningActionError('not_found');
  const proc = await LearningProcess.findOne({ _id: processId, employeeId: employee._id }, { lessonSentAt: 1, lessonOpenedAt: 1, lessonReadAt: 1, status: 1 }).lean();
  if (!proc || !proc.lessonSentAt || proc.status === 'cancelled') throw new LearningActionError('not_found');
  if (!proc.lessonReadAt) {
    await LearningProcess.updateOne({ _id: proc._id, lessonReadAt: null }, { $set: { lessonReadAt: now, ...(!proc.lessonOpenedAt && { lessonOpenedAt: now }) } });
  }
  return { read: true };
}

export async function personalLessonRead(token: string, processId: string) {
  return markLessonRead(await employeeByToken(token), processId);
}

export async function personalResult(token: string, processId: string) {
  return resultFor(await employeeByToken(token), processId);
}

export async function resultFor(employee: EmployeeDoc, processId: string) {
  if (!Types.ObjectId.isValid(processId)) throw new LearningActionError('not_found');
  const proc = await LearningProcess.findOne({ _id: processId, employeeId: employee._id }).lean();
  if (!proc) throw new LearningActionError('not_found');
  const activity = await Activity.findById(proc.activityId, { name: 1, module: 1 }).lean();
  const nameOf = await namesIn(employee.language, [activity?.name, ...topicNamesOf(proc)]);
  const view = resultView(proc, { name: employee.name, language: employee.language, testName: nameOf(activity?.name ?? ''), theme: await themeOf(activity?.module?.theme) });
  if (!view) throw new LearningActionError('not_found');
  return { ...view, topics: localTopics(view.topics, nameOf) };
}

async function themeOf(themeId: string | undefined): Promise<WorkerTheme | null> {
  if (!themeId || !Types.ObjectId.isValid(themeId)) return null;
  const customTheme = await CustomTheme.findById(themeId, { mainColor: 1 }).lean();
  return customTheme?.mainColor ? { mainColor: customTheme.mainColor } : null;
}

export async function startRetestSession(token: string, processId: string, lang?: string, now = new Date()) {
  return retestSessionFor(await employeeByToken(token), processId, lang, now);
}

export async function retestSessionFor(employee: EmployeeDoc, processId: string, lang?: string, now = new Date()) {
  if (!Types.ObjectId.isValid(processId)) throw new LearningActionError('not_found');
  if (employee.disabledAt) throw new LearningActionError('not_available');
  const proc = await LearningProcess.findOne({ _id: processId, employeeId: employee._id }).lean();
  if (!proc || !proc.retest?.activityId) throw new LearningActionError('not_found');
  if (proc.retest.reportId || proc.retest.finishedAt) throw new LearningActionError('done');
  if (proc.status !== 'retest_sent') throw new LearningActionError('not_available');
  if (proc.lesson && !proc.lessonReadAt) throw new LearningActionError('lesson_first');
  const closesAt = retestClosesAt(proc.retest);
  if (!closesAt || closesAt <= now) throw new LearningActionError('expired');
  const activity = await Activity.findById(proc.retest.activityId);
  if (!activity) throw new LearningActionError('not_found');
  if (await Report.exists({ activityId: activity._id, completionStatus: 'completed' })) throw new LearningActionError('done');
  await markRetestStarted(proc._id, now);
  return createParticipantSession(activity, {
    activityCode: activity.code,
    displayName: employee.name,
    ...(employee.email && { email: employee.email }),
    ...(employee.phone && { phoneNumber: employee.phone }),
    employeeId: employee._id,
    lang: lang ?? proc.language,
  });
}

function testTopicsOf(games: Map<string, GameForGrading>): string[] {
  const topics: string[] = [];
  for (const game of games.values()) {
    const key = game.type === 'trueFalse' ? 'statements' : game.type === 'trashSort' ? 'items' : 'questions';
    for (const item of list(game.settings[key])) {
      if (typeof item.topic === 'string' && item.topic.trim()) topics.push(item.topic.trim());
    }
  }
  return topics;
}

export async function scheduleRefreshes(now = new Date()): Promise<number> {
  const tests = await Activity.find(
    { 'learning.enabled': true, 'learning.refresh.enabled': true, learningRetestOf: { $exists: false } },
    { name: 1, learning: 1, organizationId: 1, connectionType: 1, loginFields: 1, module: 1 },
  ).lean();
  let created = 0;
  for (const test of tests) {
    const settings = sanitizeLearningSettings(test.learning);
    if (!settings.enabled || !settings.refresh.enabled || learningBlockers(test).length > 0 || !test.organizationId) continue;
    const cutoff = new Date(now.getTime() - settings.refresh.afterDays * DAY_MS);
    const latest = await LearningProcess.aggregate<{ _id: Types.ObjectId; id: Types.ObjectId; status: LearningStatus; kind?: string; closedAt?: Date }>([
      { $match: { activityId: test._id, employeeId: { $type: 'objectId' } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$employeeId', id: { $first: '$_id' }, status: { $first: '$status' }, kind: { $first: '$kind' }, closedAt: { $first: '$closedAt' } } },
      { $match: { closedAt: { $lte: cutoff }, $or: [{ status: { $in: ['passed', 'passed_first'] } }, { kind: 'refresh', status: { $in: ['error', 'cancelled', 'no_response'] } }] } },
    ]);
    if (latest.length === 0) continue;
    const gameTopics = testTopicsOf(await loadGames(testGameRefs(test)));
    let createdForTest = 0;
    for (const row of latest) {
      if (createdForTest >= MAX_REFRESHES_PER_TEST) break;
      if (!refreshDue(row, settings.refresh.afterDays, now)) continue;
      const employee = await Employee.findOne({ _id: row._id, organizationId: test.organizationId, disabledAt: null }, { language: 1, email: 1, phone: 1, username: 1 }).lean();
      if (!employee || (!employee.email && !employee.phone && !employee.username)) continue;
      const earlier = await LearningProcess.find({ activityId: test._id, employeeId: employee._id }, { topics: 1 }).lean();
      const candidates = [...gameTopics, ...earlier.flatMap((p) => (p.topics ?? []).map((t) => t.topic))].filter((t) => !GENERAL_TOPICS.includes(t));
      const topics = refreshTopics(candidates, topicProfiles(await pointsFor(test.organizationId, employee._id), now), MAX_REFRESH_TOPICS);
      if (topics.length === 0) continue;
      try {
        const proc = await LearningProcess.create({
          organizationId: test.organizationId,
          activityId: test._id,
          employeeId: employee._id,
          kind: 'refresh',
          round: 0,
          refreshOf: row.id,
          status: 'pending',
          analyzeAfter: now,
          language: employee.language && isLanguage(employee.language) ? employee.language : DEFAULT_LANG,
          settings,
          topics: topics.map((topic) => ({ topic, correct: 0, total: 0, percent: 0, weak: true })),
          log: [{ at: now, step: 'refresh', message: `מבחן רענון על ${topics.join(', ')}` }],
        });
        created++;
        createdForTest++;
        emit(proc, 'refresh_started');
      } catch (err) {
        if (!isDuplicateKey(err)) throw err;
      }
    }
  }
  return created;
}

type SweepStep = (id: string, now: Date) => Promise<void>;

async function runStep(id: string, step: SweepStep, now: Date): Promise<void> {
  try {
    await step(id, now);
  } catch (err) {
    console.error('[learning] sweep step failed', id, err);
  }
}

async function each(filter: Record<string, unknown>, step: SweepStep, now: Date): Promise<number> {
  const rows = await LearningProcess.find(filter, { _id: 1 }).limit(SWEEP_BATCH).lean();
  for (const row of rows) await runStep(String(row._id), step, now);
  return rows.length;
}

export function afterDuePage(last: { dueAt: Date; id: Types.ObjectId }): Record<string, unknown> {
  return { $or: [{ 'retest.dueAt': { $gt: last.dueAt } }, { 'retest.dueAt': last.dueAt, _id: { $gt: last.id } }] };
}

async function eachByDueTime(filter: Record<string, unknown>, step: SweepStep, now: Date): Promise<number> {
  let handled = 0;
  let last: { dueAt: Date; id: Types.ObjectId } | null = null;
  for (;;) {
    const page: Record<string, unknown> = last ? { $and: [filter, afterDuePage(last)] } : filter;
    const rows: { _id: Types.ObjectId; retest?: { dueAt?: Date } }[] = await LearningProcess.find(page, { 'retest.dueAt': 1 }).sort({ 'retest.dueAt': 1, _id: 1 }).limit(SWEEP_BATCH).lean();
    for (const row of rows) await runStep(String(row._id), step, now);
    handled += rows.length;
    const tail = rows[rows.length - 1];
    if (rows.length < SWEEP_BATCH || !tail?.retest?.dueAt) return handled;
    last = { dueAt: new Date(tail.retest.dueAt), id: tail._id };
  }
}

const RETEST_CLOCK_MS = 60_000;

function sendDueLessons(now: Date): Promise<number> {
  return each({ status: 'scheduled', lessonSentAt: null, ...sendDue(now) }, sendLesson, now);
}

function sendDueRetests(now: Date): Promise<number> {
  return each({ status: 'lesson_sent', 'retest.scheduledAt': { $lte: now }, ...sendDue(now) }, sendRetest, now);
}

export function startRetestClock(): void {
  setInterval(onlyLeader(() => {
    const now = new Date();
    return sendDueLessons(now)
      .then(() => sendDueRetests(now))
      .catch((err) => console.error('[learning] retest clock failed', err));
  }), RETEST_CLOCK_MS).unref();
}

export async function runLearningSweep(now = new Date()): Promise<Record<string, number>> {
  await releaseStaleLocks(now);
  let refreshes = 0;
  try {
    refreshes = await scheduleRefreshes(now);
  } catch (err) {
    console.error('[learning] refresh scheduling failed', err);
  }
  return {
    refreshes,
    analyzed: await each({ status: 'pending', analyzeAfter: { $lte: now } }, analyzeProcess, now),
    lessons: await sendDueLessons(now),
    retests: await sendDueRetests(now),
    evaluated: await each({ status: 'retest_sent', 'retest.reportId': { $exists: true }, 'retest.finishedAt': null, 'retest.evaluateAfter': { $lte: now } }, evaluateRetest, now),
    reminders: await eachByDueTime(remindersDue(now), sendReminder, now),
    expired: await each({ status: 'retest_sent', 'retest.reportId': null, ...expiryDue(now) }, expireRetest, now),
    contacts: await each({ status: { $in: ['failed_again', 'no_response'] }, contactNotifiedAt: null, contactSkippedAt: null }, notifyContact, now),
  };
}

export async function removeLearningData(activityId: Types.ObjectId): Promise<void> {
  const processes = await LearningProcess.find({ activityId }, { retest: 1, rounds: 1 }).lean();
  const retestActivities = processes.flatMap((p) => [p.retest?.activityId, ...(p.rounds ?? []).map((r) => r.retest.activityId)]).filter((id): id is string => Boolean(id));
  const retestGames = processes.flatMap((p) => [...retestGameIds(p.retest), ...(p.rounds ?? []).flatMap((r) => r.retest.gameIds ?? [])]);
  const retestStations = processes.flatMap((p) => [...(p.retest?.stationIds ?? []), ...(p.rounds ?? []).flatMap((r) => r.retest.stationIds ?? [])]);
  await Promise.all([
    retestActivities.length && Report.deleteMany({ activityId: { $in: retestActivities } }),
    retestActivities.length && Activity.deleteMany({ _id: { $in: retestActivities }, learningRetestOf: { $exists: true } }),
    retestGames.length && Game.deleteMany({ _id: { $in: retestGames }, tags: LEARNING_RETEST_TAG }),
    retestStations.length && Station.deleteMany({ _id: { $in: retestStations }, tags: LEARNING_RETEST_TAG }),
    KnowledgeRecord.deleteMany({ activityId }),
    removeSharedContent(activityId),
  ]);
  await LearningProcess.deleteMany({ activityId });
}
