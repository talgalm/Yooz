import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ActivityConfigResponse, type GameDesign, JwtPayload } from '../types';
import { JWT_SECRET } from '../config';
import { authenticateToken } from '../middleware/auth';
import { Activity, Report, Game, Station, Mission, CustomTheme } from '../models';
import mongoose from 'mongoose';
import { stationIndexFor } from '../utils/stationIndex';
import { progressUpdateFor } from '../utils/progressUpdate';
import { subscribe, sendLockEvent } from '../utils/lockBroadcaster';
import { getParticipantCount } from '../utils/participantCountCache';
import { getOrderSurveyLiveState } from '../utils/orderSurveySession';
import { getGroupStatus } from '../utils/groupStatus';
import { ownReportFilter } from '../utils/participantAuth';
import { organizerContactsOf } from '../utils/organizerContacts';
import { resolveCeiling, normalizeScore } from '../utils/scoreNormalization';
import { startOfTodayIsrael } from '../utils/israelTime';
import { readLang } from '../utils/requestLang';
import { isLanguage } from '../utils/languages';
import { isWorkerLanguage, setWorkerLanguage } from '../services/workerLanguage';
import { translateContent, applyTranslations } from '../services/contentTranslation';
import { participantPuzzleSettings } from '../utils/jigsawSettings';
import { withActivityGameDesign } from '../utils/gameDesign';
import { visibleOrderedIndices, popupsForServedItems, popupVisibleTo, collageVisitRoles } from '../utils/moduleItems';
import { onGroupMemberCompleted } from '../services/groupRewardService';
import { onReportCompleted } from '../services/learning/processRunner';
import { LATE_RESULT_WINDOW_MS } from '../services/learning/types';
import { requiresWorkerLogin } from '../services/workerAccounts';
import { withoutHelp } from '../services/learning/testItems';
import { failFollowUp } from '../services/learning/failNote';
import activityGroupsRouter from './activityGroups';
import { comparePointsThenTime, rankGroupTotals, rankWith } from '../utils/ranking';
import { claimsCredit, gradesOnServer, isModuleGame, regradedAnswers, withoutCredit } from '../utils/answerGrading';
import { CHARACTER_LESSON } from '../services/characterLesson/types';

const router = Router();

const activityConfigCache = new Map<string, { data: ActivityConfigResponse; expiresAt: number }>();
const ACTIVITY_CONFIG_TTL_MS = 30_000;

function publicStationSettings(
  stationType: string,
  settings: Record<string, unknown>,
  activityDesign: GameDesign | undefined,
): Record<string, unknown> {
  if (stationType === 'investigation' && settings.investigationTheme === 'activity') {
    return withActivityGameDesign(settings, activityDesign);
  }
  if (stationType !== 'avatarQuiz') return settings;
  const questions = Array.isArray(settings.questions) ? settings.questions : [];
  return {
    ...settings,
    questions: questions.map((raw) => {
      const q = (raw || {}) as Record<string, unknown>;
      return {
        text: q.text,
        mediaUrl: q.mediaUrl,
        mediaType: q.mediaType,
        hint: q.hint,
        points: q.points,
        learnMoreUrl: q.learnMoreUrl,
        level: q.level,
      };
    }),
  };
}

function withReviewedTranslations<T>(built: T, source: { translations?: Record<string, Record<string, string>> }, lang: string): T {
  const reviewed = lang === 'he' ? undefined : source.translations?.[lang];
  if (!reviewed) return built;
  return applyTranslations(built, new Map(Object.entries(reviewed)));
}

router.use(activityGroupsRouter);

