import crypto from 'node:crypto';
import { Types, type HydratedDocument } from 'mongoose';
import { ADMIN_EMAIL } from '../../config';
import { Activity, Employee, Game, LearningProcess, Organization, Report, bankKeyOf, type IActivity, type IEmployee, type ILearningProcess } from '../../models';
import { createParticipantSession } from '../../utils/participantAuth';
import { STATION_FORMATS } from '../aiAgent/stationFormats';
import { appBaseUrl, sendEmail } from '../email';
import { getSmsProvider } from '../sms/smsProvider';
import { classifyTopics, gatherMaterial, LearningError, writeLesson, writeRetest, type CostMeter, type OriginalQuestion } from './content';
import { answerKey, collectAnswers, passes, scoreOf, topicScores, withTopics, type GameForGrading } from './gaps';
import { adminErrorMessage, contactMessage, formatDate, lessonMessage, retestMessage, type OutgoingMessage } from './messages';
import { personalAreaOpen, reminderAt, retestDueAt, retestSendAt } from './schedule';
import { channelsFor, learningBlockers, sanitizeLearningSettings } from './settings';
import { ANSWER_GAME_TYPES, LATE_RESULT_WINDOW_MS, LEARNING_RETEST_TAG, OPEN_STATUSES, type LearningLanguage, type LearningStatus, type RetestQuestion, type TopicScore } from './types';

type ProcessDoc = HydratedDocument<ILearningProcess>;
type EmployeeDoc = HydratedDocument<IEmployee>;

export const ANALYZE_DELAY_MS = 30_000;
const RECHECK_MS = 2 * 60_000;
const LOCK_MS = 10 * 60_000;
const MAX_SEND_FAILURES = 5;
const SWEEP_BATCH = 100;
const RETEST_NAME: Record<LearningLanguage, string> = { he: 'מבחן חוזר', en: 'Retest' };
const GENERAL_TOPIC: Record<LearningLanguage, string> = { he: 'כללי', en: 'General' };

export class LearningActionError extends Error {
  constructor(readonly code: 'not_found' | 'not_available' | 'expired' | 'done' | 'invalid' | 'busy') {
    super(code);
  }
}

export function personalAreaLink(token: string): string {
  return `${appBaseUrl()}/learn/${token}`;
}

export function lessonLink(token: string, processId: string): string {
  return `${appBaseUrl()}/learn/${token}/lesson/${processId}`;
}

export function learningReportLink(activityId: string): string {
  return `${appBaseUrl()}/admin/dashboard?tab=statistics&activityId=${activityId}`;
}

function languageOf(lang: string | undefined): LearningLanguage {
  return lang === 'en' ? 'en' : 'he';
}

function log(proc: ProcessDoc, step: string, message: string): void {
  proc.log.push({ at: new Date(), step, message });
  proc.markModified('log');
}

function meterFor(proc: ProcessDoc): CostMeter {
  return { add: (usd) => { proc.costUsd += usd; } };
}

async function claim(filter: Record<string, unknown>, now = new Date()): Promise<ProcessDoc | null> {
  return LearningProcess.findOneAndUpdate(
    { $and: [filter, { $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] }] },
    { $set: { lockedUntil: new Date(now.getTime() + LOCK_MS) } },
    { returnDocument: 'after' },
  );
}

async function release(proc: ProcessDoc): Promise<void> {
  proc.lockedUntil = undefined;
  await proc.save();
}

function isDuplicateKey(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: number }).code === 11000);
}

