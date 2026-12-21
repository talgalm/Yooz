import crypto from 'node:crypto';
import { isIP } from 'node:net';
import { isPublicAddress } from '../aiAgent/siteReader';

const KEY_PATTERN = /^yz_([0-9a-f]{8})_([A-Za-z0-9_-]{40,})$/;

export function hashApiKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

export function newApiKey(): { key: string; prefix: string; hash: string } {
  const prefix = crypto.randomBytes(4).toString('hex');
  const key = `yz_${prefix}_${crypto.randomBytes(32).toString('base64url')}`;
  return { key, prefix, hash: hashApiKey(key) };
}

export function parseApiKey(raw: string): { prefix: string } | null {
  const match = KEY_PATTERN.exec(raw.trim());
  return match ? { prefix: match[1] } : null;
}

export function sameHash(stored: string, candidate: string): boolean {
  const a = Buffer.from(stored, 'hex');
  const b = Buffer.from(candidate, 'hex');
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

export function newWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString('base64url')}`;
}

export function signPayload(body: string, secret: string): string {
  return `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
}

function looksPublic(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return isPublicAddress(host);
  return host.includes('.') && !/(^|\.)(localhost|local|internal)$/i.test(host);
}

export function validWebhookUrl(raw: unknown, allowHttp: boolean): string | null {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value || value.length > 500) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) return null;
    if (!allowHttp && !looksPublic(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}
