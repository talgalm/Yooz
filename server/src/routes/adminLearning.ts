import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { customerCanOpenActivity } from '../middleware/customerScope';
import { Activity, Employee, LearningProcess } from '../models';
import { approveProcess, cancelProcess, LearningActionError, retryProcess, startExtraRound } from '../services/learning/processRunner';
import { learningReport, learningWorkbook } from '../services/learning/report';
import { learningBlockers, sanitizeLearningSettings } from '../services/learning/settings';
import { exportLanguageOf } from '../utils/organizationLanguage';
import { logAdminAction } from './admin';

const router = Router();

router.use(authenticateAdmin, requireRole('admin', 'super_admin', 'customer'));

const OWNER_FIELDS = { name: 1, createdByEmail: 1, managerEmail: 1, learning: 1, connectionType: 1, loginFields: 1, organizationId: 1 };

async function ownedActivity(req: Request, id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  const activity = await Activity.findById(id, OWNER_FIELDS).lean();
  return activity && (await customerCanOpenActivity(req, activity)) ? activity : null;
}

async function ownedProcess(req: Request, id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  const proc = await LearningProcess.findById(id).lean();
  if (!proc) return null;
  const activity = await ownedActivity(req, String(proc.activityId));
  return activity ? { proc, activity } : null;
}

function actionError(res: Response, err: unknown): void {
  if (err instanceof LearningActionError) {
    res.status(err.code === 'not_found' ? 404 : 409).json({ error: err.code });
    return;
  }
  console.error('[learning] admin action failed', err);
  res.status(500).json({ error: 'server_error' });
}

router.get('/activities/:id', async (req: Request<{ id: string }>, res: Response) => {
  const activity = await ownedActivity(req, req.params.id);
  if (!activity) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const report = await learningReport(req.params.id);
  res.json({
    settings: activity.learning ? sanitizeLearningSettings(activity.learning) : null,
    blockers: learningBlockers(activity),
    ...report,
  });
});

router.get('/activities/:id/export', async (req: Request<{ id: string }>, res: Response) => {
  const activity = await ownedActivity(req, req.params.id);
  if (!activity) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const buffer = await learningWorkbook(activity.name, await learningReport(req.params.id), exportLanguageOf(req));
  const safeName = activity.name.replace(/[^a-zA-Z0-9֐-׿]/g, '_');
  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `${safeName}_learning_${dateStr}.xlsx`;
  const asciiName = `${safeName.replace(/[^\x20-\x7E]/g, '_')}_learning_${dateStr}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.send(buffer);
});

router.get('/processes/:id', async (req: Request<{ id: string }>, res: Response) => {
  const owned = await ownedProcess(req, req.params.id);
  if (!owned) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const employee = owned.proc.employeeId ? await Employee.findById(owned.proc.employeeId, { name: 1, email: 1, phone: 1 }).lean() : null;
  res.json({ process: owned.proc, employee });
});

router.post('/processes/:id/approve', async (req: Request<{ id: string }, {}, { title?: unknown; text?: unknown; media?: unknown }>, res: Response) => {
  const owned = await ownedProcess(req, req.params.id);
  if (!owned) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  try {
    const proc = await approveProcess(req.params.id, req.admin?.email ?? '', req.body ?? {});
    logAdminAction(req, 'learning_approve', 'learning_process', req.params.id, owned.activity.name);
    res.json({ process: proc });
  } catch (err) {
    actionError(res, err);
  }
});

router.post('/processes/:id/cancel', async (req: Request<{ id: string }>, res: Response) => {
  const owned = await ownedProcess(req, req.params.id);
  if (!owned) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  try {
    const proc = await cancelProcess(req.params.id, req.admin?.email ?? '');
    logAdminAction(req, 'learning_cancel', 'learning_process', req.params.id, owned.activity.name);
    res.json({ process: proc });
  } catch (err) {
    actionError(res, err);
  }
});

router.post('/processes/:id/retry', async (req: Request<{ id: string }>, res: Response) => {
  const owned = await ownedProcess(req, req.params.id);
  if (!owned) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  try {
    const proc = await retryProcess(req.params.id, req.admin?.email ?? '');
    logAdminAction(req, 'learning_retry', 'learning_process', req.params.id, owned.activity.name);
    res.json({ process: proc });
  } catch (err) {
    actionError(res, err);
  }
});

router.post('/processes/:id/round', async (req: Request<{ id: string }>, res: Response) => {
  const owned = await ownedProcess(req, req.params.id);
  if (!owned) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  try {
    const proc = await startExtraRound(req.params.id, req.admin?.email ?? '');
    logAdminAction(req, 'learning_round', 'learning_process', req.params.id, owned.activity.name);
    res.json({ process: proc });
  } catch (err) {
    actionError(res, err);
  }
});

export default router;
