import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { createdByEmailForNewResource } from '../middleware/customerScope';
import { Activity, Employee, GenerationRequest, KnowledgeDocument, LearningProcess, Organization, Report, WEB_SEARCH_LEVELS, type WebSearchLevel } from '../models';
import { NEEDS_ATTENTION_STATUSES, OPEN_STATUSES } from '../services/learning/types';
import { logAdminAction } from './admin';
import { newInviteToken, sendResetForWorker } from '../services/workerAccounts';
import { bankAllowed, customerOrganizationIds } from '../services/aiAgent/access';
import { isMediaUrl } from '../services/mediaStore';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLOR_RE = /^#[0-9a-f]{6}$/;

router.use(authenticateAdmin, requireRole('admin', 'super_admin', 'customer'));
const adminOnly = requireRole('admin', 'super_admin');

interface OrganizationBody {
  name?: unknown;
  contactEmail?: unknown;
  customerEmails?: unknown;
  webSearchDefault?: unknown;
  color?: unknown;
  industry?: unknown;
}

function parseBody(body: OrganizationBody): { value?: Record<string, unknown>; error?: string } {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 2 || name.length > 100) return { error: 'name must be 2-100 characters' };
  const contactEmail = typeof body.contactEmail === 'string' ? body.contactEmail.trim().toLowerCase() : '';
  if (contactEmail && !EMAIL_RE.test(contactEmail)) return { error: 'contactEmail is not a valid email' };
  const customerEmails = Array.isArray(body.customerEmails)
    ? [...new Set(body.customerEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean))]
    : [];
  if (customerEmails.some((e) => !EMAIL_RE.test(e))) return { error: 'customerEmails contains an invalid email' };
  const webSearchDefault = (WEB_SEARCH_LEVELS as readonly string[]).includes(String(body.webSearchDefault))
    ? body.webSearchDefault as WebSearchLevel
    : 'off';
  const color = typeof body.color === 'string' ? body.color.trim().toLowerCase() : '';
  if (color && !COLOR_RE.test(color)) return { error: 'color must be a #rrggbb value' };
  const industry = typeof body.industry === 'string' ? body.industry.trim() : '';
  if (industry.length > 60) return { error: 'industry must be up to 60 characters' };
  return { value: { name, contactEmail: contactEmail || undefined, customerEmails, webSearchDefault, color: color || undefined, industry: industry || undefined } };
}

type Count = { _id: unknown; count: number };

function countMap(rows: Count[]): Map<string, number> {
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

router.get('/', async (req: Request, res: Response) => {
  const allowed = await customerOrganizationIds(req);
  const organizations = await Organization.find(allowed ? { _id: { $in: allowed } } : {}, allowed ? { name: 1, industry: 1, color: 1, logoUrl: 1, createdAt: 1, webSearchDefault: 1 } : { 'apiKeys.hash': 0, webhookSecret: 0 }).sort({ name: 1 }).lean();
  const [documents, requests, activities, workers, open, attention] = await Promise.all([
    KnowledgeDocument.aggregate<Count>([{ $group: { _id: '$bankKey', count: { $sum: 1 } } }]),
    GenerationRequest.aggregate<Count>([{ $group: { _id: '$bankKey', count: { $sum: 1 } } }]),
    Activity.aggregate<Count>([{ $match: { organizationId: { $ne: null }, learningRetestOf: { $exists: false } } }, { $group: { _id: '$organizationId', count: { $sum: 1 } } }]),
    Employee.aggregate<Count>([{ $match: { organizationId: { $ne: null }, username: { $type: 'string' } } }, { $group: { _id: '$organizationId', count: { $sum: 1 } } }]),
    LearningProcess.aggregate<Count>([{ $match: { status: { $in: OPEN_STATUSES } } }, { $group: { _id: '$organizationId', count: { $sum: 1 } } }]),
    LearningProcess.aggregate<Count>([{ $match: { status: { $in: NEEDS_ATTENTION_STATUSES } } }, { $group: { _id: '$organizationId', count: { $sum: 1 } } }]),
  ]);
  const byBank = countMap(documents);
  const requestsByBank = countMap(requests);
  const counts = { activityCount: countMap(activities), workerCount: countMap(workers), learningOpen: countMap(open), learningAttention: countMap(attention) };
  res.json({
    organizations: organizations.map((o) => {
      const id = String(o._id);
      return {
        ...o,
        documentCount: byBank.get(id) ?? 0,
        requestCount: requestsByBank.get(id) ?? 0,
        ...Object.fromEntries(Object.entries(counts).map(([key, map]) => [key, map.get(id) ?? 0])),
      };
    }),
    generalDocumentCount: allowed ? 0 : byBank.get('general') ?? 0,
    generalRequestCount: allowed ? 0 : requestsByBank.get('general') ?? 0,
  });
});

router.get('/:id/activities', async (req: Request<{ id: string }>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id) || !bankAllowed(req.params.id, await customerOrganizationIds(req))) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const activities = await Activity.find(
    { organizationId: req.params.id, learningRetestOf: { $exists: false } },
    { name: 1, code: 1, status: 1, createdAt: 1, 'learning.enabled': 1 },
  ).sort({ createdAt: -1 }).lean();
  const ids = activities.map((a) => a._id);
  const [players, built] = await Promise.all([
    Report.aggregate<Count>([{ $match: { activityId: { $in: ids } } }, { $group: { _id: '$activityId', count: { $sum: 1 } } }]),
    GenerationRequest.find({ activityIds: { $in: ids } }, { activityIds: 1 }).lean(),
  ]);
  const playersOf = countMap(players);
  const fromAgent = new Set(built.flatMap((r) => r.activityIds.map(String)));
  res.json({
    activities: activities.map((a) => ({
      _id: a._id,
      name: a.name,
      code: a.code,
      status: a.status,
      createdAt: a.createdAt,
      learning: a.learning?.enabled === true,
      fromAgent: fromAgent.has(String(a._id)),
      players: playersOf.get(String(a._id)) ?? 0,
    })),
  });
});