export async function onReportCompleted(activity: IActivity, report: { _id: Types.ObjectId; email?: string; phoneNumber?: string; lang?: string; sessionCompletedAt?: Date }): Promise<void> {
  if (activity.learningRetestOf) {
    await markRetestFinished(activity.learningRetestOf, report);
    return;
  }
  const settings = activity.learning ? sanitizeLearningSettings(activity.learning) : null;
  if (!settings?.enabled || learningBlockers(activity).length > 0) return;
  if (report.email || report.phoneNumber) {
    const earlier = await Report.exists({
      activityId: activity._id,
      _id: { $ne: report._id },
      completionStatus: 'completed',
      sessionCompletedAt: { $lt: report.sessionCompletedAt ?? new Date() },
      ...(report.email ? { email: report.email } : { phoneNumber: report.phoneNumber }),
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

export function belongsToEmployee(report: { email?: string; phoneNumber?: string }, employee: { email?: string; phone?: string } | null): boolean {
  if (!employee) return false;
  const sameEmail = Boolean(employee.email && report.email && report.email.trim().toLowerCase() === employee.email);
  const samePhone = Boolean(employee.phone && report.phoneNumber && report.phoneNumber.trim() === employee.phone);
  return sameEmail || samePhone;
}

async function markRetestFinished(processId: Types.ObjectId, report: { _id: Types.ObjectId; email?: string; phoneNumber?: string }): Promise<void> {
  const proc = await LearningProcess.findOne({ _id: processId, status: 'retest_sent', 'retest.reportId': { $exists: false } }, { employeeId: 1 }).lean();
  if (!proc?.employeeId) return;
  const employee = await Employee.findById(proc.employeeId, { email: 1, phone: 1 }).lean();
  if (!belongsToEmployee(report, employee)) return;
  const evaluateAfter = new Date(Date.now() + ANALYZE_DELAY_MS);
  const result = await LearningProcess.updateOne(
    { _id: processId, status: 'retest_sent', 'retest.reportId': { $exists: false } },
    { $set: { 'retest.reportId': String(report._id), 'retest.evaluateAfter': evaluateAfter } },
  );
  if (result.modifiedCount === 0) return;
  setTimeout(() => {
    evaluateRetest(String(processId)).catch((err) => console.error('[learning] retest evaluation failed', String(processId), err));
  }, ANALYZE_DELAY_MS + 1000).unref();
}

async function loadGames(refs: unknown[]): Promise<Map<string, GameForGrading>> {
  const ids = refs.map(String).filter((id) => Types.ObjectId.isValid(id));
  const games = await Game.find({ _id: { $in: ids } }, { type: 1, settings: 1 }).lean();
  return new Map(games.map((g) => [String(g._id), { type: g.type, settings: (g.settings ?? {}) as Record<string, unknown> }]));
}

function testGameRefs(activity: IActivity): unknown[] {
  return (activity.module?.items ?? []).filter((item) => item.type === 'game').map((item) => item.ref);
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
        const yes = language === 'he' ? 'נכון' : 'True';
        const no = language === 'he' ? 'לא נכון' : 'False';
        questions.push({ text: String(s.text ?? '').trim(), correctAnswer: s.isTrue === true ? yes : no });
      }
    }
  }
  return questions.filter((q) => q.text);
}

async function resolveEmployee(organizationId: Types.ObjectId, report: { participantName: string; email?: string; phoneNumber?: string }, language: LearningLanguage): Promise<EmployeeDoc> {
  const email = report.email?.trim().toLowerCase() || undefined;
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

export async function analyzeProcess(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: 'pending', analyzeAfter: { $lte: now } }, now);
  if (!proc) return;
  proc.status = 'analyzing';
  await proc.save();
  try {
    const [activity, report, organization] = await Promise.all([
      Activity.findById(proc.activityId).lean(),
      Report.findById(proc.reportId).lean(),
      Organization.findById(proc.organizationId).lean(),
    ]);
    if (!activity || !report) return await fail(proc, 'no_answers', false);
    if (!organization) return await fail(proc, 'no_organization');
    if (!report.email && !report.phoneNumber) return await fail(proc, 'no_contact');

    const employee = await resolveEmployee(organization._id, report, proc.language);
    proc.employeeId = employee._id;

    const games = await loadGames(testGameRefs(activity));
    const answers = collectAnswers((report.data as { itemResults?: unknown })?.itemResults, games);
    const expectedGames = [...games.values()].filter((g) => ANSWER_GAME_TYPES.includes(g.type)).length;
    const answeredGames = new Set(answers.map((a) => a.gameId)).size;
    const completedAt = report.sessionCompletedAt ? new Date(report.sessionCompletedAt).getTime() : 0;
    if (answeredGames < expectedGames && now.getTime() - completedAt < LATE_RESULT_WINDOW_MS) {
      proc.status = 'pending';
      proc.analyzeAfter = new Date(now.getTime() + RECHECK_MS);
      log(proc, 'analyze', `ממתין לתשובות: ${answeredGames} מתוך ${expectedGames} משחקים`);
      await release(proc);
      scheduleAnalysis(String(proc._id), RECHECK_MS);
      return;
    }
    if (answers.length === 0) return await fail(proc, 'no_answers', false);

    const score = scoreOf(answers);
    proc.firstScore = score.percent;
    proc.answeredCount = score.total;
    if (passes(score.correct, score.total, proc.settings.passMark)) {
      proc.status = 'passed_first';
      proc.closedAt = new Date();
      log(proc, 'analyze', `עבר במבחן הראשון: ${score.percent}%`);
      return await release(proc);
    }

    const meter = meterFor(proc);
    const missing = answers.filter((a) => !a.topic);
    const knownTopics = [...new Set(answers.map((a) => a.topic).filter((t): t is string => Boolean(t)))];
    const classified = missing.length > 0
      ? await classifyTopics(missing.map((a) => ({ key: answerKey(a), text: a.text })), proc.language, knownTopics, meter)
      : new Map<string, string>();
    const graded = withTopics(answers, classified).map((a) => (a.topic ? a : { ...a, topic: GENERAL_TOPIC[proc.language] }));
    proc.topics = topicScores(graded, proc.settings.passMark);
    proc.markModified('topics');
    const weak = proc.topics.filter((t) => t.weak).map((t) => t.topic);
    log(proc, 'analyze', `ציון ${score.percent}%, נושאים חלשים: ${weak.join(', ')}`);

    const originals = originalQuestionsOf(games, proc.language);
    const passages = await gatherMaterial({
      bankKey: bankKeyOf(organization._id),
      documentIds: proc.settings.documentIds,
      topics: weak,
      originalQuestions: originals,
      testName: activity.name,
      webSearch: proc.settings.webSearch,
      language: proc.language,
      meter,
    });
    proc.documentIds = [...new Set(passages.map((p) => p.documentId).filter((id): id is string => Boolean(id)))];
    const lesson = await writeLesson({ topics: weak, passages, language: proc.language, maxWords: proc.settings.lessonMaxWords, testName: activity.name, meter });
    const questions = await writeRetest({ topics: weak, passages, lesson, originalQuestions: originals, count: proc.settings.retestQuestions, language: proc.language, meter });
    proc.lesson = lesson;
    proc.retest = { questions };
    proc.markModified('lesson');
    proc.markModified('retest');
    log(proc, 'content', `נכתבו קטע לימוד ו-${questions.length} שאלות`);

    if (proc.settings.requireApproval) {
      proc.status = 'awaiting_approval';
      return await release(proc);
    }
    await scheduleContent(proc, activity);
    await release(proc);
  } catch (err) {
    console.error('[learning] analysis error', processId, err);
    await fail(proc, err instanceof LearningError ? err.code : 'ai_failed');
    return;
  }
  await sendLesson(String(proc._id));
}

