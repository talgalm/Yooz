import crypto from 'node:crypto';
import { Router, Request, Response, type NextFunction } from 'express';
import multer from 'multer';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { createdByEmailForNewResource } from '../middleware/customerScope';
import { Activity, ActivityGroup, CustomTheme, Employee, GenerationRequest, KnowledgeChunk, KnowledgeDocument, KnowledgeRecord, LearningProcess, Organization, Report, WeeklyActivity, WORKER_LOGINS } from '../models';
import { NEEDS_ATTENTION_STATUSES, OPEN_STATUSES } from '../services/learning/types';
import { logAdminAction } from './admin';
import { newInviteToken } from '../services/workerAccounts';
import { bankAllowed, customerOrganizationIds } from '../services/aiAgent/access';
import { isMediaUrl } from '../services/mediaStore';
import { audienceName, audiencesWithin, departmentAudience, parseStructure, placementFor, siteAudience } from '../services/audience';
import { importWorkers } from '../services/workerImport';
import { parseSiteContacts } from '../services/siteContacts';
import { companyReportOf, parseCompanyReport, sendCompanyReport } from '../services/companyReports';
import { adoptCompanyWide, groupSummaries, LISTED_WORKER } from '../services/companyGroups';
import { removeLearningData, runLearningSweep } from '../services/learning/processRunner';
import { applyLearning, checkLearning } from '../services/learning/companyLearning';
import { companyAverages } from '../services/learning/knowledgeStore';
import { companyLearning } from '../services/weekly/weeklyRunner';
import { companyDeadline, parseWeeklyDeadline } from '../services/weekly/deadline';
import { departmentsOf, queueTopicAssignment, setDepartmentTopics } from '../services/topicAssignment';
import { duplicateUnitName, newWorkerInput, organizationUpdate, parseOrganizationBody, retestDelayTooShort, workerContactChange, type OrganizationBody } from '../services/organizationInput';
import { companyWorkerLanguage } from '../services/workerLanguage';
import { changeDepartmentTopics, changedDocuments, parseTopicChanges, parseTopicChoices, setSiteDocumentUse } from '../services/topicEdits';
import { deleteWorkerRecords, workerExport } from '../services/workerRecords';

const router = Router();

router.use(authenticateAdmin, requireRole('admin', 'super_admin', 'customer'));
const adminOnly = requireRole('admin', 'super_admin');
const MAX_WORKER_FILE_MB = 10;
const workerFile = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_WORKER_FILE_MB * 1024 * 1024 } });

function uploadWorkerFile(req: Request, res: Response, next: NextFunction): void {
  workerFile.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'too_large', maxMb: MAX_WORKER_FILE_MB });
      return;
    }
    if (err) {
      res.status(400).json({ error: 'unreadable' });
      return;
    }
    next();
  });
}

type Count = { _id: unknown; count: number };

