import type { Types } from 'mongoose';
import { Organization, type ICompanyReport, type IOrganization } from '../models';
import { REPORT_INTERVAL_DAYS } from '../models/Activity';
import type { EmailLanguage } from '../models/Organization';
import { emailLanguageOf } from '../utils/organizationLanguage';
import { sendEmail } from './email';
import { knowledgeWorkbook } from './learning/knowledgeExport';
import { emailHtml } from './learning/messages';
import { companyKnowledge } from './learning/knowledgeStore';
import { nextScheduledSend, scheduleSkipReason } from './scheduledReports';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FREQUENCIES = ['daily', 'weekly', 'interval'] as const;
const MAX_RECIPIENTS = 20;

export function managersOf(organization: Pick<IOrganization, 'contactEmail' | 'customerEmails'>): string[] {
  return [...new Set([organization.contactEmail, ...(organization.customerEmails ?? [])].filter((email): email is string => Boolean(email)))];
}

export function companyReportOf(organization: Pick<IOrganization, 'workerReport' | 'contactEmail' | 'customerEmails'>) {
  const stored = organization.workerReport;
  const settings: ICompanyReport = stored ?? { enabled: false, recipients: managersOf(organization), frequency: 'weekly', dayOfWeek: 0, scheduleHour: 8 };
  return { ...settings, nextSendAt: settings.enabled ? nextScheduledSend(settings) : null };
}

const intIn = (raw: unknown, min: number, max: number): number | null => (typeof raw === 'number' && Number.isInteger(raw) && raw >= min && raw <= max ? raw : null);

export function parseCompanyReport(body: Record<string, unknown>, previous?: ICompanyReport): ICompanyReport | null {
  const frequency = FREQUENCIES.find((f) => f === body.frequency);
  const scheduleHour = intIn(body.scheduleHour, 0, 23);
  const recipients = Array.isArray(body.recipients) ? [...new Set(body.recipients.map((r) => String(r).trim().toLowerCase()).filter(Boolean))] : [];
  const enabled = body.enabled === true;
  if (!frequency || scheduleHour === null || recipients.length > MAX_RECIPIENTS || recipients.some((r) => !EMAIL_RE.test(r))) return null;
  if (enabled && recipients.length === 0) return null;
  const dayOfWeek = frequency === 'weekly' ? intIn(body.dayOfWeek, 0, 6) : null;
  const intervalDays = frequency === 'interval' ? intIn(body.intervalDays, REPORT_INTERVAL_DAYS.min, REPORT_INTERVAL_DAYS.max) : null;
  if ((frequency === 'weekly' && dayOfWeek === null) || (frequency === 'interval' && intervalDays === null)) return null;
  return {
    enabled,
    recipients,
    frequency,
    scheduleHour,
    ...(dayOfWeek !== null && { dayOfWeek }),
    ...(intervalDays !== null && { intervalDays }),
    ...(previous?.lastSentAt && { lastSentAt: previous.lastSentAt }),
  };
}

export function companyReportMessage(organizationName: string, now: Date, language: EmailLanguage): { subject: string; text: string; html: string } {
  const date = new Intl.DateTimeFormat(language === 'he' ? 'he-IL' : 'en-GB', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).format(now);
  const english = language === 'en';
  const lines = [english
    ? `Attached is the worker report of ${organizationName} as of ${date}: participation, average scores, weak topics and who needs attention.`
    : `מצורף דוח העובדים של ${organizationName} נכון ל-${date}: השתתפות, ממוצע ציונים, נושאים חלשים ומי דורש טיפול.`];
  return {
    subject: english ? `Worker report - ${organizationName}` : `דוח עובדים - ${organizationName}`,
    text: lines.join('\n\n'),
    html: emailHtml({ dir: english ? 'ltr' : 'rtl', lines }),
  };
}

export async function sendCompanyReport(organization: Pick<IOrganization, '_id' | 'name' | 'workerReport' | 'contactEmail' | 'customerEmails' | 'emailLanguage'>, now = new Date()): Promise<boolean> {
  const recipients = companyReportOf(organization).recipients;
  if (recipients.length === 0) return false;
  const language = emailLanguageOf(organization);
  const buffer = await knowledgeWorkbook(organization.name, 0, await companyKnowledge(String(organization._id), now), language);
  const message = companyReportMessage(organization.name, now, language);
  const result = await sendEmail({
    to: recipients,
    ...message,
    fromName: 'YOOZ',
    attachments: [{ filename: `workers_${now.toISOString().slice(0, 10)}.xlsx`, content: buffer }],
  });
  if (!result.success) {
    console.error('[companyReports] send failed', String(organization._id), result.error);
    return false;
  }
  await Organization.updateOne({ _id: organization._id }, { $set: { 'workerReport.lastSentAt': now } });
  return true;
}

async function claimScheduledSend(organizationId: Types.ObjectId, previous: Date | undefined, now: Date): Promise<boolean> {
  const claimed = await Organization.updateOne({ _id: organizationId, 'workerReport.enabled': true, 'workerReport.lastSentAt': previous ?? null }, { $set: { 'workerReport.lastSentAt': now } });
  return claimed.modifiedCount > 0;
}

async function releaseScheduledSend(organizationId: Types.ObjectId, previous: Date | undefined, now: Date): Promise<void> {
  await Organization.updateOne({ _id: organizationId, 'workerReport.lastSentAt': now }, previous ? { $set: { 'workerReport.lastSentAt': previous } } : { $unset: { 'workerReport.lastSentAt': 1 } });
}

export async function runCompanyReports(now = new Date()): Promise<number> {
  const organizations = await Organization.find({ 'workerReport.enabled': true }, { name: 1, workerReport: 1, contactEmail: 1, customerEmails: 1, emailLanguage: 1 }).lean();
  let sent = 0;
  for (const organization of organizations) {
    if (!organization.workerReport || scheduleSkipReason(organization.workerReport, now)) continue;
    const previous = organization.workerReport.lastSentAt;
    try {
      if (!(await claimScheduledSend(organization._id, previous, now))) continue;
      if (await sendCompanyReport(organization, now)) sent += 1;
      else await releaseScheduledSend(organization._id, previous, now);
    } catch (err) {
      console.error('[companyReports] failed', String(organization._id), err);
      await releaseScheduledSend(organization._id, previous, now).catch(() => undefined);
    }
  }
  return sent;
}
