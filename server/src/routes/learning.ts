import { Router, Request, Response } from 'express';
import { LearningActionError, personalArea, personalLesson, startRetestSession } from '../services/learning/processRunner';
import { createRateLimiter } from '../utils/participantRateLimit';
import { readLang } from '../utils/requestLang';

const router = Router();

const isRateLimited = createRateLimiter({ perParticipant: 30, perAnonymous: 30, perAddress: 120 }, () => null);

const STATUS_FOR: Record<LearningActionError['code'], number> = {
  not_found: 404,
  expired: 410,
  done: 409,
  not_available: 409,
  invalid: 400,
  busy: 409,
};

function handle(res: Response, err: unknown): void {
  if (err instanceof LearningActionError) {
    res.status(STATUS_FOR[err.code]).json({ error: err.code });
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

router.get('/:token', async (req: Request<{ token: string }>, res: Response) => {
  try {
    res.json(await personalArea(req.params.token));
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

router.post('/:token/retests/:processId/start', async (req: Request<{ token: string; processId: string }>, res: Response) => {
  try {
    const session = await startRetestSession(req.params.token, req.params.processId, readLang(req));
    res.json(session);
  } catch (err) {
    handle(res, err);
  }
});

export default router;