function countMap(rows: Count[]): Map<string, number> {
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

router.get('/', async (req: Request, res: Response) => {
  const allowed = await customerOrganizationIds(req);
  const organizations = await Organization.find(allowed ? { _id: { $in: allowed } } : {}, allowed ? { name: 1, industry: 1, color: 1, logoUrl: 1, createdAt: 1, webSearchDefault: 1, sites: 1, workerLogin: 1 } : { 'apiKeys.hash': 0, webhookSecret: 0 }).sort({ name: 1 }).lean();
  const [documents, requests, activities, workers, open, attention] = await Promise.all([
    KnowledgeDocument.aggregate<Count>([{ $group: { _id: '$bankKey', count: { $sum: 1 } } }]),
    GenerationRequest.aggregate<Count>([{ $group: { _id: '$bankKey', count: { $sum: 1 } } }]),
    Activity.aggregate<Count>([{ $match: { organizationId: { $ne: null }, learningRetestOf: { $exists: false } } }, { $group: { _id: '$organizationId', count: { $sum: 1 } } }]),
    Employee.aggregate<Count>([{ $match: { organizationId: { $ne: null }, username: { $type: 'string' } } }, { $group: { _id: '$organizationId', count: { $sum: 1 } } }]),
    LearningProcess.aggregate<Count>([{ $match: { status: { $in: OPEN_STATUSES } } }, { $group: { _id: '$organizationId', count: { $sum: 1 } } }]),
    LearningProcess.aggregate<Count>([{ $match: { status: { $in: NEEDS_ATTENTION_STATUSES } } }, { $group: { _id: '$organizationId', count: { $sum: 1 } } }]),
  ]);
  const averages = await companyAverages(organizations.map((o) => o._id));
  const byBank = countMap(documents);
  const requestsByBank = countMap(requests);
  const counts = { activityCount: countMap(activities), workerCount: countMap(workers), learningOpen: countMap(open), learningAttention: countMap(attention) };
  res.json({
    organizations: organizations.map((o) => {
      const id = String(o._id);
      return {
        ...o,
        learning: companyLearning(o),
        weeklyDeadline: companyDeadline(o),
        documentCount: byBank.get(id) ?? 0,
        requestCount: requestsByBank.get(id) ?? 0,
        knowledgeAverage: averages.get(id) ?? null,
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
  const audience = typeof req.query.audience === 'string' ? req.query.audience : null;
  const organization = audience ? await Organization.findById(req.params.id, { sites: 1 }).lean() : null;
  const activities = await Activity.find(
    { organizationId: req.params.id, learningRetestOf: { $exists: false }, ...(audience !== null && { audience: { $in: audiencesWithin(organization ?? {}, audience) } }) },
    { name: 1, code: 1, status: 1, createdAt: 1, audience: 1, 'learning.enabled': 1 },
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
      audience: a.audience,
      learning: a.learning?.enabled === true,
      fromAgent: fromAgent.has(String(a._id)),
      players: playersOf.get(String(a._id)) ?? 0,
    })),
  });
});

router.post('/', adminOnly, async (req: Request<{}, {}, OrganizationBody>, res: Response) => {
  const { value, error } = parseOrganizationBody(req.body);
  if (error || !value) {
    res.status(400).json({ error });
    return;
  }
  const organization = await Organization.create({ ...value, contactEmail: value.contactEmail ?? undefined, createdByEmail: createdByEmailForNewResource(req) });
  logAdminAction(req, 'create_organization', 'organization', String(organization._id), organization.name);
  res.status(201).json({ organization });
});

router.put('/:id', adminOnly, async (req: Request<{ id: string }, {}, OrganizationBody>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const { value, error } = parseOrganizationBody(req.body ?? {});
  if (error || !value) {
    res.status(400).json({ error });
    return;
  }
  const organization = await Organization.findByIdAndUpdate(req.params.id, organizationUpdate(value), { new: true, runValidators: true });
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
  const workers = await Employee.find({ organizationId: req.params.id, ...LISTED_WORKER }, { name: 1, email: 1, phone: 1, username: 1, siteId: 1, departmentId: 1, registeredAt: 1, lastLoginAt: 1, importedAt: 1, disabledAt: 1 }).sort({ registeredAt: -1, name: 1 }).lean();
  const latest = await LearningProcess.aggregate<{ _id: unknown; status: string }>([
    { $match: { employeeId: { $in: workers.map((w) => w._id) }, status: { $ne: 'cancelled' } } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$employeeId', status: { $first: '$status' } } },
  ]);
  const statusOf = new Map(latest.map((l) => [String(l._id), l.status]));
  res.json({
    workers: workers.map((w) => ({
      _id: w._id,
      name: w.name,
      username: w.username ?? null,
      email: w.email ?? null,
      phone: w.phone ?? null,
      siteId: w.siteId ?? null,
      departmentId: w.departmentId ?? null,
      registeredAt: w.registeredAt,
      lastLoginAt: w.lastLoginAt,
      importedAt: w.importedAt,
      disabledAt: w.disabledAt ?? null,
      status: statusOf.get(String(w._id)) ?? null,
    })),
  });
});

router.get('/:id/groups', async (req: Request<{ id: string }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) && bankAllowed(req.params.id, await customerOrganizationIds(req))
    ? await Organization.findById(req.params.id, { sites: 1, weeklyPlan: 1, weeklyPlans: 1 }).lean()
    : null;
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  res.json(await groupSummaries(organization));
});

router.put('/:id/structure', adminOnly, async (req: Request<{ id: string }, {}, { sites?: unknown }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, { name: 1, sites: 1 }).lean() : null;
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const parsed = parseStructure(organization, req.body?.sites);
  if (!parsed) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  const duplicate = duplicateUnitName(parsed.sites);
  if (duplicate) {
    res.status(400).json({ error: 'duplicate_name', name: duplicate });
    return;
  }
  const removedAudiences = [...parsed.removedSites.map(siteAudience), ...parsed.removedDepartments.map(departmentAudience)];
  if (removedAudiences.length > 0) {
    const placed = await Employee.find({ organizationId: organization._id, $or: [{ siteId: { $in: parsed.removedSites } }, { departmentId: { $in: parsed.removedDepartments } }] }, { siteId: 1, departmentId: 1 }).lean();
    if (placed.length > 0) {
      const removed = new Set(removedAudiences);
      const units = [...new Set(placed.map((worker) => (worker.departmentId && removed.has(departmentAudience(worker.departmentId)) ? departmentAudience(worker.departmentId) : siteAudience(worker.siteId ?? ''))))];
      res.status(409).json({ error: 'structure_in_use', units: units.flatMap((audience) => audienceName(organization, audience) ?? []).slice(0, 5) });
      return;
    }
    if (await WeeklyActivity.exists({ organizationId: organization._id, audience: { $in: removedAudiences }, status: 'building' })) {
      res.status(409).json({ error: 'structure_building' });
      return;
    }
  }
  const saved = await Organization.findByIdAndUpdate(organization._id, { $set: { sites: parsed.sites } }, { new: true, projection: { sites: 1 } }).lean();
  if ((organization.sites ?? []).length === 0 && parsed.sites.length > 0) await adoptCompanyWide(organization._id, parsed.sites[0]._id);
  const cancelledWeeks = await cancelUpcomingWeeks(organization._id, removedAudiences);
  if (parsed.removedDepartments.length > 0) {
    await KnowledgeDocument.updateMany(
      { bankKey: String(organization._id) },
      { $pull: { departmentTopics: { departmentId: { $in: parsed.removedDepartments } }, parkedTopics: { departmentId: { $in: parsed.removedDepartments } }, assignedDepartments: { $in: parsed.removedDepartments } } },
    );
  }
  void queueTopicAssignment(String(organization._id));
  logAdminAction(req, 'update_organization_structure', 'organization', String(organization._id), organization.name, { sites: parsed.sites.length, cancelledWeeks });
  res.json({ sites: saved?.sites ?? [] });
});

async function cancelUpcomingWeeks(organizationId: Types.ObjectId, audiences: string[]): Promise<number> {
  if (audiences.length === 0) return 0;
  const upcoming = await WeeklyActivity.find({ organizationId, audience: { $in: audiences }, status: { $in: ['planned', 'skipped', 'failed'] } }, { activityId: 1, prepare: 1, source: 1 }).lean();
  const prepared = upcoming.flatMap((row) => (row.activityId && row.prepare && row.source !== 'series' ? [row.activityId] : []));
  const drafts = prepared.length > 0 ? (await Activity.find({ _id: { $in: prepared }, organizationId, status: 'preview' }, { _id: 1 }).lean()).map((activity) => activity._id) : [];
  if (drafts.length > 0) {
    await Activity.deleteMany({ _id: { $in: drafts } });
    await Report.deleteMany({ activityId: { $in: drafts } });
  }
  await WeeklyActivity.deleteMany({ _id: { $in: upcoming.map((row) => row._id) } });
  await Organization.updateOne({ _id: organizationId }, { $pull: { weeklyPlans: { audience: { $in: audiences } } } });
  return upcoming.length;
}

router.put('/:id/learning', adminOnly, async (req: Request<{ id: string }, {}, Record<string, unknown>>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  const { learning, invalid } = checkLearning(req.body);
  if (!learning) {
    res.status(400).json({ error: 'invalid_setting', field: invalid });
    return;
  }
  if (retestDelayTooShort(learning)) {
    res.status(400).json({ error: 'delay_too_short' });
    return;
  }
  const organization = await Organization.findByIdAndUpdate(req.params.id, { $set: { learning } }, { new: true, projection: { name: 1, contactEmail: 1, learning: 1 } }).lean();
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  await Organization.updateOne({ _id: organization._id, 'weeklyPlans.0': { $exists: true } }, { $set: { 'weeklyPlans.$[].learning': learning } });
  await Organization.updateOne({ _id: organization._id, weeklyPlan: { $type: 'object' } }, { $set: { 'weeklyPlan.learning': learning } });
  const applied = await applyLearning(organization._id, learning);
  void runLearningSweep().catch((err) => console.error('[learning] sweep after a settings change failed', err));
  logAdminAction(req, 'update_organization_learning', 'organization', String(organization._id), organization.name, { ...learning, ...applied });
  res.json({ learning, ...applied });
});

router.put('/:id/departments/:departmentId/topics', adminOnly, async (req: Request<{ id: string; departmentId: string }, {}, { topics?: unknown; add?: unknown; remove?: unknown }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, { name: 1, sites: 1 }).lean() : null;
  const department = organization ? departmentsOf(organization).find((d) => d.id === req.params.departmentId) : undefined;
  if (!organization || !department) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const organizationId = String(organization._id);
  const label = `${organization.name} - ${department.name}`;
  const changes = parseTopicChanges(req.body);
  if (changes) {
    const touched = await changeDepartmentTopics(organizationId, department.id, changes);
    logAdminAction(req, 'update_department_topics', 'organization', organizationId, label, { added: changes.add.length, removed: changes.remove.length });
    res.json({ ok: true, documents: await changedDocuments(organizationId, touched) });
    return;
  }
  const choices = parseTopicChoices(req.body?.topics);
  if (!choices) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  await setDepartmentTopics(organizationId, department.id, choices);
  logAdminAction(req, 'update_department_topics', 'organization', organizationId, label, { topics: choices.length });
  res.json({ ok: true });
});

