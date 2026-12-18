import { Router, Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { authenticateApiKey } from '../middleware/apiKeyAuth';
import { Activity, Employee, LearningProcess } from '../models';
import { apiProcess } from '../services/integrations/apiViews';
import { ExternalResultError, parseExternalResult, submitExternalResult } from '../services/learning/externalResults';
import { companyKnowledge, workerKnowledge } from '../services/learning/knowledgeStore';
import { LEARNING_STATUSES, type LearningStatus } from '../services/learning/types';
import { createRateLimiter } from '../utils/participantRateLimit';

const router = Router();

const isRateLimited = createRateLimiter({ perParticipant: 120, perAnonymous: 120, perAddress: 120 }, () => null);
const MAX_LIST = 200;

router.use((req: Request, res: Response, next: NextFunction) => {
  if (isRateLimited(req)) {
    res.status(429).json({ error: 'rate_limited' });
    return;
  }
  next();
});
router.use(authenticateApiKey);

function orgId(req: Request): string {
  return req.apiOrganization?.id ?? '';
}

async function workerByRef(organizationId: string, ref: string) {
  const filter = Types.ObjectId.isValid(ref) ? { _id: ref } : ref.includes('@') ? { email: ref.trim().toLowerCase() } : { phone: ref.trim() };
  return Employee.findOne({ organizationId, ...filter }, { name: 1, email: 1, phone: 1, username: 1, registeredAt: 1, createdAt: 1 }).lean();
}

router.get('/workers', async (req: Request, res: Response) => {
  const workers = await Employee.find({ organizationId: orgId(req) }, { name: 1, email: 1, phone: 1, username: 1, registeredAt: 1, lastLoginAt: 1, createdAt: 1 }).sort({ createdAt: 1 }).lean();
  res.json({
    workers: workers.map((w) => ({
      id: String(w._id),
      name: w.name,
      email: w.email ?? null,
      phone: w.phone ?? null,
      registered: Boolean(w.username),
      registeredAt: w.registeredAt ?? null,
      lastLoginAt: w.lastLoginAt ?? null,
      createdAt: w.createdAt,
    })),
  });
});

router.get('/workers/:ref/knowledge', async (req: Request<{ ref: string }>, res: Response) => {
  const worker = await workerByRef(orgId(req), req.params.ref);
  if (!worker) {
    res.status(404).json({ error: 'worker_not_found' });
    return;
  }
  const knowledge = await workerKnowledge(orgId(req), String(worker._id));
  if (!knowledge) {
    res.status(404).json({ error: 'worker_not_found' });
    return;
  }
  res.json({
    worker: knowledge.worker,
    summary: knowledge.summary,
    topics: knowledge.topics.map((t) => ({ ...t, history: t.history.map((h) => ({ ...h, activity: h.activityId ? knowledge.activityNames[h.activityId] ?? null : null })) })),
    events: knowledge.events,
  });
});

router.get('/knowledge', async (req: Request, res: Response) => {
  const knowledge = await companyKnowledge(orgId(req));
  res.json(knowledge);
});

router.get('/learning', async (req: Request, res: Response) => {
  const filter: Record<string, unknown> = { organizationId: orgId(req) };
  const status = String(req.query.status ?? '');
  if (status) {
    if (!(LEARNING_STATUSES as readonly string[]).includes(status)) {
      res.status(400).json({ error: `status must be one of ${LEARNING_STATUSES.join(', ')}` });
      return;
    }
    filter.status = status as LearningStatus;
  }
  if (req.query.since) {
    const since = new Date(String(req.query.since));
    if (Number.isNaN(since.getTime())) {
      res.status(400).json({ error: 'since must be an ISO date' });
      return;
    }
    filter.updatedAt = { $gte: since };
  }
  const limit = Math.min(MAX_LIST, Math.max(1, Number(req.query.limit) || 50));
  const processes = await LearningProcess.find(filter, { log: 0, lesson: 0, external: 0, rounds: 0, 'retest.questions': 0, 'retest.statements': 0, 'retest.stations': 0 }).sort({ updatedAt: -1 }).limit(limit).lean();
  const [activities, employees] = await Promise.all([
    Activity.find({ _id: { $in: processes.map((p) => p.activityId) } }, { name: 1 }).lean(),
    Employee.find({ _id: { $in: processes.map((p) => p.employeeId).filter((id): id is Types.ObjectId => Boolean(id)) } }, { name: 1, email: 1, phone: 1 }).lean(),
  ]);
  const names = new Map(activities.map((a) => [String(a._id), a.name]));
  const workers = new Map(employees.map((e) => [String(e._id), e]));
  res.json({ processes: processes.map((p) => apiProcess(p, names.get(String(p.activityId)) ?? '', p.employeeId ? workers.get(String(p.employeeId)) ?? null : null)) });
});

router.get('/tests', async (req: Request, res: Response) => {
  const tests = await Activity.find({ organizationId: orgId(req), 'learning.enabled': true, learningRetestOf: { $exists: false } }, { name: 1, code: 1 }).lean();
  res.json({ tests: tests.map((t) => ({ id: String(t._id), name: t.name, code: t.code })) });
});

router.post('/results', async (req: Request, res: Response) => {
  const { value, error } = parseExternalResult(req.body);
  if (error || !value) {
    res.status(400).json({ error });
    return;
  }
  try {
    const result = await submitExternalResult(orgId(req), value);
    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (err) {
    if (err instanceof ExternalResultError) {
      res.status(err.code === 'process_open' ? 409 : err.code === 'test_not_found' ? 404 : 422).json({ error: err.code, ...(err.processId && { processId: err.processId }) });
      return;
    }
    console.error('[api] result intake failed', err);
    res.status(500).json({ error: 'server_error' });
  }
});

export default router;
