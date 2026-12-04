import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { customerActivityFilter, customerCanOpenActivity, isCustomerRole } from '../middleware/customerScope';
import { Activity, Report, AdminAuditLog } from '../models';
import {
  buildAnalyticsWorkbookBuffer,
  buildCombinedReportCardWorkbook,
  buildCombinedActivitiesWorkbook,
  type AnalyticsExportType,
  type ExportActivity,
  type ExportReport,
  type CombinedExportActivity,
} from '../utils/analyticsExcelExport';
import {
  clampPassThreshold,
  resolvePassThreshold,
  maxScoreForReport,
  normalizeScore,
  resolveCeiling,
} from '../utils/scoreNormalization';
import {
  getActivityAnalytics,
  getFunnel,
  getItems,
  getQuestions,
  getGroups,
  getAnomalies,
  getCombinedReportCard,
  getExportReports,
  parsePeriod,
  periodStart,
  periodEnd,
  type AnalyticsPeriod,
  type CombinedReportActivity,
} from '../services/activityAnalyticsService';
import crypto from 'crypto';

const router = Router();

router.use(authenticateAdmin, requireRole('admin', 'super_admin', 'customer'));

async function withCustomerActivityScope(req: Request, baseFilter: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!isCustomerRole(req)) return baseFilter;
  const scope = await customerActivityFilter(req);
  return Object.keys(baseFilter).length > 0 ? { $and: [baseFilter, scope] } : scope;
}

const NOT_A_RETEST = { learningRetestOf: { $exists: false } };

async function customerActivityIds(req: Request): Promise<Types.ObjectId[]> {
  if (!isCustomerRole(req)) return [];
  const activities = await Activity.find({ ...(await customerActivityFilter(req)), ...NOT_A_RETEST }, { _id: 1 }).lean();
  return activities.map((a) => new Types.ObjectId(a._id));
}

async function withoutRetestReports(match: Record<string, unknown>): Promise<Record<string, unknown>> {
  if ('activityId' in match) return match;
  const retests = await Activity.distinct('_id', { learningRetestOf: { $exists: true } });
  return retests.length > 0 ? { ...match, activityId: { $nin: retests } } : match;
}

async function reportMatchForRequest(req: Request, extraMatch: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  if (!isCustomerRole(req)) return withoutRetestReports(extraMatch);
  const ids = await customerActivityIds(req);
  if (ids.length === 0) return { _id: { $exists: false } };
  return {
    ...extraMatch,
    activityId: { $in: ids },
  };
}

function analyticsPeriod(req: Request): AnalyticsPeriod {
  return parsePeriod(req.query.period);
}

function activityPeriodMatch(req: Request): Record<string, unknown> {
  const period = analyticsPeriod(req);
  const end = periodEnd(period);
  return { joinedAt: { $gte: periodStart(period), ...(end && { $lt: end }) } };
}

function activityReportMatch(activityId: string, req: Request): Record<string, unknown> {
  return {
    activityId: new Types.ObjectId(activityId),
    ...activityPeriodMatch(req),
  };
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

router.get('/overview', async (req: Request, res: Response) => {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - 7);

  const reportBaseMatch = await reportMatchForRequest(req);
  const reportTodayMatch = await reportMatchForRequest(req, { joinedAt: { $gte: todayStart } });
  const reportWeekMatch = await reportMatchForRequest(req, { joinedAt: { $gte: weekStart } });
  const reportWithScoreMatch = await reportMatchForRequest(req, { 'data.totalScore': { $exists: true } });
  const activityBaseMatch = await withCustomerActivityScope(req, { ...NOT_A_RETEST });
  const activityLiveMatch = await withCustomerActivityScope(req, { status: 'live', ...NOT_A_RETEST });

  const [
    totalParticipants,
    participantsToday,
    participantsThisWeek,
    totalActivities,
    activeActivities,
    allReports,
  ] = await Promise.all([
    Report.countDocuments(reportBaseMatch),
    Report.countDocuments(reportTodayMatch),
    Report.countDocuments(reportWeekMatch),
    Activity.countDocuments(activityBaseMatch),
    Activity.countDocuments(activityLiveMatch),
    Report.find(
      reportWithScoreMatch,
      { 'data.totalScore': 1, 'data.itemResults.maxPossibleScore': 1, completionStatus: 1, sessionDurationMs: 1 },
    ).lean(),
  ]);

  const scores = allReports
    .map((r) => {
      const raw = (r.data as { totalScore?: number })?.totalScore ?? 0;
      if (raw <= 0) return 0;
      const ceiling = maxScoreForReport(r as { data?: { itemResults?: { maxPossibleScore?: number }[] } });
      return ceiling > 0 ? normalizeScore(raw, ceiling) : raw;
    })
    .filter((s) => s > 0);
  const durations = allReports
    .map((r) => r.sessionDurationMs)
    .filter((d): d is number => typeof d === 'number' && d > 0);
  const completedCount = allReports.filter((r) => r.completionStatus === 'completed').length;

  res.json({
    totalParticipants,
    participantsToday,
    participantsThisWeek,
    totalActivities,
    activeActivities,
    completionRate: totalParticipants > 0 ? Math.round((completedCount / totalParticipants) * 100) : 0,
    avgScore: scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    medianScore: Math.round(median(scores)),
    avgDurationMs: durations.length > 0 ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0,
    medianDurationMs: Math.round(median(durations)),
  });
});

