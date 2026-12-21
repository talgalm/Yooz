import { Types } from 'mongoose';
import { Activity, Employee, KnowledgeRecord, LearningProcess, Report, WeeklyActivity, type ILearningProcess, type KnowledgeSource } from '../../models';
import { audiencesOf, belongsTo, workersOf, WHOLE_COMPANY } from '../audience';
import { classifyTopics } from './content';
import { loadGames, testGameRefs } from './gameLoader';
import { collectAnswers, topicScores, withTopics, answerKey } from './gaps';
import { averageLevel, companyTopics, OK_LEVEL, questionStats, summaryOf, testResults, topicProfiles, type KnowledgePoint, type TestAnswerRow, type ProfileSummary, type QuestionStat, type TopicProfile, type TopicSnapshot } from './knowledge';
import { averageReadiness, readinessOf, scoreHistogram, type HistogramBucket, type PublishedWeek, type Readiness } from './readiness';
import { countersFor, type LearningCounters } from './report';
import { sanitizeLearningSettings } from './settings';
import { NEEDS_ATTENTION_STATUSES, OPEN_STATUSES, type LearningLanguage, type LearningStatus } from './types';

type ObjectIdLike = Types.ObjectId | string;

export interface TopicCount {
  topic: string;
  correct: number;
  total: number;
}

export async function recordTopics(input: {
  organizationId: ObjectIdLike;
  employeeId: ObjectIdLike;
  activityId?: ObjectIdLike;
  processId?: ObjectIdLike;
  source: KnowledgeSource;
  at: Date;
  keyBase: string;
  topics: TopicCount[];
}): Promise<number> {
  const rows = input.topics.filter((t) => t.topic.trim() && t.total > 0);
  if (rows.length === 0) return 0;
  await KnowledgeRecord.bulkWrite(rows.map((t) => ({
    updateOne: {
      filter: { key: `${input.keyBase}:${t.topic.trim()}` },
      update: {
        $set: {
          organizationId: new Types.ObjectId(String(input.organizationId)),
          employeeId: new Types.ObjectId(String(input.employeeId)),
          ...(input.activityId && { activityId: new Types.ObjectId(String(input.activityId)) }),
          ...(input.processId && { processId: new Types.ObjectId(String(input.processId)) }),
          source: input.source,
          topic: t.topic.trim(),
          correct: t.correct,
          total: t.total,
          percent: Math.round((t.correct * 1000) / t.total) / 10,
          at: input.at,
        },
      },
      upsert: true,
    },
  })));
  return rows.length;
}

export async function pointsFor(organizationId: ObjectIdLike, employeeId: ObjectIdLike): Promise<KnowledgePoint[]> {
  const rows = await KnowledgeRecord.find(
    { organizationId: new Types.ObjectId(String(organizationId)), employeeId: new Types.ObjectId(String(employeeId)) },
    { topic: 1, correct: 1, total: 1, percent: 1, at: 1, source: 1, activityId: 1 },
  ).sort({ at: 1 }).lean();
  return rows.map(toPoint);
}

function toPoint(row: { topic: string; correct: number; total: number; percent: number; at: Date; source: KnowledgeSource; activityId?: Types.ObjectId }): KnowledgePoint {
  return { topic: row.topic, correct: row.correct, total: row.total, percent: row.percent, at: row.at, source: row.source, ...(row.activityId && { activityId: String(row.activityId) }) };
}

