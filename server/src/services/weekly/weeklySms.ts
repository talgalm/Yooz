import type { Types } from 'mongoose';
import { Employee } from '../../models';
import { israelDayOfWeek, israelDayString } from '../../utils/israelTime';
import { sendEmail } from '../email';
import type { OutgoingMessage } from '../learning/messages';
import { addDays } from '../learning/schedule';
import { getSmsProvider } from '../sms/smsProvider';
import { workerEmailOf } from './notifyChannel';

export type NoticeOutcome = { status: 'sent' } | { status: 'skipped' } | { status: 'failed'; error: string };

type Reachable = { _id: Types.ObjectId; email?: string | null; username?: string | null; phone?: string | null };

export function smsWeekOf(at: Date): string {
  return addDays(israelDayString(at), -israelDayOfWeek(at));
}

async function claimNewTestSms(workerId: Types.ObjectId, week: string): Promise<boolean> {
  const claimed = await Employee.updateOne({ _id: workerId, newTestSmsWeek: { $ne: week } }, { $set: { newTestSmsWeek: week } });
  return claimed.modifiedCount === 1;
}

async function releaseNewTestSms(workerId: Types.ObjectId, week: string): Promise<void> {
  await Employee.updateOne({ _id: workerId, newTestSmsWeek: week }, { $unset: { newTestSmsWeek: 1 } });
}

async function emailNotice(email: string, message: OutgoingMessage): Promise<NoticeOutcome> {
  const result = await sendEmail({ to: [email], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
  return result.success ? { status: 'sent' } : { status: 'failed', error: String(result.error) };
}

export async function sendNewTestNotice(worker: Reachable, message: OutgoingMessage, now: Date): Promise<NoticeOutcome> {
  const email = workerEmailOf(worker);
  if (email) return emailNotice(email, message);
  if (!worker.phone) return { status: 'failed', error: 'no_contact' };
  const week = smsWeekOf(now);
  if (!(await claimNewTestSms(worker._id, week))) return { status: 'skipped' };
  const result = await getSmsProvider().send(worker.phone, message.sms);
  if (result.success) return { status: 'sent' };
  await releaseNewTestSms(worker._id, week);
  return { status: 'failed', error: String(result.error) };
}

export async function sendReminderNotice(worker: Reachable, message: OutgoingMessage): Promise<NoticeOutcome> {
  const email = workerEmailOf(worker);
  return email ? emailNotice(email, message) : { status: 'skipped' };
}
