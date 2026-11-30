import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { createdByEmailForNewResource } from '../middleware/customerScope';
import { Activity, Employee, KnowledgeDocument, Organization, WEB_SEARCH_LEVELS, type WebSearchLevel } from '../models';
import { logAdminAction } from './admin';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.use(authenticateAdmin, requireRole('admin', 'super_admin'));

interface OrganizationBody {
  name?: unknown;
  contactEmail?: unknown;
  customerEmails?: unknown;
  webSearchDefault?: unknown;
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
  return { value: { name, contactEmail: contactEmail || undefined, customerEmails, webSearchDefault } };
}

router.get('/', async (_req: Request, res: Response) => {
  const organizations = await Organization.find().sort({ name: 1 }).lean();
  const counts = await KnowledgeDocument.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$bankKey', count: { $sum: 1 } } }]);
  const byBank = new Map(counts.map((c) => [c._id, c.count]));
  res.json({
    organizations: organizations.map((o) => ({ ...o, documentCount: byBank.get(String(o._id)) ?? 0 })),
    generalDocumentCount: byBank.get('general') ?? 0,
  });
});

router.post('/', async (req: Request<{}, {}, OrganizationBody>, res: Response) => {
  const { value, error } = parseBody(req.body);
  if (error || !value) {
    res.status(400).json({ error });
    return;
  }
  const organization = await Organization.create({ ...value, createdByEmail: createdByEmailForNewResource(req) });
  logAdminAction(req, 'create_organization', 'organization', String(organization._id), organization.name);
  res.status(201).json({ organization });
});

router.put('/:id', async (req: Request<{ id: string }, {}, OrganizationBody>, res: Response) => {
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

router.delete('/:id', async (req: Request<{ id: string }>, res: Response) => {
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