export async function recordActivityKnowledge(activityId: string, reportId: string): Promise<number> {
  if (!Types.ObjectId.isValid(activityId) || !Types.ObjectId.isValid(reportId)) return 0;
  const [activity, report] = await Promise.all([
    Activity.findById(activityId, { organizationId: 1, module: 1, learning: 1, learningRetestOf: 1 }).lean(),
    Report.findById(reportId, { employeeId: 1, data: 1, sessionCompletedAt: 1, completionStatus: 1, lang: 1 }).lean(),
  ]);
  if (!activity?.organizationId || activity.learningRetestOf || !report?.employeeId || report.completionStatus !== 'completed') return 0;
  if (activity.learning && sanitizeLearningSettings(activity.learning).enabled) return 0;
  const employee = await Employee.findOne({ _id: report.employeeId, organizationId: activity.organizationId }, { language: 1 }).lean();
  if (!employee) return 0;
  const games = await loadGames(testGameRefs(activity));
  const answers = collectAnswers((report.data as { itemResults?: unknown })?.itemResults, games);
  if (answers.length === 0) return 0;
  const weekly = await WeeklyActivity.findOne({ activityId: activity._id }, { topic: 1, topics: 1 }).lean();
  let graded = answers;
  const missing = answers.filter((a) => !a.topic);
  if (weekly && missing.length > 0) {
    const known = [...new Set([...(weekly.topic ? [weekly.topic] : []), ...(weekly.topics ?? [])])];
    const language: LearningLanguage = (report.lang ?? employee.language) === 'en' ? 'en' : 'he';
    const classified = await classifyTopics(missing.map((a) => ({ key: answerKey(a), text: a.text })), language, known, { add: () => undefined });
    graded = withTopics(answers, classified);
  }
  const scores = topicScores(graded, OK_LEVEL);
  return recordTopics({
    organizationId: activity.organizationId,
    employeeId: report.employeeId,
    activityId: activity._id,
    source: weekly ? 'weekly' : 'activity',
    at: report.sessionCompletedAt ? new Date(report.sessionCompletedAt) : new Date(),
    keyBase: `r:${reportId}`,
    topics: scores,
  });
}

export type KnowledgeEventKind =
  | 'test_passed'
  | 'test_failed'
  | 'lesson_read'
  | 'retest_passed'
  | 'retest_failed'
  | 'no_response'
  | 'refresh_passed'
  | 'refresh_failed'
  | 'weekly_done';

export interface KnowledgeEvent {
  at: Date;
  kind: KnowledgeEventKind;
  title: string;
  score?: number;
  round?: number;
  processId?: string;
  activityId?: string;
  topics?: { topic: string; percent: number }[];
}

