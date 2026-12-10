import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { createdByEmailForNewResource } from '../middleware/customerScope';
import { Organization, type IOrganization } from '../models';
import { buildNow, DEFAULT_PLAN, movePublication, planTopics, planWeek, retryWeek, savePlan, scheduleFor, scheduleSeries, WeeklyError, type PlanInput } from '../services/weekly/weeklyRunner';
import { logAdminAction } from './admin';

const router = Router();

router.use(authenticateAdmin, requireRole('admin', 'super_admin'));

const WEEKLY_STATUS: Record<string, number> = { not_found: 404, not_upcoming: 409, busy: 409, invalid: 400, invalid_time: 400, plan_off: 409, no_topics: 409 };

type WithOrganization = Request<{ organizationId: string; slot?: string; weeklyId?: string }> & { organization?: IOrganization };

async function loadOrganization(req: WithOrganization, res: Response, next: NextFunction): Promise<void> {
  const organization = Types.ObjectId.isValid(req.params.organizationId) ? await Organization.findById(req.params.organizationId).lean() : null;
  if (!organization) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  req.organization = organization;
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

function parsePlan(body: Record<string, unknown>): PlanInput | null {
  const dayOfWeek = intIn(body.dayOfWeek, 0, 6);
  const hour = intIn(body.hour, 0, 23);
  const stationCount = intIn(body.stationCount, 3, 12);
  if (dayOfWeek === null || hour === null || stationCount === null) return null;
  const learning = (body.learning && typeof body.learning === 'object' ? body.learning : {}) as Record<string, unknown>;
  return {
    enabled: body.enabled === true,
    dayOfWeek,
    hour,
    stationCount,
    language: body.language === 'en' ? 'en' : 'he',
    notifyWorkers: body.notifyWorkers !== false,
    learning: { enabled: learning.enabled !== false, passMark: intIn(learning.passMark, 1, 100) ?? DEFAULT_PLAN.learning.passMark },
  };
}

router.get('/:organizationId', loadOrganization, async (req: WithOrganization, res: Response) => {
  try {
    res.json(await scheduleFor(req.organization!));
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
    await savePlan(req.organization!, input, createdByEmailForNewResource(req));
    logAdminAction(req, input.enabled ? 'weekly_plan_saved' : 'weekly_plan_paused', 'organization', req.params.organizationId, req.organization!.name, { ...input });
    res.json(await scheduleFor((await Organization.findById(req.params.organizationId).lean())!));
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
    await planWeek(req.organization!, slot, { topic: typeof req.body?.topic === 'string' ? req.body.topic : '', skipped: req.body?.skipped === true });
    res.json(await scheduleFor(req.organization!));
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
    await movePublication(req.organization!, slot, time);
    res.json(await scheduleFor(req.organization!));
  } catch (err) {
    fail(res, err);
  }
});

router.post('/:organizationId/series', loadOrganization, async (req: WithOrganization, res: Response) => {
  const activityIds = Array.isArray(req.body?.activityIds) ? req.body.activityIds.map(String).slice(0, 12) : [];
  try {
    const slots = await scheduleSeries(req.organization!, activityIds);
    res.json({ slots, ...(await scheduleFor(req.organization!)) });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/:organizationId/topics', loadOrganization, async (req: WithOrganization, res: Response) => {
  try {
    const planned = await planTopics(req.organization!);
    logAdminAction(req, 'weekly_topics_planned', 'organization', req.params.organizationId, req.organization!.name, { planned });
    res.json({ planned, ...(await scheduleFor(req.organization!)) });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/:organizationId/build', loadOrganization, async (req: WithOrganization, res: Response) => {
  try {
    const id = await buildNow(req.organization!, typeof req.body?.topic === 'string' ? req.body.topic : '');
    logAdminAction(req, 'weekly_build_now', 'organization', req.params.organizationId, req.organization!.name, { weeklyId: id });
    res.status(201).json(await scheduleFor(req.organization!));
  } catch (err) {
    fail(res, err);
  }
});

router.post('/:organizationId/weeks/:weeklyId/retry', loadOrganization, async (req: WithOrganization, res: Response) => {
  try {
    await retryWeek(req.organization!, String(req.params.weeklyId));
    res.json(await scheduleFor(req.organization!));
  } catch (err) {
    fail(res, err);
  }
});

export default router;