router.get('/:code', async (req: Request<{ code: string }>, res: Response<ActivityConfigResponse | { error: string }>) => {
  const { code } = req.params;
  const cached = activityConfigCache.get(code);
  if (cached && cached.expiresAt > Date.now()) {
    res.json(cached.data);
    return;
  }

  const activity = await Activity.findOne({ code });
  if (!activity) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  let loginFields = activity.loginFields || [];
  let emailGoogle = activity.emailGoogle;
  let connectionType = activity.connectionType || 'single';

  if (loginFields.length === 0 && activity.loginComponent) {
    if (activity.loginComponent === 'academy') {
      loginFields = ['email'];
      emailGoogle = true;
    } else {
      loginFields = ['name'];
    }
    connectionType = 'single';
  }

  const organizerContacts = organizerContactsOf(activity);
  const data: ActivityConfigResponse = {
    code: activity.code,
    name: activity.name,
    loginFields: loginFields as ActivityConfigResponse['loginFields'],
    ...(emailGoogle && { emailGoogle: true }),
    connectionType: connectionType as ActivityConfigResponse['connectionType'],
    ...(requiresWorkerLogin({ organizationId: activity.organizationId, connectionType }) && { workerLogin: true }),
    ...(activity.status === 'preview' && { preview: true }),
    ...(connectionType === 'group' && activity.groupEntryMode && { groupEntryMode: activity.groupEntryMode }),
    groups: activity.groups || [],
    ...(activity.opening && { opening: { type: activity.opening.type, url: activity.opening.url } }),
    ...(activity.clientLogoUrl && { clientLogoUrl: activity.clientLogoUrl }),
    ...(activity.scheduledStart && { scheduledStart: activity.scheduledStart.toISOString() }),
    ...(activity.scheduledEnd && { scheduledEnd: activity.scheduledEnd.toISOString() }),
    ...(activity.module && { moduleType: activity.module.type }),
    ...(activity.isContinuous && { isContinuous: true }),
    ...(organizerContacts.length > 0 && { organizerContacts }),
    ...(activity.helpCategoriesDisabled?.length && { helpCategoriesDisabled: activity.helpCategoriesDisabled }),
    ...(activity.helpCategoryResponses && Object.keys(activity.helpCategoryResponses).length > 0 && {
      helpCategoryResponses: activity.helpCategoryResponses,
    }),
    ...(activity.helpOtherCategoryEnabled === true && { helpOtherCategoryEnabled: true }),
    ...(activity.languages?.length && { languages: activity.languages }),
    ...(activity.defaultLanguage && activity.languages?.includes(activity.defaultLanguage) && { defaultLanguage: activity.defaultLanguage }),
  };

  activityConfigCache.set(code, { data, expiresAt: Date.now() + ACTIVITY_CONFIG_TTL_MS });
  res.json(data);
});

