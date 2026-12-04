import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { IS_PRODUCTION } from '../config';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { Organization } from '../models';
import { newApiKey, newWebhookSecret, validWebhookUrl } from '../services/integrations/apiKeys';
import { postWebhook } from '../services/integrations/webhooks';
import { logAdminAction } from './admin';

const router = Router();
const MAX_KEYS = 10;

router.use(authenticateAdmin, requireRole('admin', 'super_admin'));

async function integrationOf(id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  return Organization.findById(id, { name: 1, apiKeys: 1, webhookUrl: 1 }).select('+webhookSecret').lean();
}

function view(organization: NonNullable<Awaited<ReturnType<typeof integrationOf>>>, secret?: string) {
  return {
    keys: (organization.apiKeys ?? []).map((k) => ({ id: String(k._id), name: k.name, prefix: k.prefix, createdAt: k.createdAt, createdByEmail: k.createdByEmail ?? null, lastUsedAt: k.lastUsedAt ?? null })),
    webhookUrl: organization.webhookUrl ?? '',
    hasWebhookSecret: Boolean(organization.webhookSecret),
    ...(secret && { webhookSecret: secret }),
  };
}

router.get('/:organizationId', async (req: Request<{ organizationId: string }>, res: Response) => {
  const organization = await integrationOf(req.params.organizationId);
  if (!organization) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  res.json(view(organization));
});

router.post('/:organizationId/keys', async (req: Request<{ organizationId: string }, {}, { name?: unknown }>, res: Response) => {
  const organization = await integrationOf(req.params.organizationId);
  if (!organization) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  if ((organization.apiKeys ?? []).length >= MAX_KEYS) {
    res.status(409).json({ error: 'too_many_keys' });
    return;
  }
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 60) : '';
  if (!name) {
    res.status(400).json({ error: 'name_required' });
    return;
  }
  const { key, prefix, hash } = newApiKey();
  await Organization.updateOne({ _id: organization._id }, { $push: { apiKeys: { name, prefix, hash, createdAt: new Date(), createdByEmail: req.admin?.email } } });
  logAdminAction(req, 'create_api_key', 'organization', String(organization._id), `${organization.name}: ${name}`);
  const updated = await integrationOf(req.params.organizationId);
  res.status(201).json({ key, ...view(updated ?? organization) });
});

router.delete('/:organizationId/keys/:keyId', async (req: Request<{ organizationId: string; keyId: string }>, res: Response) => {
  const organization = await integrationOf(req.params.organizationId);
  if (!organization || !Types.ObjectId.isValid(req.params.keyId)) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const result = await Organization.updateOne({ _id: organization._id }, { $pull: { apiKeys: { _id: new Types.ObjectId(req.params.keyId) } } });
  if (result.modifiedCount === 0) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  logAdminAction(req, 'revoke_api_key', 'organization', String(organization._id), organization.name);
  const updated = await integrationOf(req.params.organizationId);
  res.json(view(updated ?? organization));
});

router.put('/:organizationId/webhook', async (req: Request<{ organizationId: string }, {}, { url?: unknown; rotate?: unknown }>, res: Response) => {
  const organization = await integrationOf(req.params.organizationId);
  if (!organization) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const raw = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  if (!raw) {
    await Organization.updateOne({ _id: organization._id }, { $unset: { webhookUrl: 1, webhookSecret: 1 } });
    logAdminAction(req, 'remove_webhook', 'organization', String(organization._id), organization.name);
    const updated = await integrationOf(req.params.organizationId);
    res.json(view(updated ?? organization));
    return;
  }
  const url = validWebhookUrl(raw, !IS_PRODUCTION);
  if (!url) {
    res.status(400).json({ error: 'invalid_url' });
    return;
  }
  const secret = !organization.webhookSecret || req.body?.rotate === true ? newWebhookSecret() : undefined;
  await Organization.updateOne({ _id: organization._id }, { $set: { webhookUrl: url, ...(secret && { webhookSecret: secret }) } });
  logAdminAction(req, 'set_webhook', 'organization', String(organization._id), organization.name);
  const updated = await integrationOf(req.params.organizationId);
  res.json(view(updated ?? organization, secret));
});

router.post('/:organizationId/webhook/test', async (req: Request<{ organizationId: string }>, res: Response) => {
  const organization = await integrationOf(req.params.organizationId);
  if (!organization?.webhookUrl || !organization.webhookSecret) {
    res.status(404).json({ error: 'no_webhook' });
    return;
  }
  const result = await postWebhook(organization.webhookUrl, organization.webhookSecret, 'ping', { organizationId: String(organization._id) });
  res.json(result);
});

export default router;