router.put('/:id/sites/:siteId/documents/:documentId', adminOnly, async (req: Request<{ id: string; siteId: string; documentId: string }, {}, { inUse?: unknown }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, { name: 1, sites: 1 }).lean() : null;
  const site = organization?.sites?.find((s) => String(s._id) === req.params.siteId);
  if (!organization || !site || !Types.ObjectId.isValid(req.params.documentId) || typeof req.body?.inUse !== 'boolean') {
    res.status(organization && site ? 400 : 404).json({ error: organization && site ? 'invalid' : 'not_found' });
    return;
  }
  const organizationId = String(organization._id);
  const result = await setSiteDocumentUse(organizationId, site.departments.map((d) => String(d._id)), req.params.documentId, req.body.inUse);
  if (result !== 'ok') {
    res.status(result === 'not_found' ? 404 : 409).json({ error: result });
    return;
  }
  logAdminAction(req, 'update_site_document_use', 'organization', organizationId, `${organization.name} - ${site.name}`, { documentId: req.params.documentId, inUse: req.body.inUse });
  res.json({ ok: true, documents: await changedDocuments(organizationId, [req.params.documentId]) });
});

router.put('/:id/sites/:siteId/contacts', adminOnly, async (req: Request<{ id: string; siteId: string }, {}, { contacts?: unknown }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, { name: 1, sites: 1 }).lean() : null;
  const site = organization?.sites?.find((s) => String(s._id) === req.params.siteId);
  if (!organization || !site) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const contacts = parseSiteContacts(req.body?.contacts);
  if (!contacts) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  await Organization.updateOne({ _id: organization._id, 'sites._id': site._id }, { $set: { 'sites.$.contacts': contacts } });
  logAdminAction(req, 'update_site_contacts', 'organization', String(organization._id), `${organization.name} - ${site.name}`, { contacts: contacts.length });
  res.json({ contacts });
});