router.get('/:code/module', async (req: Request<{ code: string }>, res: Response) => {
  const activity = await Activity.findOne({ code: req.params.code }).lean();

  if (!activity) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  if (!activity.module) {
    res.status(404).json({ error: 'No module configured for this activity' });
    return;
  }

  let participantGroup = req.query.group as string | undefined;

  if (activity.connectionType === 'group' && activity.groupEntryMode === 'selfService') {
    const authHeader = req.headers.authorization;
    const token = authHeader?.split(' ')[1];
    if (!token) {
      res.status(401).json({ error: 'group_auth_required' });
      return;
    }
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
      if (decoded.activityCode !== req.params.code || !decoded.group) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      const status = await getGroupStatus(activity, decoded.group);
      if (!status?.canProceed) {
        res.status(403).json({ error: 'group_not_ready', ...status });
        return;
      }
      participantGroup = decoded.group;
    } catch {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
  }

  if (activity.module.type === 'mission' && activity.module.missionRef) {
    const mission = await Mission.findById(activity.module.missionRef).lean();
    if (!mission) {
      res.status(404).json({ error: 'Mission not found' });
      return;
    }
    res.json({
      code: activity.code,
      name: activity.name,
      module: {
        type: 'mission',
        mission: {
          _id: mission._id,
          name: mission.name,
          explanationScreens: mission.explanationScreens,
          puzzleConfig: mission.puzzleConfig,
          trashSortConfig: mission.trashSortConfig,
        },
      },
    });
    return;
  }

  const gameIds: string[] = [];
  const stationIds: string[] = [];
  const missionIds: string[] = [];
  for (const item of activity.module.items || []) {
    if (item.type === 'game') gameIds.push(item.ref.toString());
    else if (item.type === 'station') stationIds.push(item.ref.toString());
    else if (item.type === 'mission') missionIds.push(item.ref.toString());
  }

  const [games, stations, missions] = await Promise.all([
    gameIds.length > 0 ? Game.find({ _id: { $in: gameIds } }).lean() : [],
    stationIds.length > 0 ? Station.find({ _id: { $in: stationIds } }).lean() : [],
    missionIds.length > 0 ? Mission.find({ _id: { $in: missionIds } }).lean() : [],
  ]);

  const gameMap = new Map(games.map((g: any) => [g._id.toString(), g]));
  const stationMap = new Map(stations.map((s: any) => [s._id.toString(), s]));
  const missionMap = new Map(missions.map((m: any) => [m._id.toString(), m]));

  const servedOrder = visibleOrderedIndices(activity.module, participantGroup);
  const moduleItems = servedOrder.map((i) => activity.module!.items[i]);
  const collageRoles = collageVisitRoles(moduleItems);

  const requested = readLang(req);
  const lang = activity.languages?.includes(requested) ? requested : 'he';

  const cipherOn = activity.module.type === 'map' && activity.module.cipherEnabled === true;
  const populated = moduleItems.map((item, position) => {
    if (item.type === 'mission') {
      const data = missionMap.get(item.ref.toString());
      if (!data) return null;
      return {
        type: 'mission' as const,
        _id: data._id,
        name: data.name,
        explanationScreens: data.explanationScreens || [],
        puzzleConfig: data.puzzleConfig,
        trashSortConfig: data.trashSortConfig,
        spiderSvg: item.spiderSvg,
        ...(item.isFinal && { isFinal: true }),
        ...(item.revisitable && { revisitable: true }),
        ...(item.location && { location: item.location }),
        ...(item.mapIcon && { mapIcon: item.mapIcon }),
        ...(cipherOn && item.cipherChar && { cipherChar: item.cipherChar }),
        ...(activity.module!.type === 'map' && item.openAnywhere && { openAnywhere: true }),
        ...(activity.module!.type === 'map' && item.proximityMeters && { proximityMeters: item.proximityMeters }),
      };
    }
    const data = item.type === 'game'
      ? gameMap.get(item.ref.toString())
      : stationMap.get(item.ref.toString());
    if (!data) return null;
    if (item.type === 'game') {
      return withReviewedTranslations({
        type: 'game' as const,
        _id: data._id,
        name: data.name,
        gameType: data.type,
        description: data.description,
        settings: withActivityGameDesign(participantPuzzleSettings(data.type, data.settings || {}), activity.module!.gameDesign),
        spiderSvg: item.spiderSvg,
        ...(item.isFinal && { isFinal: true }),
        ...(item.revisitable && { revisitable: true }),
        ...(item.location && { location: item.location }),
        ...(item.mapIcon && { mapIcon: item.mapIcon }),
        ...(cipherOn && item.cipherChar && { cipherChar: item.cipherChar }),
        ...(activity.module!.type === 'map' && item.openAnywhere && { openAnywhere: true }),
        ...(activity.module!.type === 'map' && item.proximityMeters && { proximityMeters: item.proximityMeters }),
      }, data, lang);
    } else {
      return withReviewedTranslations({
        type: 'station' as const,
        _id: data._id,
        name: item.collageSplit?.partName || data.name,
        stationType: data.type,
        description: data.description,
        settings: publicStationSettings(data.type, data.settings || {}, activity.module!.gameDesign),
        spiderSvg: item.spiderSvg,
        ...(item.isFinal && { isFinal: true }),
        ...(item.revisitable && { revisitable: true }),
        ...(item.collageSplit && { collageSplit: { ...item.collageSplit, ...collageRoles[position] } }),
        ...(item.location && { location: item.location }),
        ...(item.mapIcon && { mapIcon: item.mapIcon }),
        ...(cipherOn && item.cipherChar && { cipherChar: item.cipherChar }),
        ...(activity.module!.type === 'map' && item.openAnywhere && { openAnywhere: true }),
        ...(activity.module!.type === 'map' && item.proximityMeters && { proximityMeters: item.proximityMeters }),
      }, data, lang);
    }
  });
  const learningTest = activity.learning?.enabled === true || Boolean(activity.learningRetestOf);
  const learningFollowUp = learningTest ? await failFollowUp(activity) : null;
  const populatedItems = populated.flatMap((item, position) => (item ? [{ ...(learningTest ? withoutHelp(item) : item), stationIndex: servedOrder[position] }] : []));
  const servedIndices = servedOrder.filter((_, position) => populated[position]);

  let filteredPopups: typeof activity.module.popups = [];
  if (activity.module.popups && activity.module.popups.length > 0) {
    const reportCount = await getParticipantCount(activity._id, activity.dailyReset === true);
    filteredPopups = activity.module.popups.filter((p) => {
      if (!p.enabled) return false;
      if (!popupVisibleTo(p, participantGroup, activity.module?.groupRoutes)) return false;
      if (p.condition && p.condition.type === 'participantCount') {
        return reportCount >= p.condition.threshold;
      }
      return true;
    });
  }

  let customThemeData: {
    mainColor: string;
    roadmapImage?: string;
    stationsImage?: string;
    textColor?: string;
    bgColor?: string;
    roadmapActiveNodeColor?: string;
    roadmapPathColor?: string;
    headerIconColor?: string;
  } | undefined;
  if (activity.module.theme && mongoose.isValidObjectId(activity.module.theme)) {
    const ct = await CustomTheme.findById(activity.module.theme).lean();
    if (ct) {
      customThemeData = {
        mainColor: ct.mainColor,
        roadmapImage: ct.roadmapImage,
        stationsImage: ct.stationsImage,
        textColor: ct.textColor,
        bgColor: ct.bgColor,
        roadmapActiveNodeColor: ct.roadmapActiveNodeColor,
        roadmapPathColor: ct.roadmapPathColor,
        headerIconColor: ct.headerIconColor,
      };
    }
  }

  const moduleResponse = {
    type: activity.module.type,
    theme: activity.module.theme,
    customTheme: customThemeData,
    backgroundImage: activity.module.backgroundImage,
    ...(activity.module.showStationNumbers && { showStationNumbers: true }),
    ...(activity.module.showItemTitleNumbers && { showItemTitleNumbers: true }),
    ...(activity.module.proximityMeters && { proximityMeters: activity.module.proximityMeters }),
    ...(activity.module.type === 'map' && activity.module.mapDesign && { mapDesign: activity.module.mapDesign }),
    ...(activity.module.type === 'map' && activity.module.openAnywhere && { openAnywhere: true }),
    ...(activity.module.type === 'map' && activity.module.showStationNames && { showStationNames: true }),
    ...(cipherOn && { cipherEnabled: true }),
    ...(cipherOn && activity.module.cipherCode && { cipherCode: activity.module.cipherCode }),
    ...(cipherOn && activity.module.cipherCode && activity.module.cipherInPlace && { cipherInPlace: true }),
    items: populatedItems,
    popups: popupsForServedItems(filteredPopups, servedIndices).map((p) => ({
      _id: p._id,
      title: p.title,
      contentType: p.contentType || 'text',
      text: p.text,
      image: p.image,
      video: p.video,
      ...(p.sound && { sound: p.sound }),
      includeUsername: p.includeUsername === true,
      trigger: p.trigger,
    })),
  };

  res.setHeader('Cache-Control', 'no-store');
  res.json(await translateContent({
    code: activity.code,
    name: activity.name,
    module: moduleResponse,
    ...(activity.languages?.length && { languages: activity.languages }),
    guidelines: activity.guidelines || undefined,
    customInstructions: activity.customInstructions || undefined,
    ...(activity.clientLogoUrl && { clientLogoUrl: activity.clientLogoUrl }),
    ...(activity.isContinuous && { isContinuous: true }),
    leaderboardMode: activity.leaderboardMode || 'points',
    ...(activity.leaderboardAsGrade && { leaderboardAsGrade: true }),
    ...((activity.hideLeaderboardInHeader || learningTest) && { hideLeaderboardInHeader: true }),
    ...(activity.leaderboardAllGroups && { leaderboardAllGroups: true }),
    ...(activity.leaderboardGroupTotalsOnly && { leaderboardGroupTotalsOnly: true }),
    ...(activity.leaderboardAutoOpen && !learningTest && { leaderboardAutoOpen: true }),
    ...(learningTest && { learningTest: true }),
    ...(learningFollowUp && { learningFollowUp }),
    ...(activity.activityDurationMinutes && { activityDurationMinutes: activity.activityDurationMinutes }),
    ...(activity.roadmapTimerMinutes && { roadmapTimerMinutes: activity.roadmapTimerMinutes }),
    lockedFromIndex: typeof activity.lockedFromIndex === 'number' ? activity.lockedFromIndex : null,
    ...(activity.includeOnRoadmap && { includeOnRoadmap: true }),
    ...(activity.smsForCollage && { smsForCollage: true }),
  }, lang));
});

