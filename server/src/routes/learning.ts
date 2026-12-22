import { Router, Request, Response } from 'express';
import { LearningActionError, personalLesson, personalLessonRead, personalResult, workerHome, sendPersonalLinks, setLanguageByToken, startRetestSession, startWeeklySession } from '../services/learning/processRunner';
import { isWorkerLanguage } from '../services/workerLanguage';
import { WeeklyError } from '../services/weekly/weeklyRunner';
import { weeklyStartStatus } from '../services/weekly/deadline';
import { createRateLimiter } from '../utils/participantRateLimit';
import { readLang } from '../utils/requestLang';

const router = Router();

const isRateLimited = createRateLimiter({ perParticipant: 30, perAnonymous: 30, perAddress: 120 }, () => null);
const isLinkRequestLimited = createRateLimiter({ perParticipant: 5, perAnonymous: 5, perAddress: 5 }, () => null);

const STATUS_FOR: Record<LearningActionError['code'], number> = {
  not_found: 404,
  expired: 410,
  done: 409,
  not_available: 409,
  invalid: 400,
  busy: 409,
  lesson_first: 409,
};

function handle(res: Response, err: unknown): void {
  if (err instanceof LearningActionError) {
    res.status(STATUS_FOR[err.code]).json({ error: err.code });
    return;
  }
  if (err instanceof WeeklyError) {
    res.status(weeklyStartStatus(err.code)).json({ error: err.code });
    return;
  }
  console.error('[learning] personal area error', err);
  res.status(500).json({ error: 'server_error' });
}

router.use((req: Request, res: Response, next) => {
  if (isRateLimited(req)) {
    res.status(429).json({ error: 'rate_limited' });
    return;
  }
  next();
});

router.post('/link', async (req: Request, res: Response) => {
  if (isLinkRequestLimited(req)) {
    res.status(429).json({ error: 'rate_limited' });
    return;
  }
  try {
    await sendPersonalLinks(req.body?.email);
    res.json({ ok: true });
  } catch (err) {
    handle(res, err);
  }
});

router.get('/:token', async (req: Request<{ token: string }>, res: Response) => {
  try {
    res.json(await workerHome(req.params.token));
  } catch (err) {
    handle(res, err);
  }
});

router.get('/:token/lessons/:processId', async (req: Request<{ token: string; processId: string }>, res: Response) => {
  try {
    res.json(await personalLesson(req.params.token, req.params.processId));
  } catch (err) {
    handle(res, err);
  }
});

router.post('/:token/lessons/:processId/read', async (req: Request<{ token: string; processId: string }>, res: Response) => {
  try {
    res.json(await personalLessonRead(req.params.token, req.params.processId));
  } catch (err) {
    handle(res, err);
  }
});

router.get('/:token/results/:processId', async (req: Request<{ token: string; processId: string }>, res: Response) => {
  try {
    res.json(await personalResult(req.params.token, req.params.processId));
  } catch (err) {
    handle(res, err);
  }
});

router.post('/:token/retests/:processId/start', async (req: Request<{ token: string; processId: string }>, res: Response) => {
  try {
    const session = await startRetestSession(req.params.token, req.params.processId, readLang(req));
    res.json(session);
  } catch (err) {
    handle(res, err);
  }
});

router.put('/:token/language', async (req: Request<{ token: string }>, res: Response) => {
  const language = req.body?.language;
  if (!isWorkerLanguage(language)) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  try {
    await setLanguageByToken(req.params.token, language);
    res.json({ language });
  } catch (err) {
    handle(res, err);
  }
});

router.post('/:token/weekly/:weeklyId/start', async (req: Request<{ token: string; weeklyId: string }>, res: Response) => {
  try {
    res.json(await startWeeklySession(req.params.token, req.params.weeklyId, readLang(req)));
  } catch (err) {
    handle(res, err);
  }
});

export default router;
