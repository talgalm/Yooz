import { apiFetch } from './api';

const SAVE_WAIT_MS = 1500;

export async function saveParticipantLanguage(activityCode: string, language: string): Promise<void> {
  const saved = apiFetch<{ language: string }>(`/api/activities/${encodeURIComponent(activityCode)}/language`, { method: 'PUT', body: JSON.stringify({ language }) }).then(() => undefined, () => undefined);
  await Promise.race([saved, new Promise<void>((resolve) => window.setTimeout(resolve, SAVE_WAIT_MS))]);
}
