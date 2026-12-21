import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { IS_PRODUCTION } from '../../config';
import { Activity, Employee, Organization, type ILearningProcess } from '../../models';
import { isPublicAddress } from '../aiAgent/siteReader';
import { signPayload } from './apiKeys';
import { apiProcess } from './apiViews';

export type LearningChange = 'passed_first' | 'passed' | 'failed_again' | 'no_response' | 'round_started' | 'refresh_started';

const TIMEOUT_MS = 5000;

export interface WebhookDelivery {
  allowPrivate?: boolean;
  resolve?: (hostname: string) => Promise<Array<{ address: string }>>;
  send?: (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'status'>>;
}

export async function reachesOnlyPublicAddresses(url: string, resolve: NonNullable<WebhookDelivery['resolve']>): Promise<boolean> {
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return isPublicAddress(host);
  const addresses = await resolve(host);
  return addresses.length > 0 && addresses.every((a) => isPublicAddress(a.address));
}

export async function postWebhook(
  url: string,
  secret: string,
  event: string,
  payload: Record<string, unknown>,
  delivery: WebhookDelivery = {},
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const allowPrivate = delivery.allowPrivate ?? !IS_PRODUCTION;
  const resolve = delivery.resolve ?? ((hostname: string) => lookup(hostname, { all: true, verbatim: true }));
  const send = delivery.send ?? fetch;
  const body = JSON.stringify({ event, sentAt: new Date().toISOString(), ...payload });
  try {
    if (!allowPrivate && !(await reachesOnlyPublicAddresses(url, resolve))) return { ok: false, error: 'private_address' };
    const response = await send(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'YOOZ-Webhooks/1', 'X-Yooz-Event': event, 'X-Yooz-Signature': signPayload(body, secret) },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status >= 300 && response.status < 400) return { ok: false, status: response.status, error: 'redirect_refused' };
    return { ok: response.ok, status: response.status };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function emitLearningChange(proc: ILearningProcess, change: LearningChange): Promise<void> {
  try {
    const organization = await Organization.findById(proc.organizationId, { webhookUrl: 1 }).select('+webhookSecret').lean();
    if (!organization?.webhookUrl || !organization.webhookSecret) return;
    const [activity, employee] = await Promise.all([
      Activity.findById(proc.activityId, { name: 1 }).lean(),
      proc.employeeId ? Employee.findById(proc.employeeId, { name: 1, email: 1, phone: 1 }).lean() : null,
    ]);
    const result = await postWebhook(organization.webhookUrl, organization.webhookSecret, 'learning.updated', {
      organizationId: String(proc.organizationId),
      change,
      process: apiProcess(proc, activity?.name ?? '', employee),
    });
    if (!result.ok) console.warn('[webhook] learning.updated failed', String(proc._id), result.status ?? result.error);
  } catch (err) {
    console.error('[webhook] learning.updated error', String(proc._id), err);
  }
}
