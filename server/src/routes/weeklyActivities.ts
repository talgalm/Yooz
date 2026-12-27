import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { createdByEmailForNewResource } from '../middleware/customerScope';
import { Organization, type IOrganization } from '../models';
import { validAudience } from '../services/audience';
import { buildNow, DEFAULT_WEEKS, MAX_WEEKS, movePublication, planOf, planWeek, proposeTopics, rebuildWeek, retryWeek, savePlan, saveTopics, scheduleFor, scheduleSeries, SERIES_LOOKAHEAD, WeeklyError, type PlanInput } from '../services/weekly/weeklyRunner';
import { publishDays } from '../services/weekly/slots';
import { MAX_BRIEF } from '../services/weekly/material';
import { parsePlanDeadline } from '../services/weekly/deadline';
import { parsePlanLesson } from '../services/weekly/weeklyLesson';
import { applyLearning, parseWeeklyLearning, sameLearning } from '../services/learning/companyLearning';
import { runLearningSweep } from '../services/learning/processRunner';
import { logAdminAction } from './admin';
import { DEFAULT_LANG, isLanguage, LANGUAGE_CODES } from '../utils/languages';

const router = Router();

router.use(authenticateAdmin, requireRole('admin', 'super_admin'));

const WEEKLY_STATUS: Record<string, number> = { not_found: 404, not_upcoming: 409, busy: 409, invalid: 400, invalid_time: 400, plan_off: 409, no_topics: 409, unit_required: 400 };

type WithOrganization = Request<{ organizationId: string; slot?: string; weeklyId?: string }> & { organization?: IOrganization; audience?: string };

async function loadOrganization(req: WithOrganization, res: Response, next: NextFunction): Promise<void> {
  const organization = Types.ObjectId.isValid(req.params.organizationId) ? await Organization.findById(req.params.organizationId).lean() : null;
  if (!organization) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const audience = validAudience(organization, req.query.audience ?? req.body?.audience);
  if (audience === null) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  req.organization = organization;
  req.audience = audience;
  next();
}

function fail(res: Response, err: unknown): void {
  if (err instanceof WeeklyError) {
    res.status(WEEKLY_STATUS[err.code] ?? 400).json({ error: err.code });
    return;
  }
  console.error('[weekly] route error', err);
  res.status(500).json({ error: 'server_error' });
}