router.get('/overview/timeline', async (req: Request, res: Response) => {
  const days = Math.min(Number(req.query.days) || 30, 90);
  const since = new Date();
  since.setDate(since.getDate() - days);
  const match = await reportMatchForRequest(req, { joinedAt: { $gte: since } });

  const pipeline = await Report.aggregate([
    { $match: match },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$joinedAt' } },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  res.json({ timeline: pipeline.map((d) => ({ date: d._id, count: d.count })) });
});

router.get('/activities/:id', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }

  const activity = await Activity.findById(activityId).lean();
  if (!activity) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }
  if (!(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  res.json(await getActivityAnalytics(activity, analyticsPeriod(req)));
});

router.get('/activities/:id/funnel', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }

  const activity = await Activity.findById(activityId).lean();
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  res.json({ funnel: await getFunnel(activityId, analyticsPeriod(req), activity.excludedReportIds) });
});

router.get('/activities/:id/items', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }

  const activity = await Activity.findById(activityId).lean();
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  res.json({ items: await getItems(activityId, analyticsPeriod(req), activity.excludedReportIds) });
});

router.get('/activities/:id/items/:index/questions', async (req: Request<{ id: string; index: string }>, res: Response) => {
  const activityId = req.params.id;
  const itemIndex = Number(req.params.index);

  if (!Types.ObjectId.isValid(activityId) || isNaN(itemIndex)) {
    res.status(400).json({ error: 'Invalid parameters' });
    return;
  }

  const activity = await Activity.findById(activityId).lean();
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  res.json({ questions: await getQuestions(activityId, itemIndex, analyticsPeriod(req), activity.excludedReportIds) });
});

router.get('/activities/:id/groups', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }

  const activity = await Activity.findById(activityId).lean();
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  res.json({ groups: await getGroups(activityId, analyticsPeriod(req), activity.excludedReportIds) });
});

router.get('/activities/:id/anomalies', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }

  const activity = await Activity.findById(activityId).lean();
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  res.json({ alerts: await getAnomalies(activityId, analyticsPeriod(req), activity.excludedReportIds) });
});