router.get('/:code/lock-stream', async (req: Request<{ code: string }>, res: Response) => {
  const activity = await Activity.findOne({ code: req.params.code });
  if (!activity) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const initial = typeof activity.lockedFromIndex === 'number' ? activity.lockedFromIndex : null;
  sendLockEvent(res, initial);

  const heartbeat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { }
  }, 25000);

  const unsubscribe = subscribe(activity.code, res, initial);
  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

router.get('/:code/leaderboard', async (req: Request<{ code: string }>, res: Response) => {
  const { code } = req.params;
  const activity = await Activity.findOne({ code });
  if (!activity) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  const isTimeMode = activity.leaderboardMode === 'time';
  const isBothMode = activity.leaderboardMode === 'both';
  const asGrade = activity.leaderboardAsGrade === true && !isTimeMode;
  const gradeScore = (raw: number, ceiling: number) => (asGrade ? normalizeScore(raw, ceiling) : raw);

  const rowLimit = activity.connectionType === 'group' ? 500 : 50;

  const currentDayOnly = activity.dailyReset === true || activity.leaderboardCurrentDayOnly !== false;
  const dateFilter: Record<string, unknown> = {};
  if (currentDayOnly) {
    dateFilter.joinedAt = { $gte: startOfTodayIsrael() };
  }

  let leaderboard;
  if (isTimeMode) {
    const reports = await Report.find(
      { activityId: activity._id, completionStatus: 'completed', sessionDurationMs: { $exists: true, $gt: 0 }, ...dateFilter },
      { participantName: 1, group: 1, sessionDurationMs: 1 }
    )
      .sort({ sessionDurationMs: 1, joinedAt: 1 })
      .limit(rowLimit)
      .lean();

    leaderboard = rankWith(
      reports.map((r) => ({ name: r.participantName, group: r.group, score: 0, durationMs: r.sessionDurationMs as number })),
      (a, b) => a.durationMs - b.durationMs,
    );
  } else if (isBothMode) {
    const reports = await Report.find(
      { activityId: activity._id, 'data.totalScore': { $exists: true }, ...dateFilter },
      { participantName: 1, group: 1, data: 1, sessionDurationMs: 1 }
    )
      .sort({ 'data.totalScore': -1, joinedAt: 1 })
      .limit(rowLimit)
      .lean();

    const ceiling = asGrade ? resolveCeiling(reports, reports.map((r) => (r.data as { totalScore?: number }).totalScore ?? 0)) : 0;
    const ranked = rankWith(
      reports.map((r) => ({
        report: r,
        score: (r.data as { totalScore?: number }).totalScore ?? 0,
        durationMs: typeof r.sessionDurationMs === 'number' ? r.sessionDurationMs : undefined,
      })),
      comparePointsThenTime,
    );
    leaderboard = ranked.map((row) => ({
      rank: row.rank,
      name: row.report.participantName,
      group: row.report.group,
      score: gradeScore(row.score, ceiling),
      durationMs: row.durationMs,
    }));
  } else {
    const reports = await Report.find(
      { activityId: activity._id, 'data.totalScore': { $exists: true }, ...dateFilter },
      { participantName: 1, group: 1, data: 1 }
    )
      .sort({ 'data.totalScore': -1, joinedAt: 1 })
      .limit(rowLimit)
      .lean();

    const ceiling = asGrade ? resolveCeiling(reports, reports.map((r) => (r.data as { totalScore?: number }).totalScore ?? 0)) : 0;
    const ranked = rankWith(
      reports.map((r) => ({ report: r, score: (r.data as { totalScore?: number }).totalScore ?? 0 })),
      (a, b) => b.score - a.score,
    );
    leaderboard = ranked.map((row) => ({
      rank: row.rank,
      name: row.report.participantName,
      group: row.report.group,
      score: gradeScore(row.score, ceiling),
    }));
  }

  let groups;
  if (activity.connectionType === 'group') {
    const agg = await Report.aggregate([
      { $match: { activityId: activity._id, group: { $type: 'string', $ne: '' }, 'data.totalScore': { $exists: true }, ...dateFilter } },
      { $group: { _id: '$group', total: { $sum: '$data.totalScore' }, members: { $sum: 1 } } },
    ]);
    groups = rankGroupTotals(
      agg.map((g) => ({ name: g._id as string, total: g.total as number, scoredCount: g.members as number, memberCount: g.members as number })),
    )
      .slice(0, 50)
      .map((g) => ({ rank: g.rank, name: g.name, score: g.averageScore, members: g.memberCount }));
  }

  res.json({ leaderboard, ...(groups && { groups }), leaderboardMode: activity.leaderboardMode || 'points', leaderboardAsGrade: asGrade });
});