router.put('/:id/login', adminOnly, async (req: Request<{ id: string }, {}, { workerLogin?: unknown }>, res: Response) => {
  const workerLogin = WORKER_LOGINS.find((login) => login === req.body?.workerLogin);
  if (!Types.ObjectId.isValid(req.params.id) || !workerLogin) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  const organization = await Organization.findByIdAndUpdate(req.params.id, { $set: { workerLogin } }, { new: true, projection: { name: 1, workerLogin: 1 } }).lean();
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  logAdminAction(req, 'update_organization_login', 'organization', String(organization._id), organization.name, { workerLogin });
  res.json({ workerLogin: organization.workerLogin });
});

router.put('/:id/weekly-deadline', adminOnly, async (req: Request<{ id: string }>, res: Response) => {
  const weeklyDeadline = parseWeeklyDeadline(req.body);
  if (!Types.ObjectId.isValid(req.params.id) || !weeklyDeadline) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  const organization = await Organization.findByIdAndUpdate(req.params.id, { $set: { weeklyDeadline } }, { new: true, projection: { name: 1 } }).lean();
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  logAdminAction(req, 'update_organization_weekly_deadline', 'organization', String(organization._id), organization.name, { ...weeklyDeadline });
  res.json({ weeklyDeadline });
});

router.put('/:id/workers/:workerId/placement', adminOnly, async (req: Request<{ id: string; workerId: string }, {}, { siteId?: unknown; departmentId?: unknown }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) && Types.ObjectId.isValid(req.params.workerId) ? await Organization.findById(req.params.id, { sites: 1 }).lean() : null;
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const placement = placementFor(organization, req.body?.siteId, req.body?.departmentId);
  if (!placement) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  const update = placement.siteId
    ? { $set: placement, ...(!placement.departmentId && { $unset: { departmentId: 1 } }) }
    : { $unset: { siteId: 1, departmentId: 1 } };
  const result = await Employee.updateOne({ _id: req.params.workerId, organizationId: organization._id }, update);
  if (result.matchedCount === 0) {
    res.status(404).json({ error: 'Worker not found' });
    return;
  }
  res.json({ ok: true });
});