export async function buildRetestActivity(proc: ProcessDoc, test: Pick<IActivity, 'name' | 'createdByEmail' | 'organizationId'>, questions: RetestQuestion[]): Promise<{ activityId: string; activityCode: string; gameId: string }> {
  const settings = STATION_FORMATS.trivia.toSettings({ questions: questions.map((q) => ({ ...q, sourceIds: [] })) }) as { questions: Record<string, unknown>[] };
  settings.questions = settings.questions.map((q, i) => ({ ...q, topic: questions[i].topic }));
  const name = `${test.name} - ${RETEST_NAME[proc.language]}`.slice(0, 100);
  const game = await Game.create({ name, type: 'trivia', settings, createdByEmail: test.createdByEmail, tags: ['ai', LEARNING_RETEST_TAG] });
  const activity = await Activity.create({
    name,
    status: 'live',
    loginFields: ['name'],
    connectionType: 'single',
    module: { type: 'story', items: [{ type: 'game', ref: game._id }], popups: [] },
    createdByEmail: test.createdByEmail,
    organizationId: test.organizationId,
    learningRetestOf: proc._id,
    ...(proc.language === 'en' && { languages: ['en'], defaultLanguage: 'en' }),
  }).catch(async (err: unknown) => {
    await Game.deleteOne({ _id: game._id }).catch(() => undefined);
    throw err;
  });
  return { activityId: String(activity._id), activityCode: activity.code, gameId: String(game._id) };
}