router.get('/activities/:id/export', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  const exportType = ((req.query.type as string) || 'participants') as AnalyticsExportType;

  const validExportTypes: AnalyticsExportType[] = ['executive', 'participants', 'scores', 'progress'];
  if (!validExportTypes.includes(exportType)) {
    res.status(400).json({ error: 'Invalid export type. Must be one of: executive, participants, scores, progress' });
    return;
  }

  const sendWorkbook = async (activity: ExportActivity, reports: ExportReport[], suffix: string = exportType) => {
    const buffer = await buildAnalyticsWorkbookBuffer(activity, reports, exportType);
    const safeName = activity.name.replace(/[^a-zA-Z0-9\u0590-\u05FF]/g, '_');
    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `${safeName}_${suffix}_${dateStr}.xlsx`;
    const asciiName = `${safeName.replace(/[^\x20-\x7E]/g, '_')}_${suffix}_${dateStr}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    res.send(buffer);
  };

  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }

  const activity = await Activity.findById(activityId).lean();
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  const reportFilter = await reportMatchForRequest(req, activityReportMatch(activityId, req));
  if (activity.excludedReportIds && activity.excludedReportIds.length > 0) {
    reportFilter._id = { $nin: activity.excludedReportIds.map((id) => new Types.ObjectId(id)) };
  }
  const reports = await Report.find(reportFilter).lean();
  await sendWorkbook(activity as ExportActivity, reports as ExportReport[], `${exportType}_${analyticsPeriod(req)}`);
});

const MAX_COMBINED_ACTIVITIES = 50;

async function loadCombinedActivities(req: Request, res: Response): Promise<CombinedReportActivity[] | null> {
  const ids = [...new Set(
    String(req.query.ids || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => Types.ObjectId.isValid(s)),
  )];
  if (ids.length === 0) {
    res.status(400).json({ error: 'Provide at least one valid activity id in ?ids=' });
    return null;
  }
  if (ids.length > MAX_COMBINED_ACTIVITIES) {
    res.status(400).json({ error: `Too many activities (max ${MAX_COMBINED_ACTIVITIES})` });
    return null;
  }
  const activities = await Activity.find(
    { $and: [{ _id: { $in: ids.map((id) => new Types.ObjectId(id)) } }, await customerActivityFilter(req)] },
  ).lean();
  const ownedById = new Map(activities.map((a) => [String(a._id), a]));
  if (ownedById.size === 0) {
    res.status(404).json({ error: 'No matching activities found' });
    return null;
  }
  return ids
    .map((id) => ownedById.get(id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a)) as unknown as CombinedReportActivity[];
}

router.get('/combined/report-card', async (req: Request, res: Response) => {
  const activities = await loadCombinedActivities(req, res);
  if (!activities) return;
  res.json(await getCombinedReportCard(activities, analyticsPeriod(req)));
});

router.get('/combined/report-card/export', async (req: Request, res: Response) => {
  const activities = await loadCombinedActivities(req, res);
  if (!activities) return;
  const period = analyticsPeriod(req);
  const data = await getCombinedReportCard(activities, period);
  const buffer = await buildCombinedReportCardWorkbook(data);

  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `combined_report_card_${period}_${dateStr}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.send(buffer);
});