async function organizationOfWorker(req: Request<{ id: string; workerId: string }>, res: Response) {
  const organization = Types.ObjectId.isValid(req.params.id) && Types.ObjectId.isValid(req.params.workerId) ? await Organization.findById(req.params.id, { name: 1 }).lean() : null;
  if (!organization) res.status(404).json({ error: 'Organization not found' });
  return organization;
}

async function setWorkerDisabled(req: Request<{ id: string; workerId: string }>, res: Response, disabled: boolean): Promise<void> {
  const organization = await organizationOfWorker(req, res);
  if (!organization) return;
  const filter = { _id: req.params.workerId, organizationId: organization._id };
  const worker = disabled
    ? await Employee.findOneAndUpdate(filter, { $set: { disabledAt: new Date() }, $inc: { tokenVersion: 1 } }, { new: true, projection: { name: 1, disabledAt: 1 } }).lean()
    : await Employee.findOneAndUpdate(filter, { $unset: { disabledAt: 1 } }, { new: true, projection: { name: 1, disabledAt: 1 } }).lean();
  if (!worker) {
    res.status(404).json({ error: 'Worker not found' });
    return;
  }
  logAdminAction(req, disabled ? 'disable_worker' : 'enable_worker', 'employee', String(worker._id), `${organization.name} - ${worker.name}`);
  res.json({ disabledAt: worker.disabledAt ?? null });
}

router.post('/:id/workers/:workerId/disable', adminOnly, (req: Request<{ id: string; workerId: string }>, res: Response) => setWorkerDisabled(req, res, true));

router.post('/:id/workers/:workerId/enable', adminOnly, (req: Request<{ id: string; workerId: string }>, res: Response) => setWorkerDisabled(req, res, false));

const isDuplicateKey = (err: unknown): boolean => Boolean(err && typeof err === 'object' && (err as { code?: unknown }).code === 11000);

router.put('/:id/workers/:workerId', adminOnly, async (req: Request<{ id: string; workerId: string }, {}, { name?: unknown; email?: unknown; phone?: unknown }>, res: Response) => {
  const organization = await organizationOfWorker(req, res);
  if (!organization) return;
  const worker = await Employee.findOne({ _id: req.params.workerId, organizationId: organization._id }, { name: 1, email: 1, phone: 1, username: 1 }).lean();
  if (!worker) {
    res.status(404).json({ error: 'Worker not found' });
    return;
  }
  const change = workerContactChange(worker, req.body ?? {});
  if ('error' in change) {
    res.status(400).json({ error: change.error });
    return;
  }
  const { email, phone, username } = change.next;
  const others = { _id: { $ne: worker._id } };
  const clash = (email && email !== worker.email && (await Employee.exists({ ...others, organizationId: organization._id, email })) && 'email_taken')
    || (phone && phone !== worker.phone && (await Employee.exists({ ...others, organizationId: organization._id, phone })) && 'phone_taken')
    || (username && username !== worker.username && (await Employee.exists({ ...others, username })) && 'login_taken');
  if (clash) {
    res.status(409).json({ error: clash });
    return;
  }
  try {
    await Employee.updateOne({ _id: worker._id, organizationId: organization._id }, change.update);
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    res.status(409).json({ error: 'contact_taken' });
    return;
  }
  logAdminAction(req, 'update_worker_contact', 'employee', String(worker._id), `${organization.name} - ${change.next.name}`, { email: email !== (worker.email ?? null), phone: phone !== (worker.phone ?? null) });
  res.json({ worker: { _id: worker._id, ...change.next } });
});