async function scheduleContent(proc: ProcessDoc, test: Pick<IActivity, 'name' | 'createdByEmail' | 'organizationId'>, now = new Date()): Promise<void> {
  if (!proc.retest.activityId) {
    const built = await buildRetestActivity(proc, test, proc.retest.questions);
    proc.retest = { ...proc.retest, ...built };
  }
  proc.retest = { ...proc.retest, scheduledAt: retestSendAt(now, proc.settings) };
  proc.markModified('retest');
  proc.status = 'scheduled';
  log(proc, 'schedule', `המבחן החוזר מתוזמן ל${proc.retest.scheduledAt ? formatDate(new Date(proc.retest.scheduledAt), 'he') : ''}`);
}

async function deliver(proc: ProcessDoc, employee: IEmployee, message: OutgoingMessage): Promise<{ delivered: boolean; errors: string[] }> {
  const channels = channelsFor(proc.settings.channel, { email: employee.email, phone: employee.phone });
  const errors: string[] = [];
  let delivered = false;
  for (const channel of channels) {
    if (channel === 'email') {
      const result = await sendEmail({ to: [employee.email as string], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
      if (result.success) delivered = true;
      else errors.push(`email: ${result.error}`);
    } else {
      const result = await getSmsProvider().send(employee.phone as string, message.sms);
      if (result.success) delivered = true;
      else errors.push(`sms: ${result.error}`);
    }
  }
  if (channels.length === 0) errors.push('no channel');
  return { delivered, errors };
}

async function afterFailedSend(proc: ProcessDoc, errors: string[]): Promise<void> {
  proc.sendFailures += 1;
  proc.lastError = errors.join('; ');
  log(proc, 'send_failed', proc.lastError);
  if (proc.sendFailures >= MAX_SEND_FAILURES) return fail(proc, 'send_failed');
  await release(proc);
}

async function contextOf(proc: ProcessDoc): Promise<{ employee: EmployeeDoc; activity: IActivity } | null> {
  const [employee, activity] = await Promise.all([Employee.findById(proc.employeeId), Activity.findById(proc.activityId).lean()]);
  return employee && activity ? { employee, activity } : null;
}

function weakTopics(topics: TopicScore[] | undefined): string[] {
  return (topics ?? []).filter((t) => t.weak).map((t) => t.topic);
}

export async function sendLesson(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: 'scheduled', lessonSentAt: null }, now);
  if (!proc) return;
  const context = await contextOf(proc);
  if (!context) return fail(proc, 'no_contact');
  const message = lessonMessage({
    language: proc.language,
    name: context.employee.name,
    testName: context.activity.name,
    topics: weakTopics(proc.topics),
    daysUntilRetest: proc.settings.daysUntilRetest,
    link: lessonLink(context.employee.accessToken, String(proc._id)),
  });
  const { delivered, errors } = await deliver(proc, context.employee, message);
  if (!delivered) return afterFailedSend(proc, errors);
  proc.lessonSentAt = now;
  proc.status = 'lesson_sent';
  proc.sendFailures = 0;
  log(proc, 'lesson_sent', errors.length ? `נשלח, חלק מהערוצים נכשלו: ${errors.join('; ')}` : 'קטע הלימוד נשלח');
  await release(proc);
}