type GradedActivity = Parameters<typeof gradesOnServer>[0] & { module?: { items?: Parameters<typeof isModuleGame>[0] } };

async function withServerVerdicts<T extends { itemId?: unknown; questionAnswers?: unknown }>(activity: GradedActivity | null, itemResult: T): Promise<T> {
  if (!gradesOnServer(activity) || !Array.isArray(itemResult.questionAnswers) || itemResult.questionAnswers.length === 0) return itemResult;
  const knownGame = isModuleGame(activity?.module?.items, itemResult.itemId) && mongoose.isValidObjectId(itemResult.itemId);
  const game = knownGame ? await Game.findById(itemResult.itemId, { type: 1, settings: 1 }).lean() : null;
  return { ...itemResult, questionAnswers: regradedAnswers(game, itemResult.questionAnswers) };
}

async function isLesson(itemId: unknown): Promise<boolean> {
  return mongoose.isValidObjectId(itemId) && Boolean(await Station.exists({ _id: String(itemId), type: CHARACTER_LESSON }));
}

async function recordedResult<T extends { itemId?: unknown; itemType?: unknown; score?: unknown; questionAnswers?: unknown }>(activity: GradedActivity | null, itemResult: T) {
  const lesson = itemResult.itemType !== 'game' && claimsCredit(itemResult) && (await isLesson(itemResult.itemId));
  return lesson ? withoutCredit(itemResult) : withServerVerdicts(activity, itemResult);
}