router.get('/combined/export', async (req: Request, res: Response) => {
  const exportType = ((req.query.type as string) || 'executive') as AnalyticsExportType;
  const validExportTypes: AnalyticsExportType[] = ['executive', 'participants', 'scores', 'progress'];
  if (!validExportTypes.includes(exportType)) {
    res.status(400).json({ error: 'Invalid export type. Must be one of: executive, participants, scores, progress' });
    return;
  }

  const activities = await loadCombinedActivities(req, res);
  if (!activities) return;

  const period = analyticsPeriod(req);
  const reportCard = await getCombinedReportCard(activities, period);
  const perActivity: CombinedExportActivity[] = await Promise.all(
    activities.map(async (activity) => ({
      activity: activity as unknown as ExportActivity,
      reports: (await getExportReports(String(activity._id), period, activity.excludedReportIds)) as unknown as ExportReport[],
    })),
  );
  const buffer = await buildCombinedActivitiesWorkbook(perActivity, exportType, reportCard);

  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `combined_${exportType}_${period}_${dateStr}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.send(buffer);
});

router.get('/activities/:id/participants', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }
  const activity = await Activity.findById(activityId, { excludedReportIds: 1, createdByEmail: 1, managerEmail: 1, organizationId: 1 }).lean();
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  const reports = await Report.find(
    { activityId: new Types.ObjectId(activityId) },
    {
      participantName: 1, group: 1, completionStatus: 1, joinedAt: 1,
      'data.totalScore': 1, 'data.itemResults.itemIndex': 1, 'data.itemResults.maxPossibleScore': 1,
    },
  ).sort({ joinedAt: -1 }).lean();

  const rawScores = reports.map((r) => (r.data as { totalScore?: number })?.totalScore ?? 0).filter((s) => s > 0);
  const ceiling = resolveCeiling(reports, rawScores);
  const excluded = new Set((activity.excludedReportIds ?? []).map((id) => String(id)));

  res.json({
    participants: reports.map((r) => ({
      _id: String(r._id),
      name: r.participantName || '',
      group: r.group,
      status: r.completionStatus ?? 'joined',
      score: normalizeScore((r.data as { totalScore?: number })?.totalScore ?? 0, ceiling),
      joinedAt: r.joinedAt ? new Date(r.joinedAt).toISOString() : '',
      excluded: excluded.has(String(r._id)),
    })),
  });
});

router.get('/activities/:id/days', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }
  const activity = await Activity.findById(activityId, { createdByEmail: 1, managerEmail: 1, organizationId: 1 }).lean();
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  const agg = await Report.aggregate([
    { $match: { activityId: new Types.ObjectId(activityId), joinedAt: { $exists: true } } },
    {
      $group: {
        _id: { $dateToString: { date: '$joinedAt', format: '%Y-%m-%d', timezone: 'Asia/Jerusalem' } },
        participants: { $sum: 1 },
      },
    },
    { $sort: { _id: -1 } },
    { $limit: 366 },
  ]);

  res.json({ days: agg.map((d) => ({ day: d._id as string, participants: d.participants as number })) });
});

router.patch('/activities/:id/participants/exclusions', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }
  const activity = await Activity.findById(activityId);
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }
  if (isCustomerRole(req) && activity.customerEditLocked) {
    res.status(403).json({ error: 'Activity is locked for customer edits' });
    return;
  }
  const incoming: unknown[] = Array.isArray(req.body?.excludedReportIds) ? req.body.excludedReportIds : [];
  const ids = [...new Set(
    incoming.filter((id): id is string => typeof id === 'string' && Types.ObjectId.isValid(id)),
  )].map((id) => new Types.ObjectId(id));
  activity.excludedReportIds = ids;
  await activity.save();
  res.json({ excludedReportIds: ids.map((id) => String(id)) });
});

router.get('/activities/:id/pass-threshold', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }
  const activity = await Activity.findById(activityId, { passThreshold: 1, createdByEmail: 1, managerEmail: 1, organizationId: 1 }).lean();
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }
  res.json({ passThreshold: resolvePassThreshold(activity.passThreshold) });
});

router.patch('/activities/:id/pass-threshold', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }
  const activity = await Activity.findById(activityId);
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }
  if (isCustomerRole(req) && activity.customerEditLocked) {
    res.status(403).json({ error: 'Activity is locked for customer edits' });
    return;
  }
  const passThreshold = req.body?.passThreshold === null ? null : clampPassThreshold(req.body?.passThreshold);
  activity.passThreshold = passThreshold;
  await activity.save();
  res.json({ passThreshold });
});

router.get('/activities/:id/share', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }
  const activity = await Activity.findById(activityId, { statsShareToken: 1, createdByEmail: 1, managerEmail: 1, organizationId: 1 }).lean();
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }
  res.json({ token: activity.statsShareToken ?? null });
});

router.post('/activities/:id/share', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }
  const activity = await Activity.findById(activityId);
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }
  if (isCustomerRole(req) && activity.customerEditLocked) {
    res.status(403).json({ error: 'Activity is locked for customer edits' });
    return;
  }
  activity.statsShareToken = crypto.randomBytes(24).toString('base64url');
  await activity.save();
  res.json({ token: activity.statsShareToken });
});

router.delete('/activities/:id/share', async (req: Request<{ id: string }>, res: Response) => {
  const activityId = req.params.id;
  if (!Types.ObjectId.isValid(activityId)) {
    res.status(400).json({ error: 'Invalid activity ID' });
    return;
  }
  const activity = await Activity.findById(activityId);
  if (!activity || !(await customerCanOpenActivity(req, activity))) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }
  if (isCustomerRole(req) && activity.customerEditLocked) {
    res.status(403).json({ error: 'Activity is locked for customer edits' });
    return;
  }
  activity.statsShareToken = null;
  await activity.save();
  res.json({ token: null });
});

router.get('/audit-log', async (req: Request, res: Response) => {
  if (req.admin?.role === 'customer') {
    res.status(403).json({ error: 'Forbidden: insufficient role' });
    return;
  }
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(Number(req.query.limit) || 50, 100);
  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    AdminAuditLog.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AdminAuditLog.countDocuments(),
  ]);

  res.json({
    logs,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  });
});

export default router;
