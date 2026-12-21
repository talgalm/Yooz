export type WorkerNotifyChannel = 'email' | 'sms';

type Reachable = { email?: string | null; username?: string | null; phone?: string | null };

export function workerEmailOf(worker: Reachable): string | undefined {
  return worker.email ?? (worker.username?.includes('@') ? worker.username : undefined);
}

export function notifyChannelOf(worker: Reachable): WorkerNotifyChannel | null {
  if (workerEmailOf(worker)) return 'email';
  return worker.phone ? 'sms' : null;
}