router.patch('/:code/progress', authenticateToken, async (req: Request<{ code: string }>, res: Response) => {
  const { itemResult, totalItemsCompleted, lastActiveItemIndex, runningTotal, progressOnly } = req.body;
  const { activityCode } = req.participant!;

  if (req.params.code !== activityCode) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  if (!progressOnly) {
    if (!itemResult || typeof itemResult.itemIndex !== 'number') {
      res.status(400).json({ error: 'itemResult with itemIndex is required' });
      return;
    }
  }

  const activity = await Activity.findOne({ code: activityCode })
    .select('module.type module.items.type module.items.ref module.items.groups module.groupOrders organizationId learning.enabled learningRetestOf')
    .lean();
  const updatePayload: Record<string, unknown> = progressUpdateFor(
    { lastActiveItemIndex, totalItemsCompleted, runningTotal, itemResult },
    activity?.module?.type,
  );
  let report = await Report.findOneAndUpdate(
    { ...ownReportFilter(req.participant!), completionStatus: { $ne: 'completed' } },
    updatePayload,
    { new: true, sort: { joinedAt: -1 } },
  );
  if (!report && !progressOnly && itemResult) {
    report = await Report.findOne(
      {
        ...ownReportFilter(req.participant!),
        completionStatus: 'completed',
        sessionCompletedAt: { $gte: new Date(Date.now() - LATE_RESULT_WINDOW_MS) },
      },
      null,
      { sort: { joinedAt: -1 } },
    );
  }

  if (report && !progressOnly && itemResult) {
    const stationIndex = activity?.module
      ? stationIndexFor(activity.module, req.participant!.group, itemResult.itemIndex, itemResult.itemId)
      : undefined;
    const recorded = await recordedResult(activity, itemResult);
    await Report.updateOne(
      { _id: report._id, 'data.itemResults.itemIndex': { $ne: itemResult.itemIndex } },
      { $push: { 'data.itemResults': { ...recorded, stationIndex: typeof stationIndex === 'number' ? stationIndex : undefined } } },
    );
  }

  res.json({ success: true, ...(report ? {} : { ignored: true }) });
});