export interface RecordGroup {
  source: KnowledgeSource;
  at: Date;
  processId?: string;
  activityId?: string;
  topics: { topic: string; percent: number }[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function recordGroups(rows: { key: string; topic: string; percent: number; at: Date; source: KnowledgeSource; processId?: unknown; activityId?: unknown }[]): RecordGroup[] {
  const groups = new Map<string, RecordGroup>();
  for (const row of rows) {
    const base = row.key.slice(0, Math.max(0, row.key.length - row.topic.length - 1));
    const group = groups.get(base) ?? {
      source: row.source,
      at: new Date(row.at),
      ...(row.processId ? { processId: String(row.processId) } : {}),
      ...(row.activityId ? { activityId: String(row.activityId) } : {}),
      topics: [],
    };
    group.topics.push({ topic: row.topic, percent: row.percent });
    groups.set(base, group);
  }
  return [...groups.values()];
}

const EVENT_SOURCES: Partial<Record<KnowledgeEventKind, KnowledgeSource[]>> = {
  test_passed: ['test', 'external'],
  test_failed: ['test', 'external'],
  retest_passed: ['retest'],
  retest_failed: ['retest'],
  refresh_passed: ['refresh'],
  refresh_failed: ['refresh'],
  weekly_done: ['weekly'],
};

export function withEventTopics(events: KnowledgeEvent[], groups: RecordGroup[]): KnowledgeEvent[] {
  const used = new Set<RecordGroup>();
  return events.map((event) => {
    const sources = EVENT_SOURCES[event.kind];
    if (!sources) return event;
    const candidates = groups.filter((g) => !used.has(g) && sources.includes(g.source) && (event.processId ? g.processId === event.processId : g.activityId === event.activityId));
    const best = candidates.sort((a, b) => Math.abs(a.at.getTime() - new Date(event.at).getTime()) - Math.abs(b.at.getTime() - new Date(event.at).getTime()))[0];
    if (!best) return event;
    used.add(best);
    return { ...event, topics: best.topics };
  });
}

type TimelineProcess = Pick<ILearningProcess, 'activityId' | 'kind' | 'status' | 'createdAt' | 'firstScore' | 'round' | 'rounds' | 'lessonReadAt' | 'retest' | 'closedAt'> & { _id?: unknown };

export function timelineOf(processes: TimelineProcess[], testNames: Map<string, string>, weekly: { at: Date; title: string; activityId?: string }[]): KnowledgeEvent[] {
  const events: KnowledgeEvent[] = weekly.map((w) => ({ at: w.at, kind: 'weekly_done', title: w.title, ...(w.activityId && { activityId: w.activityId }) }));
  for (const proc of processes) {
    const title = testNames.get(String(proc.activityId)) ?? '';
    const refs = { ...(proc._id ? { processId: String(proc._id) } : {}), activityId: String(proc.activityId) };
    const start = events.length;
    const refresh = proc.kind === 'refresh';
    const rounds = proc.rounds ?? [];
    if (!refresh && typeof proc.firstScore === 'number') {
      events.push({ at: proc.createdAt, kind: proc.status === 'passed_first' ? 'test_passed' : 'test_failed', title, score: proc.firstScore });
    }
    for (const past of rounds) {
      if (past.round === 0) {
        if (past.outcome === 'no_response') events.push({ at: past.closedAt, kind: 'no_response', title, round: 0 });
        else events.push({ at: past.retest.finishedAt ?? past.closedAt, kind: 'refresh_failed', title, ...(past.retest.score !== undefined && { score: past.retest.score }) });
        continue;
      }
      if (past.lessonReadAt) events.push({ at: past.lessonReadAt, kind: 'lesson_read', title, round: past.round });
      if (past.outcome === 'no_response') events.push({ at: past.closedAt, kind: 'no_response', title, round: past.round });
      else events.push({ at: past.retest.finishedAt ?? past.closedAt, kind: 'retest_failed', title, round: past.round, ...(past.retest.score !== undefined && { score: past.retest.score }) });
    }
    if (proc.lessonReadAt) events.push({ at: proc.lessonReadAt, kind: 'lesson_read', title, round: proc.round });
    const finishedAt = proc.retest?.finishedAt;
    const score = proc.retest?.score;
    if (finishedAt) {
      const passed = proc.status === 'passed';
      const quizOnly = refresh && proc.round === 0;
      const kind: KnowledgeEventKind = quizOnly ? (passed ? 'refresh_passed' : 'refresh_failed') : passed ? 'retest_passed' : 'retest_failed';
      events.push({ at: finishedAt, kind, title, ...(score !== undefined && { score }), ...(!quizOnly && { round: proc.round }) });
    } else if (proc.status === 'no_response') {
      events.push({ at: proc.closedAt ?? proc.createdAt, kind: 'no_response', title, round: proc.round });
    }
    for (let i = start; i < events.length; i++) events[i] = { ...events[i], ...refs };
  }
  return events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

export interface WorkerKnowledge {
  worker: { id: string; name: string; email?: string; phone?: string; registeredAt?: Date; lastLoginAt?: Date };
  summary: ProfileSummary;
  topics: TopicProfile[];
  events: KnowledgeEvent[];
  activityNames: Record<string, string>;
}

export async function workerKnowledge(organizationId: string, employeeId: string, now = new Date()): Promise<WorkerKnowledge | null> {
  if (!Types.ObjectId.isValid(organizationId) || !Types.ObjectId.isValid(employeeId)) return null;
  const employee = await Employee.findOne({ _id: employeeId, organizationId }, { name: 1, email: 1, phone: 1, registeredAt: 1, lastLoginAt: 1 }).lean();
  if (!employee) return null;
  const [records, processes, weeklyRows] = await Promise.all([
    KnowledgeRecord.find({ organizationId: new Types.ObjectId(organizationId), employeeId: new Types.ObjectId(employeeId) }, { key: 1, topic: 1, correct: 1, total: 1, percent: 1, at: 1, source: 1, activityId: 1, processId: 1 }).sort({ at: 1 }).lean(),
    LearningProcess.find({ organizationId, employeeId }, { log: 0, lesson: 0, 'retest.questions': 0, 'retest.statements': 0, 'retest.stations': 0, external: 0 }).sort({ createdAt: -1 }).lean(),
    WeeklyActivity.find({ organizationId, status: 'published' }, { activityId: 1 }).lean(),
  ]);
  const points = records.map(toPoint);
  const weeklyIds = weeklyRows.map((w) => w.activityId).filter((id): id is Types.ObjectId => Boolean(id));
  const weeklyReports = weeklyIds.length
    ? await Report.find({ activityId: { $in: weeklyIds }, employeeId: employee._id, completionStatus: 'completed' }, { activityId: 1, sessionCompletedAt: 1, joinedAt: 1 }).lean()
    : [];
  const activityIds = [...new Set([...processes.map((p) => String(p.activityId)), ...points.map((p) => p.activityId).filter((id): id is string => Boolean(id)), ...weeklyReports.map((r) => String(r.activityId))])];
  const activities = await Activity.find({ _id: { $in: activityIds } }, { name: 1 }).lean();
  const names = new Map(activities.map((a) => [String(a._id), a.name]));
  const topics = topicProfiles(points, now);
  const weekly = weeklyReports.map((r) => ({ at: new Date(r.sessionCompletedAt ?? r.joinedAt ?? now), title: names.get(String(r.activityId)) ?? '', activityId: String(r.activityId) }));
  return {
    worker: {
      id: String(employee._id),
      name: employee.name,
      ...(employee.email && { email: employee.email }),
      ...(employee.phone && { phone: employee.phone }),
      ...(employee.registeredAt && { registeredAt: employee.registeredAt }),
      ...(employee.lastLoginAt && { lastLoginAt: employee.lastLoginAt }),
    },
    summary: summaryOf(topics),
    topics,
    events: withEventTopics(timelineOf(processes, names, weekly), recordGroups(records)),
    activityNames: Object.fromEntries(names),
  };
}

export type AttentionReason = 'failed_again' | 'no_response' | 'error' | 'awaiting_approval' | 'weak' | 'forgetting' | 'stale';

export interface CompanyWorkerRow {
  id: string;
  name: string;
  email?: string;
  registered: boolean;
  siteId: string | null;
  departmentId: string | null;
  readiness: Readiness;
  summary: ProfileSummary;
  forgetting: { topic: string; best: number; latest: number }[];
  stale: { topic: string; days: number }[];
  open: { status: LearningStatus; testName: string; kind: string; round: number } | null;
  attention: AttentionReason[];
}

export interface CompanyTestRow {
  id: string;
  name: string;
  code: string;
  audience: string;
  date: Date | null;
  passMark: number;
  average: number | null;
  scored: number;
  passed: number;
  counters: LearningCounters;
  refresh: boolean;
}

export interface CompanyKnowledge {
  totals: { workers: number; tested: number; needsAttention: number; topics: number; openProcesses: number; results: number; readiness: number | null; companyAverage: number | null; retests: RetestTotals };
  histogram: { scope: string; buckets: HistogramBucket[]; untested: number };
  topics: TopicSnapshot[];
  questions: QuestionStat[];
  workers: CompanyWorkerRow[];
  tests: CompanyTestRow[];
}

export interface RetestTotals {
  taken: number;
  passed: number;
}

export function retestTotals(processes: { status: LearningStatus; kind?: string | null; closedAt?: Date | null }[], since: Date | null): RetestTotals {
  const finished = processes.filter((p) => p.kind !== 'refresh' && (p.status === 'passed' || p.status === 'failed_again') && (!since || (p.closedAt && new Date(p.closedAt) >= since)));
  return { taken: finished.length, passed: finished.filter((p) => p.status === 'passed').length };
}

export function attentionOf(summary: ProfileSummary, statuses: LearningStatus[]): AttentionReason[] {
  const reasons: AttentionReason[] = [];
  for (const status of ['failed_again', 'no_response', 'error', 'awaiting_approval'] as const) if (statuses.includes(status)) reasons.push(status);
  if (summary.weak.length > 0) reasons.push('weak');
  if (summary.forgetting.length > 0) reasons.push('forgetting');
  if (summary.stale.length > 0) reasons.push('stale');
  return reasons;
}

export async function companyAverages(organizationIds: Types.ObjectId[], now = new Date()): Promise<Map<string, number | null>> {
  const [records, employees] = await Promise.all([
    KnowledgeRecord.find({ organizationId: { $in: organizationIds } }, { employeeId: 1, topic: 1, correct: 1, total: 1, percent: 1, at: 1, source: 1, activityId: 1 }).sort({ at: 1 }).lean(),
    Employee.find({ organizationId: { $in: organizationIds } }, { organizationId: 1 }).lean(),
  ]);
  const pointsByWorker = new Map<string, KnowledgePoint[]>();
  for (const row of records) {
    const key = String(row.employeeId);
    pointsByWorker.set(key, [...(pointsByWorker.get(key) ?? []), toPoint(row)]);
  }
  const levelsByOrganization = new Map<string, (number | null)[]>();
  for (const employee of employees) {
    const points = pointsByWorker.get(String(employee._id));
    if (!points) continue;
    const key = String(employee.organizationId);
    levelsByOrganization.set(key, [...(levelsByOrganization.get(key) ?? []), summaryOf(topicProfiles(points, now)).level]);
  }
  return new Map([...levelsByOrganization].map(([key, levels]) => [key, averageLevel(levels)]));
}

export async function companyKnowledge(organizationId: string, now = new Date(), days = 0, audience = WHOLE_COMPANY): Promise<CompanyKnowledge> {
  const orgId = new Types.ObjectId(organizationId);
  const since = days > 0 ? { at: { $gte: new Date(now.getTime() - days * DAY_MS) } } : {};
  const [records, employees, processes, tests, weeks, activities] = await Promise.all([
    KnowledgeRecord.find({ organizationId: orgId, ...since }, { employeeId: 1, topic: 1, correct: 1, total: 1, percent: 1, at: 1, source: 1, activityId: 1 }).sort({ at: 1 }).lean(),
    Employee.find({ organizationId: orgId, ...workersOf(audience) }, { name: 1, email: 1, username: 1, siteId: 1, departmentId: 1, importedAt: 1, registeredAt: 1, createdAt: 1 }).lean(),
    LearningProcess.find({ organizationId: orgId }, { employeeId: 1, activityId: 1, status: 1, kind: 1, round: 1, firstScore: 1, createdAt: 1, closedAt: 1, contactNotifiedAt: 1 }).sort({ createdAt: -1 }).lean(),
    Activity.find({ organizationId: orgId, 'learning.enabled': true, learningRetestOf: { $exists: false } }, { name: 1, code: 1, learning: 1, audience: 1, createdAt: 1 }).sort({ createdAt: -1 }).lean(),
    WeeklyActivity.find({ organizationId: orgId, status: 'published', activityId: { $exists: true } }, { activityId: 1, audience: 1, publishedAt: 1, slot: 1 }).lean(),
    Activity.find({ organizationId: orgId }, { module: 1 }).lean(),
  ]);
  const published: PublishedWeek[] = weeks.map((week) => ({ activityId: String(week.activityId), audience: week.audience ?? WHOLE_COMPANY, at: new Date(week.publishedAt ?? week.slot) }));
  const completions = published.length
    ? await Report.find({ activityId: { $in: weeks.flatMap((week) => (week.activityId ? [week.activityId] : [])) }, employeeId: { $in: employees.map((e) => e._id) }, completionStatus: 'completed' }, { activityId: 1, employeeId: 1 }).lean()
    : [];
  const completedBy = new Map<string, Set<string>>();
  for (const report of completions) {
    const key = String(report.employeeId);
    completedBy.set(key, (completedBy.get(key) ?? new Set()).add(String(report.activityId)));
  }
  const focusIds = new Set(employees.filter((e) => belongsTo(e, audience)).map((e) => String(e._id)));
  const levels: { level: number | null; focus: boolean }[] = [];
  const pointsByWorker = new Map<string, KnowledgePoint[]>();
  for (const row of records) {
    const key = String(row.employeeId);
    pointsByWorker.set(key, [...(pointsByWorker.get(key) ?? []), toPoint(row)]);
  }
  const testNames = new Map(tests.map((t) => [String(t._id), t.name]));
  const processesByWorker = new Map<string, typeof processes>();
  for (const proc of processes) {
    if (!proc.employeeId) continue;
    const key = String(proc.employeeId);
    processesByWorker.set(key, [...(processesByWorker.get(key) ?? []), proc]);
  }
  const profiles: { name: string; profiles: TopicProfile[] }[] = [];
  const workers: CompanyWorkerRow[] = [];
  for (const employee of employees) {
    const id = String(employee._id);
    const points = pointsByWorker.get(id) ?? [];
    const own = processesByWorker.get(id) ?? [];
    const readiness = readinessOf(published, { audiences: audiencesOf(employee), joinedAt: new Date(employee.registeredAt ?? employee.createdAt) }, completedBy.get(id) ?? new Set());
    if (!employee.username && !employee.importedAt && points.length === 0 && own.length === 0 && readiness.done === 0) continue;
    const topics = topicProfiles(points, now);
    const summary = summaryOf(topics);
    const focus = focusIds.has(id);
    levels.push({ level: summary.level, focus });
    if (!focus) continue;
    if (topics.length > 0) profiles.push({ name: employee.name, profiles: topics });
    const openProc = own.find((p) => OPEN_STATUSES.includes(p.status));
    const attentionStatuses = own.filter((p) => NEEDS_ATTENTION_STATUSES.includes(p.status) && !(p.status !== 'awaiting_approval' && own.some((q) => q.activityId.equals(p.activityId) && q.createdAt > p.createdAt))).map((p) => p.status);
    workers.push({
      id,
      name: employee.name,
      ...(employee.email && { email: employee.email }),
      registered: Boolean(employee.username),
      siteId: employee.siteId ? String(employee.siteId) : null,
      departmentId: employee.departmentId ? String(employee.departmentId) : null,
      readiness,
      summary,
      forgetting: topics.filter((p) => p.forgetting).map((p) => ({ topic: p.topic, best: p.best, latest: p.lastPercent })),
      stale: topics.filter((p) => p.stale).map((p) => ({ topic: p.topic, days: Math.floor((now.getTime() - p.lastSeen.getTime()) / DAY_MS) })),
      open: openProc ? { status: openProc.status, testName: testNames.get(String(openProc.activityId)) ?? '', kind: openProc.kind ?? 'remedial', round: openProc.round ?? 1 } : null,
      attention: attentionOf(summary, attentionStatuses),
    });
  }
  const testRows: CompanyTestRow[] = [];
  const scoped = audience !== WHOLE_COMPANY;
  const inFocus = (employeeId: unknown) => !scoped || focusIds.has(String(employeeId));
  const focusObjectIds = employees.filter((e) => focusIds.has(String(e._id))).map((e) => e._id);
  const answersByTest = new Map<string, TestAnswerRow[]>();
  for (const row of records) {
    if (!row.activityId || row.source === 'retest' || row.source === 'refresh' || !inFocus(row.employeeId)) continue;
    const key = String(row.activityId);
    answersByTest.set(key, [...(answersByTest.get(key) ?? []), { employeeId: String(row.employeeId), correct: row.correct, total: row.total, at: row.at }]);
  }
  for (const test of tests) {
    const id = String(test._id);
    const own = processes.filter((p) => String(p.activityId) === id && inFocus(p.employeeId));
    const tested = await Report.countDocuments({ activityId: test._id, completionStatus: 'completed', ...(scoped && { employeeId: { $in: focusObjectIds } }) });
    if (scoped && tested === 0 && own.length === 0) continue;
    const settings = sanitizeLearningSettings(test.learning);
    testRows.push({
      id,
      name: test.name,
      code: test.code ?? '',
      audience: test.audience ?? WHOLE_COMPANY,
      date: published.find((week) => week.activityId === id)?.at ?? test.createdAt ?? null,
      passMark: settings.passMark,
      ...testResults(answersByTest.get(id) ?? [], settings.passMark),
      counters: countersFor(own, tested),
      refresh: settings.refresh.enabled,
    });
  }
  testRows.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
  const answered = await Report.find(
    { activityId: { $in: activities.map((a) => a._id) }, employeeId: { $in: focusObjectIds }, completionStatus: 'completed', ...(days > 0 && { sessionCompletedAt: { $gte: new Date(now.getTime() - days * DAY_MS) } }) },
    { employeeId: 1, activityId: 1, sessionCompletedAt: 1, joinedAt: 1, 'data.itemResults': 1 },
  ).lean();
  const usedActivities = new Set(answered.map((r) => String(r.activityId)));
  const games = await loadGames(activities.filter((a) => usedActivities.has(String(a._id))).flatMap(testGameRefs));
  const questions = questionStats(answered.map((r) => ({
    employeeId: String(r.employeeId),
    activityId: String(r.activityId),
    at: new Date(r.sessionCompletedAt ?? r.joinedAt ?? 0),
    answers: collectAnswers((r.data as { itemResults?: unknown } | undefined)?.itemResults, games),
  })));
  const severity = (w: CompanyWorkerRow) => (w.attention.some((r) => ['failed_again', 'no_response', 'error'].includes(r)) ? 0 : w.attention.includes('weak') ? 1 : w.attention.includes('forgetting') ? 2 : w.attention.length > 0 ? 3 : 4);
  workers.sort((a, b) => severity(a) - severity(b) || (a.summary.level ?? 101) - (b.summary.level ?? 101) || a.name.localeCompare(b.name));
  const topics = companyTopics(profiles);
  return {
    totals: {
      workers: workers.length,
      tested: workers.filter((w) => w.summary.topics > 0).length,
      needsAttention: workers.filter((w) => w.attention.some((r) => r !== 'stale')).length,
      topics: topics.length,
      openProcesses: processes.filter((p) => OPEN_STATUSES.includes(p.status) && inFocus(p.employeeId)).length,
      results: new Set(records.filter((r) => inFocus(r.employeeId)).map((r) => `${String(r.employeeId)}:${r.at.getTime()}:${r.source}`)).size,
      readiness: averageReadiness(workers.map((w) => w.readiness)),
      companyAverage: scoped ? averageLevel([...pointsByWorker.values()].map((points) => summaryOf(topicProfiles(points, now)).level)) : null,
      retests: retestTotals(processes.filter((p) => inFocus(p.employeeId)), days > 0 ? new Date(now.getTime() - days * DAY_MS) : null),
    },
    histogram: { scope: audience, buckets: scoreHistogram(levels), untested: levels.filter((l) => l.level === null).length },
    topics,
    questions,
    workers,
    tests: testRows,
  };
}
