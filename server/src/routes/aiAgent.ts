import express, { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { createdByEmailForNewResource } from '../middleware/customerScope';
import { GENERAL_BANK, GenerationRequest, KnowledgeDocument, Organization, WEB_SEARCH_LEVELS, defaultWebSearchFor, type WebSearchLevel } from '../models';
import { continueAfterPlan, regenerateStation, RequestError, sanitizePlan, saveRequest, startRequest } from '../services/aiAgent/agentRunner';
import { REQUEST_MODES, STATION_KINDS, type DraftActivity, type GenerationPlan, type RequestMode, type StationKind } from '../services/aiAgent/types';
import { logAdminAction } from './admin';

const router = Router();
const bigJson = express.json({ limit: '2mb' });

router.use(authenticateAdmin, requireRole('admin', 'super_admin'));

interface CreateBody {
  bank?: unknown;
  mode?: unknown;
  prompt?: unknown;
  stationCount?: unknown;
  activityCount?: unknown;
  durationMinutes?: unknown;
  audience?: unknown;
  language?: unknown;
  documentIds?: unknown;
  webSearch?: unknown;
  approvePlan?: unknown;
  manualKinds?: unknown;
}

function intIn(raw: unknown, min: number, max: number, fallback: number): number {
  const value = Number(raw);
  return Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

const SUMMARY_FIELDS = { prompt: 1, mode: 1, status: 1, progress: 1, costUsd: 1, actions: 1, createdAt: 1, finishedAt: 1, requestedByEmail: 1, bankKey: 1, activityIds: 1, 'settings.stationCount': 1, 'settings.activityCount': 1 };

router.get('/requests', async (_req: Request, res: Response) => {
  const requests = await GenerationRequest.find({}, SUMMARY_FIELDS).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ requests });
});

router.get('/requests/:id', async (req: Request<{ id: string }>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const request = await GenerationRequest.findById(req.params.id).lean();
  if (!request) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  res.json({ request });
});

router.post('/requests', async (req: Request<{}, {}, CreateBody>, res: Response) => {
  const { body } = req;
  const bank = String(body.bank ?? GENERAL_BANK);
  const organization = bank === GENERAL_BANK ? null : Types.ObjectId.isValid(bank) ? await Organization.findById(bank).lean() : undefined;
  if (organization === undefined || (bank !== GENERAL_BANK && !organization)) {
    res.status(400).json({ error: 'unknown_bank' });
    return;
  }
  const mode = (REQUEST_MODES as readonly string[]).includes(String(body.mode)) ? body.mode as RequestMode : null;
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 3000) : '';
  if (!mode || prompt.length < 5) {
    res.status(400).json({ error: 'mode and a request text are required' });
    return;
  }
  const manualKinds = Array.isArray(body.manualKinds)
    ? body.manualKinds.map(String).filter((k): k is StationKind => (STATION_KINDS as readonly string[]).includes(k)).slice(0, 20)
    : [];
  if (mode === 'manual' && manualKinds.length === 0) {
    res.status(400).json({ error: 'manual requests need at least one station kind' });
    return;
  }
  const documentIds = Array.isArray(body.documentIds) ? body.documentIds.map(String).filter((id) => Types.ObjectId.isValid(id)) : [];
  const webSearch: WebSearchLevel = (WEB_SEARCH_LEVELS as readonly string[]).includes(String(body.webSearch))
    ? body.webSearch as WebSearchLevel
    : defaultWebSearchFor(organization ?? null);
  const readyDocs = await KnowledgeDocument.countDocuments({
    bankKey: bank,
    status: 'ready',
    ...(documentIds.length > 0 && { _id: { $in: documentIds.map((id) => new Types.ObjectId(id)) } }),
  });
  const promptHasLink = /https:\/\/\S+/.test(prompt);
  if (readyDocs === 0 && webSearch === 'off' && !promptHasLink) {
    res.status(400).json({ error: 'empty_bank' });
    return;
  }
  const stationCount = mode === 'manual' ? manualKinds.length : intIn(body.stationCount, 1, 20, 8);
  const request = await GenerationRequest.create({
    requestedByEmail: createdByEmailForNewResource(req),
    bankKey: bank,
    organizationId: organization ? organization._id : null,
    mode,
    prompt,
    settings: {
      stationCount,
      activityCount: intIn(body.activityCount, 1, 3, 1),
      ...(body.durationMinutes !== undefined && body.durationMinutes !== '' && { durationMinutes: intIn(body.durationMinutes, 5, 180, 30) }),
      ...(typeof body.audience === 'string' && body.audience.trim() && { audience: body.audience.trim().slice(0, 300) }),
      language: body.language === 'en' ? 'en' : 'he',
      documentIds,
      webSearch,
      approvePlan: body.approvePlan === true,
      manualKinds,
    },
  });
  logAdminAction(req, 'ai_agent_request', 'generation_request', String(request._id), prompt.slice(0, 80), { mode, bank });
  startRequest(String(request._id));
  res.status(201).json({ request });
});

router.put('/requests/:id/plan', bigJson, async (req: Request<{ id: string }, {}, { plan?: GenerationPlan }>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const request = await GenerationRequest.findById(req.params.id);
  if (!request) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  if (request.status !== 'awaiting_plan') {
    res.status(409).json({ error: 'not_awaiting_plan' });
    return;
  }
  const plan = sanitizePlan(req.body.plan ?? null, {
    stationCount: 20,
    activityCount: request.settings.activityCount,
    manualKinds: [],
    evidenceIds: new Set(request.evidence.map((e) => e.id)),
    mode: 'topic',
  });
  if (plan.activities.length === 0) {
    res.status(400).json({ error: 'empty_plan' });
    return;
  }
  request.plan = plan;
  request.status = 'writing';
  request.markModified('plan');
  await request.save();
  continueAfterPlan(req.params.id);
  res.json({ request });
});

router.post('/requests/:id/stations/:activity/:station/regenerate', async (req: Request<{ id: string; activity: string; station: string }, {}, { instruction?: unknown }>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  try {
    const instruction = typeof req.body.instruction === 'string' ? req.body.instruction : undefined;
    const draft = await regenerateStation(req.params.id, Number(req.params.activity), Number(req.params.station), instruction);
    res.json({ draft });
  } catch (err) {
    const code = err instanceof RequestError ? err.code : 'ai_failed';
    res.status(code === 'not_found' ? 404 : code === 'busy' ? 409 : 502).json({ error: code });
  }
});

router.post('/requests/:id/save', bigJson, async (req: Request<{ id: string }, {}, { drafts?: DraftActivity[] }>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  try {
    const activityIds = await saveRequest(req.params.id, Array.isArray(req.body.drafts) ? req.body.drafts : undefined);
    logAdminAction(req, 'ai_agent_save', 'generation_request', req.params.id, undefined, { activityIds: activityIds.map(String) });
    res.json({ activityIds });
  } catch (err) {
    const code = err instanceof RequestError ? err.code : 'save_failed';
    res.status(code === 'not_found' ? 404 : code === 'busy' || code === 'not_ready' ? 409 : 400).json({ error: code });
  }
});

export default router;