router.delete('/:code/my-report', authenticateToken, async (req: Request<{ code: string }>, res: Response) => {
  const { activityCode } = req.participant!;
  if (req.params.code !== activityCode) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const activity = await Activity.findOne({ code: activityCode });
  if (!activity || !activity.isContinuous) {
    res.status(400).json({ error: 'Not a continuous activity' });
    return;
  }

  await Report.deleteMany(ownReportFilter(req.participant!));
  res.json({ success: true });
});

router.get('/:code/my-progress', authenticateToken, async (req: Request<{ code: string }>, res: Response) => {
  const { activityCode } = req.participant!;

  if (req.params.code !== activityCode) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const report = await Report.findOne(
    ownReportFilter(req.participant!),
    { completionStatus: 1, lastActiveItemIndex: 1, totalItemsCompleted: 1, data: 1 },
  ).sort({ joinedAt: -1 }).lean();

  if (!report) {
    res.json({ completionStatus: 'joined', lastActiveItemIndex: 0, totalItemsCompleted: 0 });
    return;
  }

  const data = report.data as { scores?: { gameName: string; score: number }[]; itemResults?: unknown[] };
  res.json({
    completionStatus: report.completionStatus,
    lastActiveItemIndex: report.lastActiveItemIndex,
    totalItemsCompleted: report.totalItemsCompleted,
    scores: data?.scores,
    itemResults: data?.itemResults,
  });
});

router.get('/:code/order-survey/status', authenticateToken, async (req: Request<{ code: string }>, res: Response) => {
  const { activityCode } = req.participant!;
  if (req.params.code !== activityCode) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const activity = await Activity.findOne({ code: activityCode });
  if (!activity) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  const live = await getOrderSurveyLiveState(activity);
  res.json(live);
});

router.put('/:code/language', authenticateToken, async (req: Request<{ code: string }>, res: Response) => {
  if (req.params.code !== req.participant!.activityCode) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const language = req.body?.language;
  if (typeof language !== 'string' || !isLanguage(language)) {
    res.status(400).json({ error: 'invalid_language' });
    return;
  }
  const report = await Report.findOneAndUpdate(ownReportFilter(req.participant!), { $set: { lang: language } }, { projection: { employeeId: 1 } }).lean();
  if (report?.employeeId && isWorkerLanguage(language)) await setWorkerLanguage(report.employeeId, language);
  res.json({ language });
});