function intIn(raw: unknown, min: number, max: number): number | null {
  const value = Number(raw);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function chosenLanguages(body: Record<string, unknown>): string[] {
  const picked = Array.isArray(body.languages) ? LANGUAGE_CODES.filter((code) => (body.languages as unknown[]).includes(code)) : [];
  return picked.length > 0 ? picked : [typeof body.language === 'string' && isLanguage(body.language) ? body.language : DEFAULT_LANG];
}

function parsePlan(body: Record<string, unknown>): PlanInput | null {
  const hasDays = (Array.isArray(body.daysOfWeek) && body.daysOfWeek.length > 0) || intIn(body.dayOfWeek, 0, 6) !== null;
  const hour = intIn(body.hour, 0, 23);
  const stationCount = intIn(body.stationCount, 1, 12);
  const learning = body.learning === undefined ? undefined : parseWeeklyLearning(body.learning);
  const deadline = parsePlanDeadline(body.deadline);
  const openingLesson = parsePlanLesson(body.openingLesson);
  if (!hasDays || hour === null || stationCount === null || learning === null || deadline === null || openingLesson === null) return null;
  return {
    ...deadline,
    ...openingLesson,
    enabled: body.enabled === true,
    daysOfWeek: publishDays(body.daysOfWeek, body.dayOfWeek),
    hour,
    stationCount,
    languages: chosenLanguages(body),
    notifyWorkers: body.notifyWorkers !== false,
    brief: typeof body.brief === 'string' ? body.brief.trim().slice(0, MAX_BRIEF) : '',
    weeks: intIn(body.weeks, 1, MAX_WEEKS) ?? DEFAULT_WEEKS,
    ...(learning && { learning }),
  };
}

router.get('/:organizationId', loadOrganization, async (req: WithOrganization, res: Response) => {
  try {
    res.json(await scheduleFor(req.organization!, req.audience!));
  } catch (err) {
    fail(res, err);
  }
});

router.put('/:organizationId/plan', loadOrganization, async (req: WithOrganization, res: Response) => {
  const input = parsePlan(req.body ?? {});
  if (!input) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  try {
    const before = planOf(req.organization!, req.audience!).learning;
    await savePlan(req.organization!, req.audience!, input, createdByEmailForNewResource(req));
    if (input.learning && !sameLearning(before, input.learning)) {
      await applyLearning(req.organization!._id, input.learning, new Date(), req.audience!);
      void runLearningSweep().catch((err) => console.error('[learning] sweep after a settings change failed', err));
    }
    logAdminAction(req, input.enabled ? 'weekly_plan_saved' : 'weekly_plan_paused', 'organization', req.params.organizationId, req.organization!.name, { ...input });
    res.json(await scheduleFor((await Organization.findById(req.params.organizationId).lean())!, req.audience!));
  } catch (err) {
    fail(res, err);
  }
});

router.put('/:organizationId/weeks/:slot', loadOrganization, async (req: WithOrganization, res: Response) => {
  const slot = new Date(String(req.params.slot));
  if (Number.isNaN(slot.getTime())) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  try {
    await planWeek(req.organization!, req.audience!, slot, { topic: typeof req.body?.topic === 'string' ? req.body.topic : '', skipped: req.body?.skipped === true });
    res.json(await scheduleFor(req.organization!, req.audience!));
  } catch (err) {
    fail(res, err);
  }
});

function slotOf(req: WithOrganization, res: Response): Date | null {
  const slot = new Date(String(req.params.slot));
  if (!Number.isNaN(slot.getTime())) return slot;
  res.status(400).json({ error: 'invalid' });
  return null;
}

router.post('/:organizationId/weeks/:slot/rebuild', loadOrganization, async (req: WithOrganization, res: Response) => {
  const slot = slotOf(req, res);
  if (!slot) return;
  try {
    await rebuildWeek(req.organization!, req.audience!, slot);
    logAdminAction(req, 'weekly_week_rebuilt', 'organization', req.params.organizationId, req.organization!.name, { slot });
    res.json(await scheduleFor(req.organization!, req.audience!));
  } catch (err) {
    fail(res, err);
  }
});

router.put('/:organizationId/weeks/:slot/time', loadOrganization, async (req: WithOrganization, res: Response) => {
  const slot = new Date(String(req.params.slot));
  if (Number.isNaN(slot.getTime())) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  try {
    const time = req.body?.reset === true ? null : { day: req.body?.day, hour: req.body?.hour };
    await movePublication(req.organization!, req.audience!, slot, time);
    res.json(await scheduleFor(req.organization!, req.audience!));
  } catch (err) {
    fail(res, err);
  }
});

router.post('/:organizationId/series', loadOrganization, async (req: WithOrganization, res: Response) => {
  const activityIds = Array.isArray(req.body?.activityIds) ? req.body.activityIds.map(String).slice(0, 12) : [];
  try {
    const slots = await scheduleSeries(req.organization!, req.audience!, activityIds);
    res.json({ slots, ...(await scheduleFor(req.organization!, req.audience!)) });
  } catch (err) {
    fail(res, err);
  }
});

router.get('/:organizationId/topics', loadOrganization, async (req: WithOrganization, res: Response) => {
  try {
    res.json({ weeks: await proposeTopics(req.organization!, req.audience!) });
  } catch (err) {
    fail(res, err);
  }
});

function parseApprovedWeeks(body: unknown): { slot: Date; topic: string }[] | null {
  const weeks = (body as { weeks?: unknown } | null)?.weeks;
  if (!Array.isArray(weeks) || weeks.length === 0 || weeks.length > SERIES_LOOKAHEAD) return null;
  const parsed = weeks.map((week) => ({ slot: new Date(String(week?.slot)), topic: typeof week?.topic === 'string' ? week.topic : '' }));
  return parsed.every((week) => !Number.isNaN(week.slot.getTime()) && week.topic.trim()) ? parsed : null;
}

router.put('/:organizationId/topics', loadOrganization, async (req: WithOrganization, res: Response) => {
  const weeks = parseApprovedWeeks(req.body);
  if (!weeks) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  try {
    const planned = await saveTopics(req.organization!, req.audience!, weeks);
    logAdminAction(req, 'weekly_topics_planned', 'organization', req.params.organizationId, req.organization!.name, { planned });
    res.json({ planned, ...(await scheduleFor(req.organization!, req.audience!)) });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/:organizationId/build', loadOrganization, async (req: WithOrganization, res: Response) => {
  try {
    const id = await buildNow(req.organization!, req.audience!, typeof req.body?.topic === 'string' ? req.body.topic : '');
    logAdminAction(req, 'weekly_build_now', 'organization', req.params.organizationId, req.organization!.name, { weeklyId: id });
    res.status(201).json(await scheduleFor(req.organization!, req.audience!));
  } catch (err) {
    fail(res, err);
  }
});

router.post('/:organizationId/weeks/:weeklyId/retry', loadOrganization, async (req: WithOrganization, res: Response) => {
  try {
    await retryWeek(req.organization!, String(req.params.weeklyId));
    res.json(await scheduleFor(req.organization!, req.audience!));
  } catch (err) {
    fail(res, err);
  }
});

export default router;
