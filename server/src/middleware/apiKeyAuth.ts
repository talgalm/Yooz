import { NextFunction, Request, Response } from 'express';
import { Organization } from '../models';
import { hashApiKey, parseApiKey, sameHash } from '../services/integrations/apiKeys';

const TOUCH_GAP_MS = 60_000;

function keyFrom(req: Request): string {
  const header = req.headers.authorization ?? '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  const alt = req.headers['x-api-key'];
  return typeof alt === 'string' ? alt.trim() : '';
}

export async function authenticateApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  const key = keyFrom(req);
  const parsed = parseApiKey(key);
  if (!parsed) {
    res.status(401).json({ error: 'invalid_api_key' });
    return;
  }
  try {
    const organization = await Organization.findOne({ 'apiKeys.prefix': parsed.prefix }, { name: 1, 'apiKeys._id': 1, 'apiKeys.prefix': 1, 'apiKeys.hash': 1, 'apiKeys.lastUsedAt': 1 }).lean();
    const entry = organization?.apiKeys.find((k) => k.prefix === parsed.prefix);
    if (!organization || !entry || !sameHash(entry.hash, hashApiKey(key))) {
      res.status(401).json({ error: 'invalid_api_key' });
      return;
    }
    req.apiOrganization = { id: String(organization._id), name: organization.name };
    const now = Date.now();
    if (!entry.lastUsedAt || now - new Date(entry.lastUsedAt).getTime() > TOUCH_GAP_MS) {
      void Organization.updateOne({ _id: organization._id, 'apiKeys._id': entry._id }, { $set: { 'apiKeys.$.lastUsedAt': new Date(now) } }).catch(() => undefined);
    }
    next();
  } catch (err) {
    console.error('[api] key check failed', err);
    res.status(500).json({ error: 'server_error' });
  }
}