export async function sendRetest(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: 'lesson_sent', 'retest.scheduledAt': { $lte: now } }, now);
  if (!proc) return;
  const context = await contextOf(proc);
  if (!context) return fail(proc, 'no_contact');
  const dueAt = retestDueAt(now, proc.settings);
  const message = retestMessage({ language: proc.language, name: context.employee.name, topics: weakTopics(proc.topics), dueAt, link: personalAreaLink(context.employee.accessToken), reminder: false });
  const { delivered, errors } = await deliver(proc, context.employee, message);
  if (!delivered) return afterFailedSend(proc, errors);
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
  const remindAt = dueAt ? reminderAt(dueAt, proc.settings) : null;
  if (!dueAt || !remindAt || remindAt > now || dueAt <= now || (sentAt && remindAt <= sentAt)) return release(proc);
  const context = await contextOf(proc);
  if (!context) return release(proc);
  const message = retestMessage({ language: proc.language, name: context.employee.name, topics: weakTopics(proc.topics), dueAt, link: personalAreaLink(context.employee.accessToken), reminder: true });
  const { delivered, errors } = await deliver(proc, context.employee, message);
  if (!delivered) {
    log(proc, 'reminder_failed', errors.join('; '));
    return release(proc);
  }
  proc.retest = { ...proc.retest, reminderSentAt: now };
  proc.markModified('retest');
  log(proc, 'reminder', 'נשלחה תזכורת');
  await release(proc);
}

export async function expireRetest(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: 'retest_sent', 'retest.reportId': null, 'retest.dueAt': { $lte: now } }, now);
  if (!proc) return;
  proc.status = 'no_response';
  proc.closedAt = now;
  log(proc, 'expired', 'המבחן החוזר לא בוצע בזמן');
  await release(proc);
  await notifyContact(String(proc._id));
}

export async function evaluateRetest(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: 'retest_sent', 'retest.reportId': { $exists: true }, 'retest.finishedAt': null, 'retest.evaluateAfter': { $lte: now } }, now);
  if (!proc) return;
  const report = await Report.findById(proc.retest.reportId).lean();
  const games = await loadGames(proc.retest.gameId ? [proc.retest.gameId] : []);
  const answers = collectAnswers((report?.data as { itemResults?: unknown })?.itemResults, games);
  const score = scoreOf(answers);
  const passed = passes(score.correct, score.total, proc.settings.passMark);
  proc.retest = { ...proc.retest, score: score.percent, topics: topicScores(answers, proc.settings.passMark), finishedAt: now };
  proc.markModified('retest');
  proc.status = passed ? 'passed' : 'failed_again';
  proc.closedAt = now;
  log(proc, 'retest_done', `${passed ? 'עבר' : 'נכשל'} במבחן החוזר: ${score.percent}%`);
  await release(proc);
  if (!passed) await notifyContact(String(proc._id));
}

function contactAddress(proc: ILearningProcess, activity: IActivity, organizationEmail?: string): string {
  return proc.settings.contactEmail || activity.managerEmail?.trim().toLowerCase() || organizationEmail || '';
}

