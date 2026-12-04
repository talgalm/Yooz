import { Activity, Employee, Organization, type ILearningProcess } from '../../models';
import { signPayload } from './apiKeys';
import { apiProcess } from './apiViews';

export type LearningChange = 'passed_first' | 'passed' | 'failed_again' | 'no_response' | 'round_started' | 'refresh_started';

const TIMEOUT_MS = 5000;

export async function postWebhook(url: string, secret: string, event: string, payload: Record<string, unknown>): Promise<{ ok: boolean; status?: number; error?: string }> {
  const body = JSON.stringify({ event, sentAt: new Date().toISOString(), ...payload });
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'YOOZ-Webhooks/1', 'X-Yooz-Event': event, 'X-Yooz-Signature': signPayload(body, secret) },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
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