router.get('/:id/workers/:workerId/export', adminOnly, async (req: Request<{ id: string; workerId: string }>, res: Response) => {
  const organization = await organizationOfWorker(req, res);
  if (!organization) return;
  const data = await workerExport(organization._id, req.params.workerId);
  if (!data) {
    res.status(404).json({ error: 'Worker not found' });
    return;
  }
  logAdminAction(req, 'export_worker', 'employee', req.params.workerId, `${organization.name} - ${data.employee.name}`);
  res.setHeader('Content-Disposition', `attachment; filename="worker-${req.params.workerId}.json"`);
  res.json(data);
});

router.delete('/:id/workers/:workerId', adminOnly, async (req: Request<{ id: string; workerId: string }>, res: Response) => {
  const organization = await organizationOfWorker(req, res);
  if (!organization) return;
  const worker = await Employee.findOne({ _id: req.params.workerId, organizationId: organization._id }, { name: 1 }).lean();
  const removed = worker ? await deleteWorkerRecords(organization._id, req.params.workerId) : null;
  if (!worker || !removed) {
    res.status(404).json({ error: 'Worker not found' });
    return;
  }
  logAdminAction(req, 'delete_worker', 'employee', req.params.workerId, `${organization.name} - ${worker.name}`, removed);
  res.json({ ok: true, ...removed });
});

router.post('/:id/workers', adminOnly, async (req: Request<{ id: string }, {}, { name?: unknown; email?: unknown; phone?: unknown; siteId?: unknown; departmentId?: unknown; language?: unknown }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, { name: 1, sites: 1, workerLanguage: 1 }).lean() : null;
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const input = newWorkerInput(req.body ?? {});
  if ('error' in input) {
    res.status(400).json({ error: input.error });
    return;
  }
  const placement = placementFor(organization, req.body?.siteId, req.body?.departmentId);
  if (!placement) {
    res.status(400).json({ error: 'invalid_placement' });
    return;
  }
  const { name, email, phone } = input;
  const clash = (email && (await Employee.exists({ organizationId: organization._id, email })) && 'email_taken')
    || (phone && (await Employee.exists({ organizationId: organization._id, phone })) && 'phone_taken');
  if (clash) {
    res.status(409).json({ error: clash });
    return;
  }
  const language = input.language ?? companyWorkerLanguage(organization);
  let created;
  try {
    created = await Employee.create({
      organizationId: organization._id,
      name,
      ...(email && { email }),
      ...(phone && { phone }),
      ...placement,
      language,
      importedAt: new Date(),
      accessToken: crypto.randomBytes(24).toString('base64url'),
    });
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    res.status(409).json({ error: 'contact_taken' });
    return;
  }
  logAdminAction(req, 'add_worker', 'employee', String(created._id), `${organization.name} - ${name}`, { email: Boolean(email), phone: Boolean(phone) });
  res.status(201).json({ worker: { _id: created._id, name, email, phone, siteId: placement.siteId ?? null, departmentId: placement.departmentId ?? null, language } });
});

router.post('/:id/workers/import', adminOnly, uploadWorkerFile, async (req: Request<{ id: string }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, { name: 1, sites: 1, workerLanguage: 1 }).lean() : null;
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'no_file' });
    return;
  }
  const commit = req.body?.commit === 'true';
  const siteId = typeof req.body?.siteId === 'string' ? req.body.siteId : undefined;
  const departmentId = typeof req.body?.departmentId === 'string' ? req.body.departmentId : undefined;
  try {
    const result = await importWorkers(organization, req.file.buffer, { commit, siteId, departmentId });
    if (commit) logAdminAction(req, 'import_organization_workers', 'organization', String(organization._id), organization.name, { ...result.counts });
    res.json(result);
  } catch (err) {
    console.error('[workers] import failed', err instanceof Error ? err.message : err);
    res.status(400).json({ error: 'unreadable' });
  }
});

const REPORT_FIELDS = { name: 1, workerReport: 1, contactEmail: 1, customerEmails: 1, emailLanguage: 1 };