export async function notifyContact(processId: string, now = new Date()): Promise<void> {
  const proc = await claim({ _id: processId, status: { $in: ['failed_again', 'no_response'] }, contactNotifiedAt: null }, now);
  if (!proc) return;
  const context = await contextOf(proc);
  if (!context) return release(proc);
  const organization = await Organization.findById(proc.organizationId).lean();
  const to = contactAddress(proc, context.activity, organization?.contactEmail);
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
  });
  const result = await sendEmail({ to: [to || ADMIN_EMAIL], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
  if (!result.success) {
    log(proc, 'contact_failed', result.error ?? '');
    return release(proc);
  }
  proc.contactNotifiedAt = now;
  log(proc, 'contact', `נשלחה הודעה לאיש הקשר${to ? '' : ' (למנהל המערכת, אין איש קשר)'}`);
  await release(proc);
}

async function notifyAdmin(proc: ProcessDoc, reason: string): Promise<void> {
  try {
    const [activity, report] = await Promise.all([Activity.findById(proc.activityId, { name: 1 }).lean(), Report.findById(proc.reportId, { participantName: 1 }).lean()]);
    const message = adminErrorMessage({ employeeName: report?.participantName ?? '', testName: activity?.name ?? '', reason, reportLink: learningReportLink(String(proc.activityId)) });
    const result = await sendEmail({ to: [ADMIN_EMAIL], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
    if (result.success) await LearningProcess.updateOne({ _id: proc._id }, { $set: { adminNotifiedAt: new Date() } });
  } catch (err) {
    console.error('[learning] admin notification failed', String(proc._id), err);
  }
}

export async function approveProcess(processId: string, byEmail: string, edits: { title?: unknown; text?: unknown } = {}): Promise<ILearningProcess> {
  const proc = await claim({ _id: processId, status: 'awaiting_approval' });
  if (!proc) throw new LearningActionError('not_available');
  const activity = await Activity.findById(proc.activityId).lean();
  if (!activity || !proc.lesson) {
    await release(proc);
    throw new LearningActionError('not_found');
  }
  try {
    await scheduleContent(proc, activity);
  } catch (err) {
    await LearningProcess.updateOne({ _id: proc._id }, { $unset: { lockedUntil: 1 } });
    throw err;
  }
  const title = typeof edits.title === 'string' ? edits.title.trim().slice(0, 200) : '';
  const text = typeof edits.text === 'string' ? edits.text.trim().slice(0, 6000) : '';
  proc.lesson = { ...proc.lesson, ...(title && { title }), ...(text && { text }) };
  proc.markModified('lesson');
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

export interface PersonalAreaItem {
  id: string;
  testName: string;
  createdAt: Date;
  status: LearningStatus;
  topics: string[];
  lessonTitle: string | null;
  lessonOpened: boolean;
  retest: { available: boolean; dueAt?: Date; done: boolean; score?: number; passed?: boolean; expired: boolean };
}

async function employeeByToken(token: string): Promise<EmployeeDoc> {
  if (!token || token.length < 20) throw new LearningActionError('not_found');
  const employee = await Employee.findOne({ accessToken: token });
  if (!employee) throw new LearningActionError('not_found');
  return employee;
}

export async function personalArea(token: string, now = new Date()): Promise<{ name: string; language: LearningLanguage; items: PersonalAreaItem[] }> {
  const employee = await employeeByToken(token);
  const processes = await LearningProcess.find({ employeeId: employee._id }).sort({ createdAt: -1 }).lean();
  if (!personalAreaOpen(processes, OPEN_STATUSES, now)) throw new LearningActionError('expired');
  const visible = processes.filter((p) => p.lessonSentAt && p.status !== 'cancelled');
  const names = new Map((await Activity.find({ _id: { $in: visible.map((p) => p.activityId) } }, { name: 1 }).lean()).map((a) => [String(a._id), a.name]));
  return {
    name: employee.name,
    language: employee.language,
    items: visible.map((p) => {
      const dueAt = p.retest?.dueAt ? new Date(p.retest.dueAt) : undefined;
      const finished = Boolean(p.retest?.finishedAt);
      return {
        id: String(p._id),
        testName: names.get(String(p.activityId)) ?? '',
        createdAt: p.createdAt,
        status: p.status,
        topics: weakTopics(p.topics),
        lessonTitle: p.lesson?.title ?? null,
        lessonOpened: Boolean(p.lessonOpenedAt),
        retest: {
          available: p.status === 'retest_sent' && !p.retest?.reportId && Boolean(dueAt && dueAt > now),
          ...(dueAt && { dueAt }),
          done: finished,
          ...(finished && { score: p.retest.score, passed: p.status === 'passed' }),
          expired: p.status === 'no_response',
        },
      };
    }),
  };
}

export async function personalLesson(token: string, processId: string, now = new Date()) {
  const employee = await employeeByToken(token);
  if (!Types.ObjectId.isValid(processId)) throw new LearningActionError('not_found');
  const proc = await LearningProcess.findOne({ _id: processId, employeeId: employee._id }).lean();
  if (!proc || !proc.lesson || !proc.lessonSentAt || proc.status === 'cancelled') throw new LearningActionError('not_found');
  if (!proc.lessonOpenedAt) await LearningProcess.updateOne({ _id: proc._id, lessonOpenedAt: null }, { $set: { lessonOpenedAt: now } });
  const activity = await Activity.findById(proc.activityId, { name: 1 }).lean();
  return { name: employee.name, language: proc.language, testName: activity?.name ?? '', lesson: proc.lesson, topics: weakTopics(proc.topics) };
}

export async function startRetestSession(token: string, processId: string, lang?: string, now = new Date()) {
  const employee = await employeeByToken(token);
  if (!Types.ObjectId.isValid(processId)) throw new LearningActionError('not_found');
  const proc = await LearningProcess.findOne({ _id: processId, employeeId: employee._id }).lean();
  if (!proc || !proc.retest?.activityId) throw new LearningActionError('not_found');
  if (proc.retest.reportId || proc.retest.finishedAt) throw new LearningActionError('done');
  if (proc.status !== 'retest_sent') throw new LearningActionError('not_available');
  if (!proc.retest.dueAt || new Date(proc.retest.dueAt) <= now) throw new LearningActionError('expired');
  const activity = await Activity.findById(proc.retest.activityId);
  if (!activity) throw new LearningActionError('not_found');
  if (await Report.exists({ activityId: activity._id, completionStatus: 'completed' })) throw new LearningActionError('done');
  return createParticipantSession(activity, {
    activityCode: activity.code,
    displayName: employee.name,
    ...(employee.email && { email: employee.email }),
    ...(employee.phone && { phoneNumber: employee.phone }),
    lang: lang ?? proc.language,
  });
}

async function each(filter: Record<string, unknown>, step: (id: string, now: Date) => Promise<void>, now: Date): Promise<number> {
  const rows = await LearningProcess.find(filter, { _id: 1 }).limit(SWEEP_BATCH).lean();
  for (const row of rows) {
    try {
      await step(String(row._id), now);
    } catch (err) {
      console.error('[learning] sweep step failed', String(row._id), err);
    }
  }
  return rows.length;
}

export async function runLearningSweep(now = new Date()): Promise<Record<string, number>> {
  await LearningProcess.updateMany({ status: 'analyzing', lockedUntil: { $lt: now } }, { $set: { status: 'pending' }, $unset: { lockedUntil: 1 } });
  return {
    analyzed: await each({ status: 'pending', analyzeAfter: { $lte: now } }, analyzeProcess, now),
    lessons: await each({ status: 'scheduled', lessonSentAt: null }, sendLesson, now),
    retests: await each({ status: 'lesson_sent', 'retest.scheduledAt': { $lte: now } }, sendRetest, now),
    evaluated: await each({ status: 'retest_sent', 'retest.reportId': { $exists: true }, 'retest.finishedAt': null, 'retest.evaluateAfter': { $lte: now } }, evaluateRetest, now),
    reminders: await each({ status: 'retest_sent', 'retest.reminderSentAt': null, 'retest.reportId': null, 'retest.dueAt': { $gt: now } }, sendReminder, now),
    expired: await each({ status: 'retest_sent', 'retest.reportId': null, 'retest.dueAt': { $lte: now } }, expireRetest, now),
    contacts: await each({ status: { $in: ['failed_again', 'no_response'] }, contactNotifiedAt: null }, notifyContact, now),
  };
}

export async function removeLearningData(activityId: Types.ObjectId): Promise<void> {
  const processes = await LearningProcess.find({ activityId }, { 'retest.activityId': 1, 'retest.gameId': 1 }).lean();
  const retestActivities = processes.map((p) => p.retest?.activityId).filter((id): id is string => Boolean(id));
  const retestGames = processes.map((p) => p.retest?.gameId).filter((id): id is string => Boolean(id));
  await Promise.all([
    retestActivities.length && Report.deleteMany({ activityId: { $in: retestActivities } }),
    retestActivities.length && Activity.deleteMany({ _id: { $in: retestActivities }, learningRetestOf: { $exists: true } }),
    retestGames.length && Game.deleteMany({ _id: { $in: retestGames }, tags: LEARNING_RETEST_TAG }),
  ]);
  await LearningProcess.deleteMany({ activityId });
}

