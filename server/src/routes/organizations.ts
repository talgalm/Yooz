import { Router, Request, Response } from 'express';
import multer from 'multer';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { createdByEmailForNewResource } from '../middleware/customerScope';
import { Activity, ActivityGroup, CustomTheme, Employee, GenerationRequest, KnowledgeChunk, KnowledgeDocument, KnowledgeRecord, LearningProcess, Organization, Report, WeeklyActivity, WEB_SEARCH_LEVELS, WORKER_LOGINS, type WebSearchLevel } from '../models';
import { MAX_RETEST_HOURS, NEEDS_ATTENTION_STATUSES, OPEN_STATUSES } from '../services/learning/types';
import { inWholeMinutes } from '../services/learning/settings';
import { logAdminAction } from './admin';
import { newInviteToken } from '../services/workerAccounts';
import { bankAllowed, customerOrganizationIds } from '../services/aiAgent/access';
import { isMediaUrl } from '../services/mediaStore';
import { audiencesWithin, departmentAudience, parseStructure, placementFor, siteAudience } from '../services/audience';
import { importWorkers } from '../services/workerImport';
import { companyReportOf, parseCompanyReport, sendCompanyReport } from '../services/companyReports';
import { adoptCompanyWide, groupSummaries, LISTED_WORKER } from '../services/companyGroups';
import { removeLearningData, runLearningSweep } from '../services/learning/processRunner';
import { applyCompanyLearning } from '../services/learning/companyLearning';
import { companyAverages } from '../services/learning/knowledgeStore';
import { companyLearning } from '../services/weekly/weeklyRunner';
import { departmentsOf, queueTopicAssignment, setDepartmentTopics } from '../services/topicAssignment';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLOR_RE = /^#[0-9a-f]{6}$/;

router.use(authenticateAdmin, requireRole('admin', 'super_admin', 'customer'));
const adminOnly = requireRole('admin', 'super_admin');
const workerFile = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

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
  const workers = await Employee.find({ organizationId: req.params.id, ...LISTED_WORKER }, { name: 1, email: 1, phone: 1, username: 1, siteId: 1, departmentId: 1, registeredAt: 1, lastLoginAt: 1, importedAt: 1 }).sort({ registeredAt: -1, name: 1 }).lean();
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
  const removedAudiences = [...parsed.removedSites.map(siteAudience), ...parsed.removedDepartments.map(departmentAudience)];
  const inUse = removedAudiences.length > 0 && Boolean(
    await Employee.exists({ organizationId: organization._id, $or: [{ siteId: { $in: parsed.removedSites } }, { departmentId: { $in: parsed.removedDepartments } }] })
    || await WeeklyActivity.exists({ organizationId: organization._id, audience: { $in: removedAudiences } }),
  );
  if (inUse) {
    res.status(409).json({ error: 'structure_in_use' });
    return;
  }
  const saved = await Organization.findByIdAndUpdate(organization._id, { $set: { sites: parsed.sites } }, { new: true, projection: { sites: 1 } }).lean();
  if ((organization.sites ?? []).length === 0 && parsed.sites.length > 0) await adoptCompanyWide(organization._id, parsed.sites[0]._id);
  if (parsed.removedDepartments.length > 0) {
    await KnowledgeDocument.updateMany({ bankKey: String(organization._id) }, { $pull: { departmentTopics: { departmentId: { $in: parsed.removedDepartments } }, assignedDepartments: { $in: parsed.removedDepartments } } });
  }
  void queueTopicAssignment(String(organization._id));
  logAdminAction(req, 'update_organization_structure', 'organization', String(organization._id), organization.name, { sites: parsed.sites.length });
  res.json({ sites: saved?.sites ?? [] });
});

function intIn(raw: unknown, min: number, max: number): number | null {
  const value = Number(raw);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

router.put('/:id/learning', adminOnly, async (req: Request<{ id: string }, {}, { enabled?: unknown; passMark?: unknown; daysUntilRetest?: unknown; hoursUntilRetest?: unknown }>, res: Response) => {
  const passMark = intIn(req.body?.passMark, 1, 100);
  const daysUntilRetest = intIn(req.body?.daysUntilRetest, 0, 14);
  const hours = Number(req.body?.hoursUntilRetest ?? 0);
  const hoursUntilRetest = hours >= 0 && hours <= MAX_RETEST_HOURS ? inWholeMinutes(hours, MAX_RETEST_HOURS) : null;
  if (!Types.ObjectId.isValid(req.params.id) || typeof req.body?.enabled !== 'boolean' || passMark === null || daysUntilRetest === null || hoursUntilRetest === null) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  const learning = { enabled: req.body.enabled, passMark, daysUntilRetest, hoursUntilRetest };
  const organization = await Organization.findByIdAndUpdate(req.params.id, { $set: { learning } }, { new: true, projection: { name: 1, contactEmail: 1, learning: 1 } }).lean();
  if (!organization) {
    res.status(404).json({ error: 'Organization not found' });
    return;
  }
  const applied = await applyCompanyLearning(organization._id, learning, organization.contactEmail);
  void runLearningSweep().catch((err) => console.error('[learning] sweep after a settings change failed', err));
  logAdminAction(req, 'update_organization_learning', 'organization', String(organization._id), organization.name, { ...learning, ...applied });
  res.json({ learning, ...applied });
});

router.put('/:id/departments/:departmentId/topics', adminOnly, async (req: Request<{ id: string; departmentId: string }, {}, { topics?: unknown }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, { name: 1, sites: 1 }).lean() : null;
  const department = organization ? departmentsOf(organization).find((d) => d.id === req.params.departmentId) : undefined;
  if (!organization || !department) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const raw = Array.isArray(req.body?.topics) ? req.body.topics : null;
  const choices = raw?.flatMap((entry: unknown) => {
    const { documentId, topic } = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    return typeof documentId === 'string' && Types.ObjectId.isValid(documentId) && typeof topic === 'string' && topic.trim() ? [{ documentId, topic: topic.trim() }] : [];
  });
  if (!choices || choices.length > 500) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  await setDepartmentTopics(String(organization._id), department.id, choices);
  logAdminAction(req, 'update_department_topics', 'organization', String(organization._id), `${organization.name} - ${department.name}`, { topics: choices.length });
  res.json({ ok: true });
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

router.post('/:id/workers/import', adminOnly, workerFile.single('file'), async (req: Request<{ id: string }>, res: Response) => {
  const organization = Types.ObjectId.isValid(req.params.id) ? await Organization.findById(req.params.id, { name: 1, sites: 1 }).lean() : null;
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

const REPORT_FIELDS = { name: 1, workerReport: 1, contactEmail: 1, customerEmails: 1 };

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