router.get('/:id/report', adminOnly, async (req: Request<{ id: string }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, REPORT_FIELDS).lean() : null;
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  res.json({ report: companyReportOf(organization) });
});

router.put('/:id/report', adminOnly, async (req: Request<{ id: string }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, REPORT_FIELDS).lean() : null;
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const workerReport = parseCompanyReport(req.body ?? {}, organization.workerReport);
  if (!workerReport) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  await Organization.updateOne({ _id: organization._id }, { $set: { workerReport } });
  logAdminAction(req, 'update_company_report', 'organization', String(organization._id), organization.name, { enabled: workerReport.enabled, frequency: workerReport.frequency });
  res.json({ report: companyReportOf({ ...organization, workerReport }) });
});

router.post('/:id/report/send', adminOnly, async (req: Request<{ id: string }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, REPORT_FIELDS).lean() : null;
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  if (!(await sendCompanyReport(organization))) {
    res.status(502).json({ error: 'send_failed' });
    return;
  }
  logAdminAction(req, 'send_company_report', 'organization', String(organization._id), organization.name);
  res.json({ report: companyReportOf((await Organization.findById(organization._id, REPORT_FIELDS).lean()) ?? organization) });
});

const BUILT_IN_THEMES = ['ocean', 'desert', 'office', 'ganei-yehoshua'];

async function validActivityTheme(value: unknown): Promise<string | null> {
  const theme = typeof value === 'string' ? value.trim() : null;
  if (theme === null) return null;
  if (theme === '' || BUILT_IN_THEMES.includes(theme)) return theme;
  return Types.ObjectId.isValid(theme) && (await CustomTheme.exists({ _id: theme })) ? theme : null;
}

router.put('/:id/activity-theme', adminOnly, async (req: Request<{ id: string }, {}, { theme?: unknown }>, res: Response) => {
  const theme = await validActivityTheme(req.body?.theme);
  if (!Types.ObjectId.isValid(req.params.id) || theme === null) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  const organization = await Organization.findByIdAndUpdate(req.params.id, theme ? { $set: { activityTheme: theme } } : { $unset: { activityTheme: 1 } }, { new: true, projection: { name: 1, activityTheme: 1 } }).lean();
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const weeks = await WeeklyActivity.find({ organizationId: organization._id, activityId: { $exists: true } }, { activityId: 1 }).lean();
  await Activity.updateMany(
    { _id: { $in: weeks.flatMap((row) => (row.activityId ? [row.activityId] : [])) }, organizationId: organization._id },
    theme ? { $set: { 'module.theme': theme } } : { $unset: { 'module.theme': 1 } },
  );
  logAdminAction(req, 'update_organization_activity_theme', 'organization', String(organization._id), organization.name, { theme });
  res.json({ activityTheme: organization.activityTheme ?? '' });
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
  const organizationId = new Types.ObjectId(req.params.id);
  const organization = await Organization.findById(organizationId, { name: 1 }).lean();
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const activityIds = (await Activity.find({ organizationId }, { _id: 1 }).lean()).map((a) => a._id);
  for (const activityId of activityIds) await removeLearningData(activityId);
  await Report.deleteMany({ activityId: { $in: activityIds } });
  await ActivityGroup.deleteMany({ activityId: { $in: activityIds } });
  await Activity.deleteMany({ _id: { $in: activityIds } });
  const documentIds = (await KnowledgeDocument.find({ bankKey: req.params.id }, { _id: 1 }).lean()).map((d) => d._id);
  await KnowledgeChunk.deleteMany({ documentId: { $in: documentIds } });
  await KnowledgeDocument.deleteMany({ _id: { $in: documentIds } });
  const workers = await Employee.deleteMany({ organizationId });
  await Promise.all([
    LearningProcess.deleteMany({ organizationId }),
    KnowledgeRecord.deleteMany({ organizationId }),
    WeeklyActivity.deleteMany({ organizationId }),
    GenerationRequest.deleteMany({ $or: [{ organizationId }, { bankKey: req.params.id }] }),
  ]);
  await Organization.deleteOne({ _id: organizationId });
  logAdminAction(req, 'delete_organization', 'organization', req.params.id, organization.name, { activities: activityIds.length, documents: documentIds.length, workers: workers.deletedCount });
  res.json({ ok: true });
});

export default router;
