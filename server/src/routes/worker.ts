import { Router, Request, Response } from 'express';
import { authenticateWorker } from '../middleware/workerAuth';
import { LearningActionError, employeeForWorker, lessonFor, markLessonRead, resultFor, retestSessionFor, workerHomeFor } from '../services/learning/processRunner';
import { WeeklyError, weeklySessionFor } from '../services/weekly/weeklyRunner';
import { weeklyStartStatus } from '../services/weekly/deadline';
import { WorkerAccountError, accessAttemptKey, loginWorker, organizationForInvite, registerWorker, requestPasswordReset, resetPassword, verifyWorkerClaim, workerIdFromRequest } from '../services/workerAccounts';
import { createRateLimiter } from '../utils/participantRateLimit';
import { readLang } from '../utils/requestLang';
import { audienceName } from '../services/audience';
import { isWorkerLanguage, setWorkerLanguage } from '../services/workerLanguage';

const router = Router();

const isRateLimited = createRateLimiter({ perParticipant: 60, perAnonymous: 120, perAddress: 600 }, workerIdFromRequest);
const isAccessLimited = createRateLimiter({ perParticipant: 10, perAnonymous: 30, perAddress: 100 }, accessAttemptKey);

const ACCOUNT_STATUS: Record<WorkerAccountError['code'], number> = {
  invalid_invite: 404,
  invalid_email: 400,
  invalid_phone: 400,
  email_taken: 409,
  phone_taken: 409,
  weak_password: 400,
  bad_credentials: 401,
  invalid_reset: 410,
  invalid_code: 400,
  code_expired: 410,
  send_failed: 502,
};

const LEARNING_STATUS: Record<LearningActionError['code'], number> = {
  not_found: 404,
  expired: 410,
  done: 409,
  not_available: 409,
  invalid: 400,
  busy: 409,
  lesson_first: 409,
};

function handle(res: Response, err: unknown): void {
  if (err instanceof WorkerAccountError) {
    res.status(ACCOUNT_STATUS[err.code]).json({ error: err.code });
    return;
  }
  if (err instanceof LearningActionError) {
    res.status(LEARNING_STATUS[err.code]).json({ error: err.code });
    return;
  }
  if (err instanceof WeeklyError) {
    res.status(weeklyStartStatus(err.code)).json({ error: err.code });
    return;
  }
  console.error('[worker] error', err);
  res.status(500).json({ error: 'server_error' });
}

router.use((req: Request, res: Response, next) => {
  if (isRateLimited(req)) {
    res.status(429).json({ error: 'rate_limited' });
    return;
  }
  next();
});

function limitAccess(req: Request, res: Response, next: () => void): void {
  if (isAccessLimited(req)) {
    res.status(429).json({ error: 'rate_limited' });
    return;
  }
  next();
}

router.get('/invite/:token', async (req: Request<{ token: string }>, res: Response) => {
  try {
    const organization = await organizationForInvite(req.params.token);
    const unit = typeof req.query.place === 'string' ? req.query.place : '';
    const place = unit ? audienceName(organization, `dept:${unit}`) ?? audienceName(organization, `site:${unit}`) : null;
    res.json({ organization: { name: organization.name, logoUrl: organization.logoUrl ?? null, login: organization.workerLogin ?? 'email' }, place });
  } catch (err) {
    handle(res, err);
  }
});

function registrationFrom(req: Request) {
  return { inviteToken: req.body?.inviteToken, login: req.body?.login ?? req.body?.email, password: req.body?.password, language: req.body?.language, name: req.body?.name, place: req.body?.place };
}

router.post('/register', limitAccess, async (req: Request, res: Response) => {
  try {
    res.json(await registerWorker(registrationFrom(req)));
  } catch (err) {
    handle(res, err);
  }
});

router.post('/register/verify', limitAccess, async (req: Request, res: Response) => {
  try {
    res.json(await verifyWorkerClaim({ ...registrationFrom(req), code: req.body?.code }));
  } catch (err) {
    handle(res, err);
  }
});

router.post('/login', limitAccess, async (req: Request, res: Response) => {
  try {
    res.json(await loginWorker({ login: req.body?.login ?? req.body?.email, password: req.body?.password }));
  } catch (err) {
    handle(res, err);
  }
});

router.post('/forgot', limitAccess, async (req: Request, res: Response) => {
  try {
    await requestPasswordReset(req.body?.login ?? req.body?.email);
    res.json({ ok: true });
  } catch (err) {
    handle(res, err);
  }
});

router.post('/reset', limitAccess, async (req: Request, res: Response) => {
  try {
    res.json(await resetPassword({ token: req.body?.token, password: req.body?.password }));
  } catch (err) {
    handle(res, err);
  }
});

router.get('/home', authenticateWorker, async (req: Request, res: Response) => {
  try {
    const employee = await employeeForWorker(req.worker!.employeeId, req.worker!.organizationId);
    res.json(await workerHomeFor(employee));
  } catch (err) {
    handle(res, err);
  }
});

router.get('/lessons/:processId', authenticateWorker, async (req: Request<{ processId: string }>, res: Response) => {
  try {
    const employee = await employeeForWorker(req.worker!.employeeId, req.worker!.organizationId);
    res.json(await lessonFor(employee, req.params.processId));
  } catch (err) {
    handle(res, err);
  }
});

router.post('/lessons/:processId/read', authenticateWorker, async (req: Request<{ processId: string }>, res: Response) => {
  try {
    const employee = await employeeForWorker(req.worker!.employeeId, req.worker!.organizationId);
    res.json(await markLessonRead(employee, req.params.processId));
  } catch (err) {
    handle(res, err);
  }
});

router.get('/results/:processId', authenticateWorker, async (req: Request<{ processId: string }>, res: Response) => {
  try {
    const employee = await employeeForWorker(req.worker!.employeeId, req.worker!.organizationId);
    res.json(await resultFor(employee, req.params.processId));
  } catch (err) {
    handle(res, err);
  }
});

router.post('/retests/:processId/start', authenticateWorker, async (req: Request<{ processId: string }>, res: Response) => {
  try {
    const employee = await employeeForWorker(req.worker!.employeeId, req.worker!.organizationId);
    res.json(await retestSessionFor(employee, req.params.processId, readLang(req)));
  } catch (err) {
    handle(res, err);
  }
});

router.post('/weekly/:weeklyId/start', authenticateWorker, async (req: Request<{ weeklyId: string }>, res: Response) => {
  try {
    const employee = await employeeForWorker(req.worker!.employeeId, req.worker!.organizationId);
    res.json(await weeklySessionFor(employee, req.params.weeklyId, readLang(req)));
  } catch (err) {
    handle(res, err);
  }
});

router.put('/language', authenticateWorker, async (req: Request, res: Response) => {
  const language = req.body?.language;
  if (!isWorkerLanguage(language)) {
    res.status(400).json({ error: 'invalid_language' });
    return;
  }
  try {
    const employee = await employeeForWorker(req.worker!.employeeId, req.worker!.organizationId);
    await setWorkerLanguage(employee._id, language);
    res.json({ language });
  } catch (err) {
    handle(res, err);
  }
});

export default router;