router.post('/', adminOnly, async (req: Request<{}, {}, OrganizationBody>, res: Response) => {
  const { value, error } = parseBody(req.body);
  if (error || !value) {
    res.status(400).json({ error });
    return;
  }
  const organization = await Organization.create({ ...value, createdByEmail: createdByEmailForNewResource(req) });
  logAdminAction(req, 'create_organization', 'organization', String(organization._id), organization.name);
  res.status(201).json({ organization });
});

router.put('/:id', adminOnly, async (req: Request<{ id: string }, {}, OrganizationBody>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const { value, error } = parseBody(req.body);
  if (error || !value) {
    res.status(400).json({ error });
    return;
  }
  const organization = await Organization.findByIdAndUpdate(req.params.id, { $set: value }, { new: true, runValidators: true });
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  logAdminAction(req, 'update_organization', 'organization', String(organization._id), organization.name);
  res.json({ organization });
});

router.get('/:id/workers', adminOnly, async (req: Request<{ id: string }>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const workers = await Employee.find({ organizationId: req.params.id, username: { $type: 'string' } }, { username: 1, registeredAt: 1, lastLoginAt: 1 }).sort({ registeredAt: -1 }).lean();
  const latest = await LearningProcess.aggregate<{ _id: unknown; status: string }>([
    { $match: { employeeId: { $in: workers.map((w) => w._id) }, status: { $ne: 'cancelled' } } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$employeeId', status: { $first: '$status' } } },
  ]);
  const statusOf = new Map(latest.map((l) => [String(l._id), l.status]));
  res.json({
    workers: workers.map((w) => ({ _id: w._id, username: w.username, registeredAt: w.registeredAt, lastLoginAt: w.lastLoginAt, status: statusOf.get(String(w._id)) ?? null })),
  });
});

router.post('/:id/workers/:workerId/reset-email', adminOnly, async (req: Request<{ id: string; workerId: string }>, res: Response) => {
  const sent = await sendResetForWorker(req.params.id, req.params.workerId);
  if (sent === null) {
    res.status(404).json({ error: 'Worker not found' });
    return;
  }
  if (sent) logAdminAction(req, 'send_worker_password_reset', 'employee', req.params.workerId);
  res.json({ sent });
});

router.put('/:id/logo', adminOnly, async (req: Request<{ id: string }, {}, { logoUrl?: unknown }>, res: Response) => {
  const logoUrl = typeof req.body?.logoUrl === 'string' ? req.body.logoUrl.trim() : '';
  const allowedUrl = !logoUrl || isMediaUrl(logoUrl) || /^https:\/\/\S+$/.test(logoUrl);
  if (!Types.ObjectId.isValid(req.params.id) || !allowedUrl || logoUrl.length > 1000) {
    res.status(400).json({ error: 'logoUrl must be an https address' });
    return;
  }
  const organization = await Organization.findByIdAndUpdate(req.params.id, logoUrl ? { $set: { logoUrl } } : { $unset: { logoUrl: 1 } }, { new: true }).lean();
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  logAdminAction(req, 'update_organization_logo', 'organization', String(organization._id), organization.name);
  res.json({ logoUrl: organization.logoUrl ?? null });
});

router.post('/:id/invite', adminOnly, async (req: Request<{ id: string }>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const organization = await Organization.findByIdAndUpdate(req.params.id, { $set: { inviteToken: newInviteToken() } }, { new: true }).lean();
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  logAdminAction(req, 'reset_organization_invite', 'organization', String(organization._id), organization.name);
  res.json({ inviteToken: organization.inviteToken });
});

router.delete('/:id', adminOnly, async (req: Request<{ id: string }>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const documents = await KnowledgeDocument.countDocuments({ bankKey: req.params.id });
  if (documents > 0) {
    res.status(409).json({ error: 'organization_has_documents' });
    return;
  }
  const inUse = await Activity.exists({ organizationId: req.params.id, learningRetestOf: { $exists: false } }) || await Employee.exists({ organizationId: req.params.id });
  if (inUse) {
    res.status(409).json({ error: 'organization_in_use' });
    return;
  }
  const organization = await Organization.findByIdAndDelete(req.params.id);
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  logAdminAction(req, 'delete_organization', 'organization', req.params.id, organization.name);
  res.json({ ok: true });
});

export default router;