router.post('/:code/scores', authenticateToken, async (req: Request<{ code: string }>, res: Response) => {
  const { scores, sessionDurationMs } = req.body;
  const { activityCode, participantName } = req.participant!;

  if (req.params.code !== activityCode) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  if (!Array.isArray(scores)) {
    res.status(400).json({ error: 'Scores must be an array' });
    return;
  }

  const isValid = scores.every((s: unknown) =>
    typeof s === 'object' && s !== null &&
    typeof (s as { gameName?: unknown }).gameName === 'string' &&
    typeof (s as { score?: unknown }).score === 'number' &&
    isFinite((s as { score: number }).score)
  );
  if (!isValid) {
    res.status(400).json({ error: 'Each score must have gameName (string) and score (number)' });
    return;
  }

  if (typeof sessionDurationMs !== 'undefined' && (typeof sessionDurationMs !== 'number' || sessionDurationMs < 0)) {
    res.status(400).json({ error: 'sessionDurationMs must be a positive number' });
    return;
  }

  const totalScore = Math.max(0, scores.reduce((sum: number, s: { score: number }) => sum + (s.score || 0), 0));

  const activity = await Activity.findOne({ code: activityCode });
  if (!activity) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }

  const ownFilter = ownReportFilter(req.participant!);
  const finished = await Report.findOne(ownFilter, { completionStatus: 1 }).sort({ joinedAt: -1 }).lean();
  if (finished?.completionStatus === 'completed') {
    res.json({ success: true, alreadyCompleted: true });
    return;
  }

  const updateOps: Record<string, unknown> = {
    'data.scores': scores,
    'data.totalScore': totalScore,
    completionStatus: 'completed',
    sessionCompletedAt: new Date(),
  };
  if (typeof sessionDurationMs === 'number') {
    updateOps.sessionDurationMs = sessionDurationMs;
  }

  const report = await Report.findOneAndUpdate(
    ownFilter,
    {
      $set: updateOps,
      $setOnInsert: {
        activityId: activity._id,
        ...(ownFilter._id ? { activityCode, participantName } : {}),
        connectionType: req.participant!.connectionType || 'single',
        ...(req.participant!.email && { email: req.participant!.email }),
        ...(req.participant!.phoneNumber && { phoneNumber: req.participant!.phoneNumber }),
        ...(req.participant!.group && { group: req.participant!.group }),
      },
    },
    { new: true, sort: { joinedAt: -1 }, upsert: true, setDefaultsOnInsert: true },
  );

  if (report.group && activity.groupEntryMode === 'selfService') {
    onGroupMemberCompleted(activity, report.group).catch((err) => {
      console.error('[groupReward] Failed to process reward:', err);
    });
  }
  if (activity.learning?.enabled || activity.learningRetestOf || (report.employeeId && activity.organizationId)) {
    onReportCompleted(activity, report).catch((err) => console.error('[learning] could not open a process', String(report._id), err));
  }

  res.json({ success: true });
});

router.post('/:code/mission-event', async (req: Request<{ code: string }>, res: Response) => {
  const { event, score } = req.body as { event?: string; score?: number };
  const validEvents = ['puzzle_completed', 'trashsort_completed'];
  if (!validEvents.includes(event ?? '')) {
    res.status(400).json({ error: 'event must be "puzzle_completed" or "trashsort_completed"' });
    return;
  }
  const inc: Record<string, number> = {};
  if (event === 'puzzle_completed') {
    inc.missionPuzzleCompletions = 1;
  } else {
    inc.missionTrashSortCompletions = 1;
    inc.missionTrashSortScoreSum = typeof score === 'number' ? score : 0;
  }
  await Activity.findOneAndUpdate({ code: req.params.code }, { $inc: inc });
  res.json({ success: true });
});

router.post('/:code/share-event', async (req: Request<{ code: string }>, res: Response) => {
  const { event } = req.body as { event?: string };
  if (event !== 'click' && event !== 'completed') {
    res.status(400).json({ error: 'event must be "click" or "completed"' });
    return;
  }

  const field = event === 'click' ? 'shareClicks' : 'shareCompleted';
  await Activity.findOneAndUpdate(
    { code: req.params.code },
    { $inc: { [field]: 1 } },
  );

  res.json({ success: true });
});

export default router;
